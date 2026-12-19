-- Toing, what each delivery app keeps from an order, and reports by where the
-- order came from.

alter table public.orders drop constraint orders_app_check;
alter table public.orders
  add constraint orders_app_check check (app in ('swiggy', 'zomato', 'toing')),
  -- What the app keeps and pays for this order, worked out when it was typed
  -- in, so a later change of rates leaves old orders alone. Null if the app's
  -- rates were not set.
  add column app_payout jsonb;

-- ---------------------------------------------------------------- the rates

-- In hundredths of a percent. "on" says what the app counts its share on: the
-- item total, or the order value with GST. Swiggy and Toing are as on the
-- restaurant's payout screens of December 2026. Zomato's are not known.
insert into public.settings (key, value, is_public)
values ('app_rates', '{
  "gst": 500, "fee_tax": 1800, "tds": 10,
  "swiggy": {"commission": 2600, "on": "order", "payment_fee": 0},
  "toing": {"commission": 1500, "on": "item", "payment_fee": 200},
  "zomato": null
}', false)
on conflict (key) do nothing;

-- From the order value: the app keeps the GST to pay it itself, its commission
-- and payment fee, GST on those two, and TDS.
create or replace function public.app_payout(p_app text, p_value integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_rates jsonb := (select value from public.settings where key = 'app_rates');
  v_app jsonb := v_rates -> p_app;
  v_item integer;
  v_base integer;
  v_commission integer;
  v_fee integer;
  v_fee_tax integer;
  v_tds integer;
begin
  if v_app is null or jsonb_typeof(v_app) <> 'object' then
    return null;
  end if;
  v_item := round(p_value * 10000.0 / (10000 + (v_rates ->> 'gst')::integer));
  v_base := case when v_app ->> 'on' = 'order' then p_value else v_item end;
  v_commission := round(v_base::numeric * (v_app ->> 'commission')::integer / 10000);
  v_fee := round(v_base::numeric * (v_app ->> 'payment_fee')::integer / 10000);
  v_fee_tax := round((v_commission + v_fee)::numeric * (v_rates ->> 'fee_tax')::integer / 10000);
  v_tds := round(v_item::numeric * (v_rates ->> 'tds')::integer / 10000);
  return jsonb_build_object(
    'item_total', v_item, 'gst', p_value - v_item, 'commission', v_commission,
    'payment_fee', v_fee, 'fee_tax', v_fee_tax, 'tds', v_tds,
    'payout', v_item - v_commission - v_fee - v_fee_tax - v_tds);
end;
$$;
revoke all on function public.app_payout(text, integer) from public, anon, authenticated;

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
  -- Swiggy, Zomato or Toing, for an order typed in from one of them.
  v_app text := nullif(p_order ->> 'app', '');
  v_app_ref text := nullif(btrim(p_order ->> 'app_ref'), '');
  -- The order value the app shows, which is what its customer paid.
  v_app_total integer := (p_order ->> 'app_total_paise')::integer;
  v_app_payout jsonb;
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
    if v_app not in ('swiggy', 'zomato', 'toing') or v_type <> 'takeaway' then
      raise exception 'bad_request';
    end if;
    if v_app_ref is null then
      raise exception 'app_ref_required';
    end if;
    if v_app_total is null then
      raise exception 'app_amount_required';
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
    v_total := v_app_total;
    v_app_payout := public.app_payout(v_app, v_app_total);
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
    total_paise, created_by, coupon_code, coupon_paise, points_used, points_paise, via_whatsapp, app, app_ref, app_payout)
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
    v_app, case when v_app is not null then v_app_ref end, v_app_payout)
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
    'token', v_order.tracking_token, 'total_paise', v_order.total_paise, 'created', true,
    'payout_paise', (v_order.app_payout ->> 'payout')::integer);
end;
$$;

