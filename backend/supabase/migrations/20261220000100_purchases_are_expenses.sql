-- Inventory purchases count as an expense, and the report shows them day by day.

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
  v_bought bigint;
  v_refunds bigint;
  v_sales jsonb;
begin
  if not public.has_role('owner', 'manager') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select coalesce(sum(total_paise), 0) into v_bought from public.purchases
    where bought_on between v_first and v_last;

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
    'purchases_paise', v_bought,
    -- What was bought, for each day and then for each thing on that day. It
    -- belongs to no channel, so a choice of channels leaves it out.
    'purchases_by_day', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', d.day, 'bills', coalesce(x.bills, 0), 'total_paise', coalesce(x.total, 0)) order by d.day), '[]')
      from (select generate_series(v_first, v_last, interval '1 day')::date as day where p_channels is null) d
      left join (select bought_on as day, count(*) as bills, sum(total_paise) as total from public.purchases
                 where bought_on between v_first and v_last group by 1) x using (day)),
    'purchases', (select coalesce(jsonb_agg(jsonb_build_object(
        'day', day, 'name', name, 'unit', unit, 'quantity', q, 'cost_paise', c) order by day desc, c desc, name), '[]')
      from (select p.bought_on as day, i.name, i.unit, sum(l.quantity) as q, sum(l.cost_paise) as c
            from public.purchases p
            join public.purchase_items l on l.purchase_id = p.id
            join public.ingredients i on i.id = l.ingredient_id
            where p.bought_on between v_first and v_last and p_channels is null
            group by p.bought_on, i.name, i.unit) x),
    -- Inventory purchases are an expense, beside those typed under Expenses.
    'expenses', (select coalesce(jsonb_agg(jsonb_build_object('category', category, 'total_paise', t) order by t desc), '[]')
      from (select category, sum(amount_paise) as t from public.expenses
            where spent_on between v_first and v_last group by category
            union all
            select 'Inventory purchases', v_bought where v_bought > 0) x),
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

  -- Profit is for the owner only. Stock counts when it is bought, as one of the
  -- expenses, so what is later used or wasted is not taken off a second time.
  -- For some channels alone, expenses belong to no channel: the ingredients
  -- their orders used are taken off instead.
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
                      - case when p_channels is null then v_expenses else v_ingredients + v_wasted end
                      - v_refunds,
      -- Some ingredient was used that was never bought here, so its cost is unknown.
      'cost_missing', exists (
        select 1 from jsonb_array_elements((v_result -> 'ingredients') || (v_result -> 'wastage')) e
        where (e ->> 'cost_missing')::boolean)));
  end if;
  return v_result;
end;
$$;
