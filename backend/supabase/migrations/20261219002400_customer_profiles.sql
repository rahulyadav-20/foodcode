-- Customer profiles: allergies and notes on top of the history that orders and
-- bookings already hold.
alter table public.customers
  add column allergies text not null default '' check (char_length(allergies) <= 200),
  add column notes text not null default '' check (char_length(notes) <= 500);

create index if not exists orders_customer_phone_idx on public.orders (customer_phone);
create index if not exists reservations_customer_phone_idx on public.reservations (customer_phone);

-- Orders counts paid orders. Spend is the money received less the money given back.
create or replace function public.customer_list(p_search text default '', p_phone text default null)
returns table (
  phone text, name text, allergies text, notes text,
  orders bigint, spend_paise bigint, bookings bigint, last_seen timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_search text := btrim(coalesce(p_search, ''));
  v_digits text := regexp_replace(coalesce(p_search, ''), '\D', '', 'g');
begin
  if not coalesce(public.has_role('owner', 'manager', 'cashier'), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
  select c.phone, c.name, c.allergies, c.notes,
    (select count(*) from public.orders o where o.customer_phone = c.phone
      and o.payment_status = 'paid' and o.status not in ('rejected', 'cancelled')),
    coalesce((select sum(p.amount_paise) from public.payments p
              join public.orders o on o.id = p.order_id where o.customer_phone = c.phone), 0)
      - coalesce((select sum(r.amount_paise) from public.refunds r
                  join public.orders o on o.id = r.order_id where o.customer_phone = c.phone), 0),
    (select count(*) from public.reservations v where v.customer_phone = c.phone),
    greatest(
      (select max(o.created_at) from public.orders o where o.customer_phone = c.phone),
      (select max(v.created_at) from public.reservations v where v.customer_phone = c.phone))
  from public.customers c
  where (p_phone is null or c.phone = p_phone)
    and (v_search = '' or strpos(lower(coalesce(c.name, '')), lower(v_search)) > 0
         or (length(v_digits) >= 3 and strpos(c.phone, v_digits) > 0))
  order by 8 desc nulls last, c.created_at desc
  limit 100;
end;
$$;

create or replace function public.save_customer_notes(p_phone text, p_allergies text, p_notes text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.customers;
begin
  if not coalesce(public.has_role('owner', 'manager', 'cashier'), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.customers set allergies = btrim(coalesce(p_allergies, '')), notes = btrim(coalesce(p_notes, ''))
  where phone = p_phone returning * into v;
  if not found then
    raise exception 'not_found';
  end if;
  perform public.write_activity('customer_updated', 'customers', v.id::text,
    jsonb_build_object('name', coalesce(v.name, v.phone)));
  -- The kitchen screen reads itself again, so a new warning shows at once.
  insert into public.order_pings default values;
end;
$$;

revoke all on function public.customer_list(text, text) from public, anon;
revoke all on function public.save_customer_notes(text, text, text) from public, anon;
grant execute on function public.customer_list(text, text) to authenticated, service_role;
grant execute on function public.save_customer_notes(text, text, text) to authenticated, service_role;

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
      'status', o.status, 'note', o.note,
      -- A warning for the cook. Nothing else about the customer is sent.
      'allergy', (select nullif(c.allergies, '') from public.customers c where c.phone = o.customer_phone), 'app', o.app, 'app_ref', o.app_ref,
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