-- What an app pays for an order is money too, so it is fixed like the rest.
create or replace function public.guard_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.subtotal_paise, new.discount_paise, new.delivery_paise, new.gst_paise, new.total_paise,
      new.type, new.idempotency_key, new.tracking_token, new.app, new.app_payout)
     is distinct from
     (old.subtotal_paise, old.discount_paise, old.delivery_paise, old.gst_paise, old.total_paise,
      old.type, old.idempotency_key, old.tracking_token, old.app, old.app_payout) then
    raise exception 'order_is_fixed';
  end if;
  if old.payment_status = 'paid' and new.payment_status <> 'paid' then
    raise exception 'order_is_fixed';
  end if;

  if new.status is distinct from old.status then
    if not public.order_can_move(old.status, new.status, old.type) then
      raise exception 'invalid_status_change';
    end if;
    if new.status in ('rejected', 'cancelled') and coalesce(btrim(new.reason), '') = '' then
      raise exception 'reason_required';
    end if;
    -- Nothing is finished, and no online payment is accepted, until it is paid.
    if new.payment_status <> 'paid'
       and (new.status = 'completed' or (old.status = 'payment_pending' and new.status = 'accepted')) then
      raise exception 'not_paid';
    end if;
  end if;
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- reports

drop function public.report(timestamptz, timestamptz);
drop function public.report_base(timestamptz, timestamptz);

