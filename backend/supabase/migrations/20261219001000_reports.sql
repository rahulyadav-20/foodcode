-- One report for a stretch of time. The screen, the Excel file and the CSV file
-- are all made from it, so their totals cannot differ. Days are Indian days.

create or replace function public.report(p_from timestamptz, p_to timestamptz)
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
  v_profit jsonb;
  v_ingredients bigint;
  v_wasted bigint;
  v_expenses bigint;
begin
  if not public.has_role('owner', 'manager') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  -- Money counts on the day it is received. Stopped orders are left out.
  with paid as (
    select o.*, (o.paid_at at time zone 'Asia/Kolkata') as paid_local
    from public.orders o
    where o.payment_status = 'paid' and o.status not in ('rejected', 'cancelled')
      and o.paid_at >= p_from and o.paid_at < p_to
  ), stock as (
    select i.name, i.unit, m.kind, -m.quantity as quantity, -m.quantity * m.unit_cost as cost,
           m.unit_cost is null as no_cost
    from public.stock_movements m join public.ingredients i on i.id = m.ingredient_id
    where m.created_at >= p_from and m.created_at < p_to and m.kind in ('order', 'order_return', 'wastage')
  ), stopped as (
    select * from public.orders
    where status in ('rejected', 'cancelled') and updated_at >= p_from and updated_at < p_to
  )
  select jsonb_build_object(
    'sales', (select jsonb_build_object(
        'orders', count(*), 'total_paise', coalesce(sum(total_paise), 0),
        'gst_paise', coalesce(sum(gst_paise), 0), 'discount_paise', coalesce(sum(discount_paise), 0)) from paid),
    'by_day', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', d.day, 'orders', coalesce(x.orders, 0), 'total_paise', coalesce(x.total, 0)) order by d.day), '[]')
      from (select generate_series(v_first, v_last, interval '1 day')::date as day) d
      left join (select paid_local::date as day, count(*) as orders, sum(total_paise) as total from paid group by 1) x
        using (day)),
    'by_hour', (select coalesce(jsonb_agg(jsonb_build_object('hour', h, 'orders', n, 'total_paise', t) order by h), '[]')
      from (select extract(hour from paid_local)::int as h, count(*) as n, sum(total_paise) as t from paid group by 1) x),
    'by_type', (select coalesce(jsonb_agg(jsonb_build_object('type', type, 'source', source, 'orders', n, 'total_paise', t)
        order by type, source), '[]')
      from (select type, source, count(*) as n, sum(total_paise) as t from paid group by 1, 2) x),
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
            where to_status = 'ready' and created_at >= p_from and created_at < p_to group by order_id) r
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
      from public.loyalty_transactions where created_at >= p_from and created_at < p_to),
    'feedback', (select jsonb_build_object('count', count(*), 'average', round(avg(rating), 1))
      from public.feedback where created_at >= p_from and created_at < p_to),
    'attendance', (select coalesce(jsonb_agg(jsonb_build_object('name', staff_name, 'shifts', n, 'minutes', m)
        order by staff_name), '[]')
      from (select staff_name, count(*) as n,
                   round(sum(extract(epoch from (coalesce(clock_out, p_to) - clock_in))) / 60) as m
            from public.attendance where clock_in >= p_from and clock_in < p_to group by staff_id, staff_name) x)
  ) into v_result;

  -- Profit is for the owner only.
  if public.has_role('owner') then
    select coalesce(sum((e ->> 'cost_paise')::bigint), 0) into v_ingredients
      from jsonb_array_elements(v_result -> 'ingredients') e;
    select coalesce(sum((e ->> 'cost_paise')::bigint), 0) into v_wasted
      from jsonb_array_elements(v_result -> 'wastage') e;
    select coalesce(sum((e ->> 'total_paise')::bigint), 0) into v_expenses
      from jsonb_array_elements(v_result -> 'expenses') e;
    v_profit := jsonb_build_object(
      'sales_paise', (v_result #>> '{sales,total_paise}')::bigint,
      'gst_paise', (v_result #>> '{sales,gst_paise}')::bigint,
      'ingredients_paise', v_ingredients,
      'wastage_paise', v_wasted,
      'expenses_paise', v_expenses,
      'profit_paise', (v_result #>> '{sales,total_paise}')::bigint - (v_result #>> '{sales,gst_paise}')::bigint
                      - v_ingredients - v_wasted - v_expenses,
      -- Some ingredient was used that was never bought here, so its cost is unknown.
      'cost_missing', exists (
        select 1 from jsonb_array_elements((v_result -> 'ingredients') || (v_result -> 'wastage')) e
        where (e ->> 'cost_missing')::boolean));
    v_result := v_result || jsonb_build_object('profit', v_profit);
  end if;
  return v_result;
end;
$$;

revoke all on function public.report(timestamptz, timestamptz) from public, anon;
grant execute on function public.report(timestamptz, timestamptz) to authenticated, service_role;
