-- One discount that the owner switches on and off, with a limit, and a cooking
-- time for each order.

-- ---------------------------------------------------------------- the discount

-- It was called the daily discount and had no switch or limit. Keep what was set.
insert into public.settings (key, value, is_public)
select 'discount',
       jsonb_build_object(
         'enabled', coalesce((value ->> 'percent')::integer, 0) > 0,
         'percent', coalesce((value ->> 'percent')::integer, 0),
         'max_paise', 0,
         'min_paise', coalesce((value ->> 'min_paise')::integer, 0)),
       true
from public.settings where key = 'daily_discount'
on conflict (key) do nothing;

insert into public.settings (key, value, is_public)
values ('discount', '{"enabled": false, "percent": 0, "max_paise": 0, "min_paise": 0}', true)
on conflict (key) do nothing;

delete from public.settings where key = 'daily_discount';

create or replace function public.place_order(p_order jsonb, p_lines jsonb, p_staff_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key uuid := (p_order ->> 'idempotency_key')::uuid;
  v_web boolean := p_staff_id is null;
  v_type public.order_type := (p_order ->> 'type')::public.order_type;
  v_method public.payment_method := coalesce(p_order ->> 'payment_method', 'shop')::public.payment_method;
  v_name text := nullif(btrim(p_order ->> 'name'), '');
  v_phone text := nullif(p_order ->> 'phone', '');
  v_order public.orders;
  v_table public.restaurant_tables;
  v_dish public.menu_items;
  v_feast public.feasts;
  v_option public.item_options;
  v_line jsonb;
  v_addon text;
  v_unit integer;
  v_qty integer;
  v_options text[];
  v_contents text[];
  v_blocked text;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal integer := 0;
  v_discount integer := 0;
  -- The restaurant's own discount for everyone, taken off by itself.
  v_auto jsonb;
  v_auto_paise integer := 0;
  v_delivery integer := 0;
  v_delivery_settings jsonb;
  v_tax jsonb;
  v_rate numeric;
  v_included boolean;
  v_taxable integer;
  v_gst integer;
  v_total integer;
  v_pin text := nullif(p_order ->> 'pincode', '');
  -- Where the customer is, and how far that is from the restaurant.
  v_lat double precision := (p_order ->> 'lat')::double precision;
  v_lng double precision := (p_order ->> 'lng')::double precision;
  v_distance integer;
  v_listed boolean := false;
  v_hours jsonb;
  v_paid boolean := false;
  v_coupon text := nullif(upper(btrim(p_order ->> 'coupon')), '');
  v_coupon_paise integer := 0;
  v_points integer := coalesce((p_order ->> 'points')::integer, 0);
  v_points_paise integer := 0;
  v_loyalty jsonb;
  v_customer uuid;
  v_whatsapp boolean := coalesce((p_order ->> 'whatsapp')::boolean, false);
  -- Swiggy or Zomato, for an order typed in from one of them.
  v_app text := nullif(p_order ->> 'app', '');
  v_app_ref text := nullif(btrim(p_order ->> 'app_ref'), '');
  -- What the app shows for the food. It may differ from the menu.
  v_app_total integer := (p_order ->> 'app_total_paise')::integer;
begin
  if v_key is null then
    raise exception 'bad_request';
  end if;
  -- Two taps at once wait here, and the second finds the first one's order.
  perform pg_advisory_xact_lock(hashtextextended(v_key::text, 0));
  select * into v_order from public.orders where idempotency_key = v_key;
  if found then
    return jsonb_build_object('id', v_order.id, 'order_no', v_order.order_no,
      'token', v_order.tracking_token, 'total_paise', v_order.total_paise, 'created', false);
  end if;

  if not v_web and not exists (
    select 1 from public.staff where id = p_staff_id and is_active and role in ('owner', 'manager', 'cashier')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if v_app is not null then
    -- Staff only. The app has the customer's number and takes the money.
    if v_web then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    if v_app not in ('swiggy', 'zomato') or v_type <> 'takeaway' then
      raise exception 'bad_request';
    end if;
    if v_app_ref is null then
      raise exception 'app_ref_required';
    end if;
    if v_app_total <= 0 then
      raise exception 'bad_amount';
    end if;
    if v_coupon is not null or v_points <> 0 or coalesce((p_order ->> 'discount_paise')::integer, 0) <> 0 then
      raise exception 'bad_discount';
    end if;
    if exists (select 1 from public.orders
               where app = v_app and lower(app_ref) = lower(v_app_ref) and status not in ('rejected', 'cancelled')) then
      raise exception 'app_ref_used';
    end if;
    v_method := 'shop';
    v_phone := null;
  end if;

  if v_web then
    if (select value from public.settings where key = 'ordering_paused') = 'true'::jsonb then
      raise exception 'ordering_paused';
    end if;
    -- The Close button above decides. Opening hours close the site too only if the owner asks.
    v_hours := (select value from public.settings where key = 'opening_hours');
    if coalesce((v_hours ->> 'enforce')::boolean, false) and not public.is_open(v_hours, now()) then
      raise exception 'closed';
    end if;
    -- Online payment needs the restaurant's UPI ID.
    if v_type <> 'delivery' and v_method = 'upi' and not public.upi_ready() then
      raise exception 'upi_unavailable';
    end if;
    if v_name is null or v_phone is null then
      raise exception 'contact_required';
    end if;
  end if;

  if v_type = 'delivery' then
    -- Paid online unless cash was chosen and the owner allows it.
    if (p_order ->> 'payment_method') is distinct from 'shop' then
      v_method := 'upi';
    end if;
    v_delivery_settings := (select value from public.settings where key = 'delivery');
    -- An address is near enough by either test: how far the customer is, or the PIN code.
    v_listed := v_pin is not null and coalesce(v_delivery_settings -> 'pincodes', '[]') ? v_pin;
    if v_web then
      if (select value from public.settings where key = 'delivery_paused') = 'true'::jsonb
         or ((v_delivery_settings ->> 'lat' is null or v_delivery_settings ->> 'lng' is null)
             and jsonb_array_length(coalesce(v_delivery_settings -> 'pincodes', '[]')) = 0)
         or not coalesce((v_delivery_settings ->> case when v_whatsapp then 'whatsapp' else 'website' end)::boolean, true) then
        raise exception 'delivery_unavailable';
      end if;
      -- The delivery person needs directions, whichever way the address is accepted.
      if v_lat is null or v_lng is null then
        raise exception 'location_required';
      end if;
    end if;
    if v_lat is not null and v_lng is not null then
      v_distance := public.distance_m(
        (v_delivery_settings ->> 'lat')::double precision, (v_delivery_settings ->> 'lng')::double precision,
        v_lat, v_lng);
    end if;
    -- Staff may send food anywhere they choose to.
    if v_web and not v_listed
       and not coalesce(v_distance <= (v_delivery_settings ->> 'radius_km')::numeric * 1000, false) then
      raise exception 'outside_delivery_area';
    end if;
    if v_method = 'shop' and not coalesce((v_delivery_settings ->> 'cash')::boolean, false) then
      raise exception 'cash_unavailable';
    end if;
    -- On the website the customer pays at once. On WhatsApp, staff can send the details.
    if v_web and v_method = 'upi' and not v_whatsapp and not public.upi_ready() then
      raise exception 'upi_unavailable';
    end if;
    v_delivery := coalesce((v_delivery_settings ->> 'charge_paise')::integer, 0);
  end if;

  if v_type = 'dine_in' then
    select * into v_table from public.restaurant_tables
      where code = p_order ->> 'table_code' and is_active;
    if not found then
      raise exception 'bad_table';
    end if;
  end if;

  if coalesce(jsonb_array_length(p_lines), 0) not between 1 and 40 then
    raise exception 'empty_order';
  end if;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_qty := (v_line ->> 'qty')::integer;
    if v_qty is null or v_qty not between 1 and 20 then
      raise exception 'bad_quantity';
    end if;
    v_options := '{}';
    v_contents := '{}';

    if v_line ->> 'type' = 'dish' then
      select m.* into v_dish from public.menu_items m
        join public.categories c on c.id = m.category_id
        where m.id = (v_line ->> 'id')::uuid and m.is_active and c.is_active
        for share of m;
      if not found then
        raise exception 'unavailable';
      end if;
      if v_dish.is_sold_out then
        raise exception 'sold_out' using detail = v_dish.name;
      end if;

      if v_line ->> 'sizeId' is not null then
        select * into v_option from public.item_options
          where id = (v_line ->> 'sizeId')::uuid and item_id = v_dish.id and kind = 'size' and is_available;
        if not found then
          raise exception 'unavailable' using detail = v_dish.name;
        end if;
        v_unit := v_option.price_paise;
        v_options := array[v_option.name];
      else
        v_unit := v_dish.price_paise;
        if exists (select 1 from public.item_options where item_id = v_dish.id and kind = 'size') then
          v_options := array['Full'];
        end if;
      end if;

      for v_addon in
        select distinct value from jsonb_array_elements_text(coalesce(v_line -> 'addonIds', '[]'))
      loop
        select * into v_option from public.item_options
          where id = v_addon::uuid and item_id = v_dish.id and kind = 'addon' and is_available;
        if not found then
          raise exception 'unavailable' using detail = v_dish.name;
        end if;
        v_unit := v_unit + v_option.price_paise;
        v_options := v_options || v_option.name;
      end loop;

      v_lines := v_lines || jsonb_build_object('dish', v_dish.id, 'name', v_dish.name,
        'options', v_options, 'contents', v_contents, 'unit', v_unit, 'qty', v_qty);

    elsif v_line ->> 'type' = 'feast' then
      select * into v_feast from public.feasts where id = (v_line ->> 'id')::uuid and is_active for share;
      if not found then
        raise exception 'unavailable';
      end if;
      select m.name into v_blocked from public.feast_items f
        join public.menu_items m on m.id = f.item_id
        where f.feast_id = v_feast.id and (m.is_sold_out or not m.is_active) limit 1;
      if v_feast.is_sold_out or v_blocked is not null then
        raise exception 'sold_out' using detail = v_feast.name;
      end if;
      select coalesce(array_agg(f.quantity || ' x ' || m.name order by f.sort_order), '{}')
        into v_contents
        from public.feast_items f join public.menu_items m on m.id = f.item_id
        where f.feast_id = v_feast.id;
      v_unit := v_feast.price_paise;
      v_lines := v_lines || jsonb_build_object('feast', v_feast.id, 'name', v_feast.name,
        'options', v_options, 'contents', v_contents, 'unit', v_unit, 'qty', v_qty);
    else
      raise exception 'bad_request';
    end if;
    v_subtotal := v_subtotal + v_unit * v_qty;
  end loop;

  if v_web and v_type = 'delivery'
     and v_subtotal < coalesce((v_delivery_settings ->> 'min_paise')::integer, 0) then
    raise exception 'delivery_minimum'
      using detail = trim_scale((v_delivery_settings ->> 'min_paise')::numeric / 100)::text;
  end if;

  if v_app is null then
    v_auto := (select value from public.settings where key = 'discount');
    if coalesce((v_auto ->> 'enabled')::boolean, false)
       and v_subtotal >= coalesce((v_auto ->> 'min_paise')::integer, 0) then
      v_auto_paise := floor(v_subtotal * least(greatest(coalesce((v_auto ->> 'percent')::integer, 0), 0), 90) / 100.0);
      -- The most it may take off. 0 means no limit.
      if coalesce((v_auto ->> 'max_paise')::integer, 0) > 0 then
        v_auto_paise := least(v_auto_paise, (v_auto ->> 'max_paise')::integer);
      end if;
    end if;
  end if;

  if not v_web then
    v_discount := coalesce((p_order ->> 'discount_paise')::integer, 0);
    if v_discount < 0 or v_discount > v_subtotal - v_auto_paise then
      raise exception 'bad_discount';
    end if;
    v_paid := coalesce((p_order ->> 'paid')::boolean, false) and v_method = 'shop';
  end if;
  if v_app is not null then
    -- The customer has already paid the app.
    v_paid := true;
  end if;

  if v_coupon is not null then
    v_coupon_paise := public.coupon_discount(v_coupon, v_subtotal - v_discount, v_phone, true);
    -- One discount to a bill: the bigger one. A code that loses is not used up.
    if v_coupon_paise > v_auto_paise then
      v_auto_paise := 0;
    else
      v_coupon_paise := 0;
    end if;
  end if;

  if v_points <> 0 then
    -- Points are used at the counter, after the phone is checked.
    if v_web or v_points < 0 then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    v_loyalty := (select value from public.settings where key = 'loyalty');
    if not coalesce((v_loyalty ->> 'enabled')::boolean, false) then
      raise exception 'points_off';
    end if;
    -- One order at a time for one number, so points cannot be used twice.
    perform pg_advisory_xact_lock(hashtextextended('points:' || coalesce(v_phone, ''), 0));
    select id into v_customer from public.customers where phone = v_phone;
    if v_points < coalesce((v_loyalty ->> 'min_points')::integer, 1)
       or v_points > coalesce((select sum(points) from public.loyalty_transactions where customer_id = v_customer), 0) then
      raise exception 'not_enough_points';
    end if;
    delete from public.phone_codes where phone = v_phone and verified_at > now() - interval '10 minutes';
    if not found then
      raise exception 'phone_not_verified';
    end if;
    v_points_paise := v_points * coalesce((v_loyalty ->> 'paise_per_point')::integer, 0);
    if v_points_paise > v_subtotal - v_auto_paise - v_discount - v_coupon_paise then
      raise exception 'too_many_points';
    end if;
  end if;

  v_tax := (select value from public.settings where key = 'gst');
  v_rate := coalesce((v_tax ->> 'rate_percent')::numeric, 0);
  v_included := coalesce((v_tax ->> 'prices_include_gst')::boolean, true);
  v_taxable := v_subtotal - v_auto_paise - v_discount - v_coupon_paise - v_points_paise + v_delivery;
  if v_included then
    v_gst := round(v_taxable * v_rate / (100 + v_rate));
    v_total := v_taxable;
  else
    v_gst := round(v_taxable * v_rate / 100);
    v_total := v_taxable + v_gst;
  end if;

  if v_app is not null then
    -- The app's amount, with no GST of ours: the app pays the GST on these.
    v_total := coalesce(v_app_total, v_subtotal);
    -- A different price on the app is not a discount that staff gave.
    v_discount := 0;
    v_rate := 0;
    v_included := true;
    v_gst := 0;
  end if;

  insert into public.orders (
    idempotency_key, source, type, status, payment_method, payment_status, paid_at, paid_by,
    table_id, table_name, customer_name, customer_phone, marketing_ok, note,
    subtotal_paise, discount_paise, delivery_paise, gst_rate_percent, gst_included, gst_paise,
    total_paise, created_by, coupon_code, coupon_paise, points_used, points_paise, via_whatsapp, app, app_ref)
  values (
    v_key, case when v_web then 'web' else 'pos' end, v_type,
    case when v_method = 'upi' then 'payment_pending' else 'waiting' end::public.order_status,
    v_method, case when v_paid then 'paid' else 'unpaid' end::public.payment_status,
    case when v_paid then now() end, case when v_paid then p_staff_id end,
    v_table.id, v_table.name, v_name, v_phone,
    coalesce((p_order ->> 'marketing_ok')::boolean, false) and v_phone is not null,
    coalesce(btrim(p_order ->> 'note'), ''),
    v_subtotal, v_auto_paise + v_discount + v_coupon_paise + v_points_paise, v_delivery, v_rate, v_included, v_gst, v_total,
    p_staff_id, case when v_coupon_paise > 0 then v_coupon end, v_coupon_paise, v_points, v_points_paise,
    v_web and v_whatsapp,
    v_app, case when v_app is not null then v_app_ref end)
  returning * into v_order;

  insert into public.order_items
    (order_id, dish_id, feast_id, name, options, contents, unit_paise, quantity, line_paise, sort_order)
  select v_order.id, (l ->> 'dish')::uuid, (l ->> 'feast')::uuid, l ->> 'name',
         array(select jsonb_array_elements_text(l -> 'options')),
         array(select jsonb_array_elements_text(l -> 'contents')),
         (l ->> 'unit')::integer, (l ->> 'qty')::integer,
         (l ->> 'unit')::integer * (l ->> 'qty')::integer, n
  from jsonb_array_elements(v_lines) with ordinality as t (l, n);

  if v_type = 'delivery' then
    insert into public.deliveries (order_id, address, pincode, lat, lng, distance_m)
    values (v_order.id, p_order ->> 'address', v_pin, v_lat, v_lng, v_distance);
  end if;

  insert into public.order_status_history (order_id, to_status, staff_id, staff_name)
  values (v_order.id, v_order.status, p_staff_id,
          (select full_name from public.staff where id = p_staff_id));

  if v_points > 0 then
    insert into public.loyalty_transactions (customer_id, order_id, points, kind)
    values (v_customer, v_order.id, -v_points, 'redeem');
  end if;

  -- The automatic discount is nobody's decision on this order, so it is not logged.
  if v_order.discount_paise > v_auto_paise then
    perform public.log_order_event(p_staff_id, 'discount_given', v_order.id,
      jsonb_build_object('order_no', v_order.order_no, 'discount_paise', v_order.discount_paise - v_auto_paise,
                         'subtotal_paise', v_subtotal));
  end if;
  if v_paid then
    perform public.log_order_event(p_staff_id, 'payment_received', v_order.id,
      jsonb_build_object('order_no', v_order.order_no, 'total_paise', v_total));
  end if;

  -- A counter order to be paid at the shop goes straight to the kitchen.
  if not v_web and v_method = 'shop' then
    update public.orders set status = 'accepted' where id = v_order.id;
    insert into public.order_status_history (order_id, from_status, to_status, staff_id, staff_name)
    values (v_order.id, 'waiting', 'accepted', p_staff_id,
            (select full_name from public.staff where id = p_staff_id));
  end if;

  return jsonb_build_object('id', v_order.id, 'order_no', v_order.order_no,
    'token', v_order.tracking_token, 'total_paise', v_order.total_paise, 'created', true);
end;
$$;

-- ---------------------------------------------------------------- cooking time

alter table public.orders
  add column cook_minutes integer not null default 10 check (cook_minutes between 1 and 180),
  add column cooking_started_at timestamptz;

update public.orders o
  set cooking_started_at = coalesce(
    (select max(h.created_at) from public.order_status_history h
      where h.order_id = o.id and h.to_status = 'preparing'), o.updated_at)
  where o.status = 'preparing';

-- The clock starts when cooking does, whichever screen started it.
create or replace function public.start_cooking_clock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'preparing' and old.status is distinct from new.status then
    new.cooking_started_at := now();
  end if;
  return new;
end;
$$;
create trigger orders_cooking_clock before update of status on public.orders
  for each row execute function public.start_cooking_clock();

-- The cook gives an order more or less time, before or while it is cooking.
-- Returns the new number of minutes.
create or replace function public.change_cook_time(p_order_id uuid, p_by integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_from integer;
  v_to integer;
begin
  if not coalesce(public.current_staff_role() in ('owner', 'manager', 'kitchen'), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_by is null or p_by = 0 or p_by not between -60 and 60 then
    raise exception 'bad_request';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_order.status not in ('accepted', 'preparing') then
    raise exception 'invalid_status_change';
  end if;
  v_from := v_order.cook_minutes;
  -- More time on a late order is counted from now, not from when it was due.
  if p_by > 0 and v_order.status = 'preparing' then
    v_from := greatest(v_from, ceil(extract(epoch from now() - v_order.cooking_started_at) / 60)::integer);
  end if;
  v_to := least(greatest(v_from + p_by, 5), 180);
  update public.orders set cook_minutes = v_to where id = p_order_id;
  return v_to;
end;
$$;
revoke all on function public.change_cook_time(uuid, integer), public.start_cooking_clock()
  from public, anon, authenticated;
grant execute on function public.change_cook_time(uuid, integer) to authenticated, service_role;

create or replace function public.kitchen_orders()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(public.current_staff_role() in ('owner', 'manager', 'kitchen'), false) is false then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id, 'order_no', o.order_no, 'type', o.type, 'table', o.table_name,
      'status', o.status, 'note', o.note, 'app', o.app, 'app_ref', o.app_ref,
      'cook_minutes', o.cook_minutes, 'cooking_since', o.cooking_started_at,
      'since', coalesce((select h.created_at from public.order_status_history h
                         where h.order_id = o.id and h.to_status = o.status order by h.id desc limit 1),
                        o.updated_at),
      'items', (select jsonb_agg(jsonb_build_object(
                  'name', i.name, 'options', i.options, 'contents', i.contents,
                  'quantity', i.quantity) order by i.sort_order)
                from public.order_items i where i.order_id = o.id)
    ) order by o.created_at)
    from public.orders o where o.status in ('accepted', 'preparing', 'ready')
  ), '[]'::jsonb);
