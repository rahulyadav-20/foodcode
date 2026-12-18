-- The manager may do everything except staff accounts and profit reports.
-- The store keeper works with inventory only.

create or replace function public.has_role(variadic p_roles public.staff_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_staff_role() = any (p_roles), false);
$$;
revoke all on function public.has_role(public.staff_role[]) from public, anon;
grant execute on function public.has_role(public.staff_role[]) to authenticated, service_role;

alter policy categories_owner_delete on public.categories
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy categories_owner_insert on public.categories
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy categories_owner_update on public.categories
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])))
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy categories_staff_read on public.categories
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'cashier'::staff_role, 'manager'::staff_role, 'store_keeper'::staff_role])));
alter policy deliveries_counter_read on public.deliveries
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'cashier'::staff_role, 'manager'::staff_role])));
alter policy feast_items_owner_delete on public.feast_items
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy feast_items_owner_insert on public.feast_items
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy feast_items_owner_update on public.feast_items
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])))
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy feast_items_staff_read on public.feast_items
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'cashier'::staff_role, 'manager'::staff_role])));
alter policy feasts_owner_delete on public.feasts
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy feasts_owner_insert on public.feasts
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy feasts_owner_update on public.feasts
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])))
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy feasts_staff_read on public.feasts
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'cashier'::staff_role, 'manager'::staff_role])));
alter policy item_options_owner_delete on public.item_options
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy item_options_owner_insert on public.item_options
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy item_options_owner_update on public.item_options
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])))
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy item_options_staff_read on public.item_options
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'cashier'::staff_role, 'manager'::staff_role, 'store_keeper'::staff_role])));
alter policy menu_items_owner_delete on public.menu_items
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy menu_items_owner_insert on public.menu_items
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy menu_items_owner_update on public.menu_items
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])))
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy menu_items_staff_read on public.menu_items
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'cashier'::staff_role, 'manager'::staff_role, 'store_keeper'::staff_role])));
alter policy offers_owner_delete on public.offers
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy offers_owner_insert on public.offers
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy offers_owner_update on public.offers
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])))
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy offers_staff_read on public.offers
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'cashier'::staff_role, 'manager'::staff_role])));
alter policy order_items_counter_read on public.order_items
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'cashier'::staff_role, 'manager'::staff_role])));
alter policy order_history_counter_read on public.order_status_history
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'cashier'::staff_role, 'manager'::staff_role])));
alter policy orders_counter_read on public.orders
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'cashier'::staff_role, 'manager'::staff_role])));
alter policy reservations_counter_read on public.reservations
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'cashier'::staff_role, 'manager'::staff_role])));
alter policy tables_counter_read on public.restaurant_tables
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'cashier'::staff_role, 'manager'::staff_role])));
alter policy tables_owner_insert on public.restaurant_tables
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy tables_owner_update on public.restaurant_tables
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])))
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy settings_owner_insert on public.settings
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy settings_owner_update on public.settings
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])))
  with check ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role])));
alter policy settings_staff_read on public.settings
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'cashier'::staff_role, 'manager'::staff_role])));
alter policy table_sessions_counter_read on public.table_sessions
  using ((( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'cashier'::staff_role, 'manager'::staff_role])));
alter policy menu_photos_owner on storage.objects
  using (((bucket_id = 'menu-photos'::text) AND (( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role]))))
  with check (((bucket_id = 'menu-photos'::text) AND (( SELECT current_staff_role() AS current_staff_role) = ANY (ARRAY['owner'::staff_role, 'manager'::staff_role]))));

