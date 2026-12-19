-- The restaurant is open until 3 in the morning, so its day ends then and not at
-- midnight: an order paid at 1 am belongs to the evening before. The website
-- works this out the same way (frontend/src/lib/orders/time.ts).
create or replace function public.business_date(p_at timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select ((p_at at time zone 'Asia/Kolkata') - interval '3 hours')::date;
$$;

create or replace function public.business_day_start(p_day date)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (p_day::timestamp + interval '3 hours') at time zone 'Asia/Kolkata';
$$;

-- The functions below are as before, apart from where a day begins.

create or replace function public.report(p_from timestamptz, p_to timestamptz, p_channels text[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_first date := public.business_date(p_from);
  v_last date := public.business_date(p_to);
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
      left join (select public.business_date(paid_at) as day, count(*) as orders, sum(total_paise) as total from paid group by 1) x
        using (day)),
    'by_hour', (select coalesce(jsonb_agg(jsonb_build_object('hour', h, 'orders', n, 'total_paise', t) order by (h + 21) % 24), '[]')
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

create or replace function public.day_totals(p_day date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := public.business_day_start(p_day);
  v_to timestamptz := public.business_day_start(p_day + 1);
begin
  if not public.is_counter() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'cash_paise', (select coalesce(sum(amount_paise), 0) from public.payments
                   where method = 'cash' and received_at >= v_from and received_at < v_to),
    'upi_paise', (select coalesce(sum(amount_paise), 0) from public.payments
                  where method = 'upi' and received_at >= v_from and received_at < v_to),
    'cash_refund_paise', (select coalesce(sum(amount_paise), 0) from public.refunds
                          where method = 'cash' and refunded_at >= v_from and refunded_at < v_to),
    'upi_refund_paise', (select coalesce(sum(amount_paise), 0) from public.refunds
                         where method = 'upi' and refunded_at >= v_from and refunded_at < v_to),
    'payments', (select count(*) from public.payments where received_at >= v_from and received_at < v_to));
end;
$$;

create or replace function public.close_day(p_day date, p_counted integer, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_totals jsonb;
  v_expected integer;
  v_again boolean;
begin
  if not public.is_counter() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_day is null or p_day > public.business_date(now()) or p_counted is null or p_counted < 0 then
    raise exception 'bad_request';
  end if;
  v_totals := public.day_totals(p_day);
  v_expected := (v_totals ->> 'cash_paise')::integer - (v_totals ->> 'cash_refund_paise')::integer;
  v_again := exists (select 1 from public.cash_closings where day = p_day);
  insert into public.cash_closings as c (day, expected_cash_paise, counted_cash_paise, upi_paise, note, closed_by, closed_by_name)
  values (p_day, v_expected, p_counted,
          (v_totals ->> 'upi_paise')::integer - (v_totals ->> 'upi_refund_paise')::integer,
          coalesce(btrim(p_note), ''), (select auth.uid()),
          (select full_name from public.staff where id = (select auth.uid())))
  on conflict (day) do update set
    expected_cash_paise = excluded.expected_cash_paise, counted_cash_paise = excluded.counted_cash_paise,
    upi_paise = excluded.upi_paise, note = excluded.note, closed_at = now(),
    closed_by = excluded.closed_by, closed_by_name = excluded.closed_by_name;
  perform public.write_activity(case when v_again then 'day_reclosed' else 'day_closed' end, 'cash_closings',
    p_day::text, jsonb_build_object('day', p_day, 'expected_paise', v_expected, 'counted_paise', p_counted));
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
  v_today timestamptz := public.business_day_start(public.business_date(now()));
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

create or replace function public.coupon_discount(
  p_code text, p_subtotal integer, p_phone text, p_check_phone boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.coupons;
  v_today date := public.business_date(now());
  v_off integer;
begin
  -- The lock makes two orders take turns at the last use.
  select * into v from public.coupons where code = upper(btrim(p_code)) for update;
  if not found or not v.is_active
     or (v.starts_on is not null and v_today < v.starts_on)
     or (v.ends_on is not null and v_today > v.ends_on) then
    raise exception 'bad_coupon';
  end if;
  if p_subtotal < v.min_order_paise then
    raise exception 'coupon_min' using detail = (v.min_order_paise / 100)::text;
  end if;
  if v.max_uses is not null and v.max_uses <= (
    select count(*) from public.orders where coupon_code = v.code and status not in ('rejected', 'cancelled')) then
    raise exception 'bad_coupon';
  end if;
  if v.once_per_phone and p_check_phone then
    if p_phone is null then
      raise exception 'coupon_phone';
    end if;
    if exists (select 1 from public.orders where coupon_code = v.code and customer_phone = p_phone
               and status not in ('rejected', 'cancelled')) then
      raise exception 'bad_coupon';
    end if;
  end if;
  v_off := case when v.kind = 'percent' then floor(p_subtotal * v.value / 100.0) else v.value end;
  return least(v_off, coalesce(v.max_off_paise, v_off), p_subtotal);
end;
$$;