end;
$$;

create or replace function public.rider_orders()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.staff_role := public.current_staff_role();
  v_me uuid := (select auth.uid());
  v_today timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  if not coalesce(v_role in ('owner', 'manager', 'rider'), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'order_no', o.order_no,
        'status', o.status,
        'cook_minutes', o.cook_minutes,
        'cooking_since', o.cooking_started_at,
        'cash', o.payment_method = 'shop',
        'due_paise', case when o.payment_status = 'paid' then 0
                          else greatest(o.total_paise - public.paid_so_far(o.id), 0) end,
        'address', d.address,
        'pincode', d.pincode,
        'lat', d.lat,
        'lng', d.lng,
        'distance_m', d.distance_m,
        'mine', coalesce(d.rider_id = v_me, false),
        'rider', d.rider_name,
        'name', case when v_role <> 'rider' or d.rider_id = v_me then o.customer_name end,
        'phone', case when v_role <> 'rider' or d.rider_id = v_me then o.customer_phone end,
        'note', case when v_role <> 'rider' or d.rider_id = v_me then o.note else '' end,
        'since', coalesce(
          (select max(h.created_at) from public.order_status_history h
            where h.order_id = o.id and h.to_status = o.status), o.created_at),
        'items', (
          select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'options', i.options, 'quantity', i.quantity)
                                    order by i.sort_order), '[]'::jsonb)
          from public.order_items i where i.order_id = o.id)
      ) order by o.created_at)
      from public.orders o
      join public.deliveries d on d.order_id = o.id
      where o.type = 'delivery' and o.app is null
        and o.status in ('accepted', 'preparing', 'ready', 'out_for_delivery')
        and (v_role <> 'rider' or d.rider_id = v_me or (d.rider_id is null and d.rider_name is null))
    ), '[]'::jsonb),
    'delivered_today', (
      select count(*) from public.orders o join public.deliveries d on d.order_id = o.id
      where d.rider_id = v_me and o.status = 'completed' and o.updated_at >= v_today),
    -- Cash this person took at the door today, to hand over at the counter.
    'cash_today_paise', case when v_role = 'rider' then (
      select coalesce(sum(p.amount_paise), 0) from public.payments p
      where p.received_by = v_me and p.method = 'cash' and p.received_at >= v_today) else 0 end
  );
end;
$$;