-- An order's channel is its delivery app, or else how the food is had.
-- p_channels picks some of them; null is everything. Expenses, purchases,
-- bookings and attendance belong to the whole restaurant and are never split.
create function public.report(p_from timestamptz, p_to timestamptz, p_channels text[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_first date := (p_from at time zone 'Asia/Kolkata')::date;
  v_last date := (p_to at time zone 'Asia/Kolkata')::date;
  v_result jsonb;
  v_ingredients bigint;
  v_wasted bigint;
  v_expenses bigint;
  v_refunds bigint;
  v_sales jsonb;
begin
  if not public.has_role('owner', 'manager') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  -- Money counts on the day it is received. Stopped orders are left out.
  with chosen as (
    select o.id, coalesce(o.app, o.type::text) as channel from public.orders o
    where p_channels is null or coalesce(o.app, o.type::text) = any (p_channels)
  ), paid as (
    select o.*, c.channel, (o.paid_at at time zone 'Asia/Kolkata') as paid_local,
           coalesce((o.app_payout ->> 'gst')::integer, 0) as app_gst,
           coalesce((o.app_payout ->> 'commission')::integer, 0) as commission,
           coalesce((o.app_payout ->> 'payment_fee')::integer, 0) as payment_fee,
           coalesce((o.app_payout ->> 'fee_tax')::integer, 0) as fee_tax,
           coalesce((o.app_payout ->> 'tds')::integer, 0) as tds
    from public.orders o join chosen c on c.id = o.id
    where o.payment_status = 'paid' and o.status not in ('rejected', 'cancelled')
      and o.paid_at >= p_from and o.paid_at < p_to
  ), stock as (
    select i.name, i.unit, m.kind, -m.quantity as quantity, -m.quantity * m.unit_cost as cost,
           m.unit_cost is null as no_cost
    from public.stock_movements m join public.ingredients i on i.id = m.ingredient_id
    where m.created_at >= p_from and m.created_at < p_to and m.kind in ('order', 'order_return', 'wastage')
      and (p_channels is null or m.order_id in (select id from chosen))
  ), stopped as (
    select o.* from public.orders o join chosen c on c.id = o.id
    where o.status in ('rejected', 'cancelled') and o.updated_at >= p_from and o.updated_at < p_to
  ), per_channel as (
    select channel, count(*) as orders, sum(total_paise) as total_paise, sum(app_gst) as gst_paise,
           sum(commission) as commission_paise, sum(payment_fee) as payment_fee_paise,
           sum(fee_tax) as fee_tax_paise, sum(tds) as tds_paise,
           sum(total_paise - app_gst - commission - payment_fee - fee_tax - tds) as received_paise,
           -- App orders whose share is not known, because the rates were not set.
           count(*) filter (where app is not null and app_payout is null) as unknown
    from paid group by channel
  )
  select jsonb_build_object(
    'filtered', p_channels is not null,
    'sales', (select jsonb_build_object(
        'orders', count(*), 'total_paise', coalesce(sum(total_paise), 0),
        'gst_paise', coalesce(sum(gst_paise), 0), 'discount_paise', coalesce(sum(discount_paise), 0),
        'app_gst_paise', coalesce(sum(app_gst), 0),
        'app_fees_paise', coalesce(sum(commission + payment_fee + fee_tax + tds), 0),
        -- What reaches the restaurant: apps keep their share and the GST.
        'received_paise', coalesce(sum(total_paise - app_gst - commission - payment_fee - fee_tax - tds), 0)) from paid),
    'channels', (select coalesce(jsonb_agg(to_jsonb(x) order by
        array_position(array['dine_in', 'takeaway', 'delivery', 'swiggy', 'zomato', 'toing'], x.channel)), '[]')
      from per_channel x),
    'by_day', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', d.day, 'orders', coalesce(x.orders, 0), 'total_paise', coalesce(x.total, 0)) order by d.day), '[]')
      from (select generate_series(v_first, v_last, interval '1 day')::date as day) d
      left join (select paid_local::date as day, count(*) as orders, sum(total_paise) as total from paid group by 1) x
        using (day)),
    'by_hour', (select coalesce(jsonb_agg(jsonb_build_object('hour', h, 'orders', n, 'total_paise', t) order by h), '[]')
      from (select extract(hour from paid_local)::int as h, count(*) as n, sum(total_paise) as t from paid group by 1) x),
    'by_type', (select coalesce(jsonb_agg(jsonb_build_object('type', type, 'source', source, 'orders', n, 'total_paise', t)
        order by type, source), '[]')
      from (select type, coalesce(app, source) as source, count(*) as n, sum(total_paise) as t from paid group by 1, 2) x),
    'dishes', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'quantity', q, 'total_paise', t)
        order by q desc, name), '[]')
      from (select i.name, sum(i.quantity) as q, sum(i.line_paise) as t
            from public.order_items i join paid p on p.id = i.order_id group by i.name) x),
    'not_sold', (select coalesce(jsonb_agg(m.name order by m.name), '[]') from public.menu_items m
      where m.is_active and not exists (
        select 1 from public.order_items i join paid p on p.id = i.order_id
        where i.dish_id = m.id or i.feast_id in (select feast_id from public.feast_items where item_id = m.id))),
    'ingredients', (select coalesce(jsonb_agg(jsonb_build_object(
        'name', name, 'unit', unit, 'quantity', q, 'cost_paise', c, 'cost_missing', missing) order by c desc, name), '[]')
      from (select name, unit, sum(quantity) as q, coalesce(round(sum(cost)), 0) as c, bool_or(no_cost) as missing
            from stock where kind in ('order', 'order_return') group by name, unit) x where q <> 0),
    'wastage', (select coalesce(jsonb_agg(jsonb_build_object(
        'name', name, 'unit', unit, 'quantity', q, 'cost_paise', c, 'cost_missing', missing) order by c desc, name), '[]')
      from (select name, unit, sum(quantity) as q, coalesce(round(sum(cost)), 0) as c, bool_or(no_cost) as missing
            from stock where kind = 'wastage' group by name, unit) x),
    'purchases_paise', (select coalesce(sum(total_paise), 0) from public.purchases
      where bought_on between v_first and v_last),
    'expenses', (select coalesce(jsonb_agg(jsonb_build_object('category', category, 'total_paise', t) order by t desc), '[]')
      from (select category, sum(amount_paise) as t from public.expenses
            where spent_on between v_first and v_last group by category) x),
    'cancelled', (select jsonb_build_object(
        'orders', count(*), 'total_paise', coalesce(sum(total_paise), 0),
        'reasons', coalesce((select jsonb_agg(jsonb_build_object('status', status, 'reason', reason, 'orders', n)
                             order by n desc, reason)
                             from (select status, coalesce(reason, '') as reason, count(*) as n from stopped group by 1, 2) r), '[]'))
      from stopped),
    -- From accepted to ready.
    'prep', (select jsonb_build_object('orders', count(*),
        'minutes', round((avg(extract(epoch from (r.at - a.at))) / 60)::numeric, 1))
      from (select order_id, min(created_at) as at from public.order_status_history
            where to_status = 'ready' and created_at >= p_from and created_at < p_to
              and order_id in (select id from chosen) group by order_id) r
      join (select order_id, min(created_at) as at from public.order_status_history
            where to_status = 'accepted' group by order_id) a using (order_id)),
    'bookings', (select jsonb_build_object(
        'total', count(*),
        'came', count(*) filter (where status in ('arrived', 'completed')),
        'no_show', count(*) filter (where status = 'no_show'),
        'cancelled', count(*) filter (where status = 'cancelled'))
      from public.reservations where starts_at >= p_from and starts_at < p_to),
    'customers', (select jsonb_build_object(
        'total', count(*),
        -- Returning: ordered before this period, or more than once in it.
        'returning', count(*) filter (where x.n > 1 or exists (
          select 1 from public.orders e where e.customer_phone = x.phone and e.payment_status = 'paid'
            and e.status not in ('rejected', 'cancelled') and e.paid_at < p_from)))
      from (select customer_phone as phone, count(*) as n from paid where customer_phone is not null group by 1) x),
    'coupons', (select coalesce(jsonb_agg(jsonb_build_object('code', coupon_code, 'uses', n, 'total_paise', t)
        order by n desc, coupon_code), '[]')
      from (select coupon_code, count(*) as n, sum(coupon_paise) as t from paid where coupon_code is not null group by 1) x),
    'points', (select jsonb_build_object(
        'earned', coalesce(sum(points) filter (where kind = 'earn'), 0),
        'used', coalesce(-sum(points) filter (where kind = 'redeem'), 0))
      from public.loyalty_transactions where created_at >= p_from and created_at < p_to
        and (p_channels is null or order_id in (select id from chosen))),
    'feedback', (select jsonb_build_object('count', count(*), 'average', round(avg(rating), 1))
      from public.feedback where created_at >= p_from and created_at < p_to
        and (p_channels is null or order_id in (select id from chosen))),
    'attendance', (select coalesce(jsonb_agg(jsonb_build_object('name', staff_name, 'shifts', n, 'minutes', m)
        order by staff_name), '[]')
      from (select staff_name, count(*) as n,
                   round(sum(extract(epoch from (coalesce(clock_out, p_to) - clock_in))) / 60) as m
            from public.attendance where clock_in >= p_from and clock_in < p_to group by staff_id, staff_name) x),
    'money', jsonb_build_object(
        'cash_paise', (select coalesce(sum(amount_paise), 0) from public.payments
                       where method = 'cash' and received_at >= p_from and received_at < p_to
                         and order_id in (select id from chosen)),
        'upi_paise', (select coalesce(sum(amount_paise), 0) from public.payments
                      where method = 'upi' and received_at >= p_from and received_at < p_to
                        and order_id in (select id from chosen)),
        'refunds_paise', (select coalesce(sum(amount_paise), 0) from public.refunds
                          where refunded_at >= p_from and refunded_at < p_to
                            and order_id in (select id from chosen)))
  ) into v_result;

  -- Profit is for the owner only. For some channels alone, the restaurant's
  -- expenses are not taken off, because they belong to no channel.
  if public.has_role('owner') then
    select coalesce(sum((e ->> 'cost_paise')::bigint), 0) into v_ingredients
      from jsonb_array_elements(v_result -> 'ingredients') e;
    select coalesce(sum((e ->> 'cost_paise')::bigint), 0) into v_wasted
      from jsonb_array_elements(v_result -> 'wastage') e;
    select coalesce(sum((e ->> 'total_paise')::bigint), 0) into v_expenses
      from jsonb_array_elements(v_result -> 'expenses') e;
    if p_channels is not null then
      v_expenses := 0;
    end if;
    v_refunds := (v_result #>> '{money,refunds_paise}')::bigint;
    v_sales := v_result -> 'sales';
    v_result := v_result || jsonb_build_object('profit', jsonb_build_object(
      'sales_paise', (v_sales ->> 'total_paise')::bigint,
      'gst_paise', (v_sales ->> 'gst_paise')::bigint,
      'ingredients_paise', v_ingredients,
      'wastage_paise', v_wasted,
      'expenses_paise', v_expenses,
      'profit_paise', (v_sales ->> 'received_paise')::bigint - (v_sales ->> 'gst_paise')::bigint
                      - v_ingredients - v_wasted - v_expenses - v_refunds,
      -- Some ingredient was used that was never bought here, so its cost is unknown.
      'cost_missing', exists (
        select 1 from jsonb_array_elements((v_result -> 'ingredients') || (v_result -> 'wastage')) e
        where (e ->> 'cost_missing')::boolean)));
  end if;
  return v_result;
end;
$$;
revoke all on function public.report(timestamptz, timestamptz, text[]) from public, anon;
grant execute on function public.report(timestamptz, timestamptz, text[]) to authenticated, service_role;