create or replace function public.change_order_status(
  p_order_id uuid, p_to public.order_status, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.staff_role := public.current_staff_role();
  v_order public.orders;
begin
  if v_role is null or v_role = 'store_keeper' or (v_role = 'kitchen' and p_to not in ('preparing', 'ready')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_order.status = p_to then
    raise exception 'invalid_status_change';
  end if;

  update public.orders
    set status = p_to,
        reason = case when p_to in ('rejected', 'cancelled') then nullif(btrim(p_reason), '') else reason end
    where id = p_order_id;

  insert into public.order_status_history (order_id, from_status, to_status, staff_id, staff_name, reason)
  select p_order_id, v_order.status, p_to, s.id, s.full_name,
         case when p_to in ('rejected', 'cancelled') then nullif(btrim(p_reason), '') end
  from public.staff s where s.id = (select auth.uid());

  if p_to in ('rejected', 'cancelled') then
    perform public.log_order_event((select auth.uid()), 'order_' || p_to::text, p_order_id,
      jsonb_build_object('order_no', v_order.order_no, 'reason', btrim(p_reason),
                         'was_paid', v_order.payment_status = 'paid'));
  end if;
end;
$$;

create or replace function public.mark_order_paid(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  if coalesce(public.current_staff_role() in ('owner', 'manager', 'cashier'), false) is false then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_order.payment_status = 'paid' then
    raise exception 'already_paid';
  end if;
  -- Money sent by UPI is checked and recorded in the payment phase.
  if v_order.payment_method <> 'shop' or v_order.status in ('rejected', 'cancelled') then
    raise exception 'cannot_take_payment';
  end if;
  update public.orders
    set payment_status = 'paid', paid_at = now(), paid_by = (select auth.uid())
    where id = p_order_id;
  perform public.log_order_event((select auth.uid()), 'payment_received', p_order_id,
    jsonb_build_object('order_no', v_order.order_no, 'total_paise', v_order.total_paise));
end;
$$;

create or replace function public.assign_rider(p_order_id uuid, p_name text, p_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(public.current_staff_role() in ('owner', 'manager', 'cashier'), false) is false then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.deliveries d
    set rider_name = btrim(p_name), rider_phone = p_phone,
        assigned_at = now(), assigned_by = (select auth.uid())
    from public.orders o
    where d.order_id = p_order_id and o.id = d.order_id
      and o.status not in ('completed', 'rejected', 'cancelled');
  if not found then
    raise exception 'not_found';
  end if;
end;
$$;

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

create or replace function public.place_reservation(p_booking jsonb, p_staff_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key uuid := (p_booking ->> 'idempotency_key')::uuid;
  v_starts timestamptz := (p_booking ->> 'starts_at')::timestamptz;
  v_guests integer := (p_booking ->> 'guests')::integer;
  v_name text := nullif(btrim(p_booking ->> 'name'), '');
  v_phone text := nullif(p_booking ->> 'phone', '');
  v_hours jsonb;
  v_table public.restaurant_tables;
  v_row public.reservations;
begin
  if v_key is null or v_starts is null then
    raise exception 'bad_request';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_key::text, 0));
  select * into v_row from public.reservations where idempotency_key = v_key;
  if found then
    return jsonb_build_object('id', v_row.id, 'booking_no', v_row.booking_no,
      'token', v_row.token, 'created', false);
  end if;

  if p_staff_id is not null and not exists (
    select 1 from public.staff where id = p_staff_id and is_active and role in ('owner', 'manager', 'cashier')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_name is null or v_phone is null then
    raise exception 'contact_required';
  end if;

  -- Bookings and walk-ins for one table wait for each other here.
  select * into v_table from public.restaurant_tables
    where id = (p_booking ->> 'table_id')::uuid and is_active for update;
  if not found then
    raise exception 'bad_table';
  end if;
  if v_guests is null or v_guests < 1 or v_guests > v_table.seats then
    raise exception 'too_many_guests';
  end if;
  if v_starts < now() - interval '5 minutes' then
    raise exception 'past_time';
  end if;
  if v_starts > now() + interval '60 days' then
    raise exception 'too_far';
  end if;
  -- Open when they arrive, and for at least an hour after.
  v_hours := (select value from public.settings where key = 'opening_hours');
  if not (public.is_open(v_hours, v_starts) and public.is_open(v_hours, v_starts + interval '59 minutes')) then
    raise exception 'outside_hours';
  end if;
  if public.table_state(v_table.id, v_starts) <> 'free' then
    raise exception 'table_taken';
  end if;

  begin
    insert into public.reservations (
      idempotency_key, source, status, table_id, table_name, starts_at, ends_at, guests,
      customer_name, customer_phone, marketing_ok, occasion, requests, created_by)
    values (
      v_key, case when p_staff_id is null then 'web' else 'staff' end,
      case when p_staff_id is null then 'pending' else 'confirmed' end::public.reservation_status,
      v_table.id, v_table.name, v_starts, v_starts + public.booking_length(), v_guests,
      v_name, v_phone, coalesce((p_booking ->> 'marketing_ok')::boolean, false),
      coalesce(btrim(p_booking ->> 'occasion'), ''), coalesce(btrim(p_booking ->> 'requests'), ''),
      p_staff_id)
    returning * into v_row;
  exception when exclusion_violation then
    raise exception 'table_taken';
  end;

  return jsonb_build_object('id', v_row.id, 'booking_no', v_row.booking_no,
    'token', v_row.token, 'created', true);
end;
$$;

create or replace function public.require_counter_staff()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if coalesce(public.current_staff_role() in ('owner', 'manager', 'cashier'), false) is false then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end;
$$;
