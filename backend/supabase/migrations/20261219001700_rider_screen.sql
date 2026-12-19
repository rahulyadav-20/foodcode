-- The rider's own screen: what is to be delivered, and saying it has been.
-- A rider reads and changes nothing but through the functions here.

alter table public.deliveries add column rider_id uuid references public.staff (id) on delete set null;
create index deliveries_rider_idx on public.deliveries (rider_id);

-- Named, not "everyone but": a new role can move nothing until it is added here.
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
  if not coalesce(v_role in ('owner', 'manager', 'cashier')
                  or (v_role = 'kitchen' and p_to in ('preparing', 'ready')), false) then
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

-- A name and number typed in, for someone without a login.
create or replace function public.assign_rider(p_order_id uuid, p_name text, p_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_counter() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.deliveries d
    set rider_id = null, rider_name = btrim(p_name), rider_phone = p_phone,
        assigned_at = now(), assigned_by = (select auth.uid())
    from public.orders o
    where d.order_id = p_order_id and o.id = d.order_id
      and o.status not in ('completed', 'rejected', 'cancelled');
  if not found then
    raise exception 'not_found';
  end if;
end;
$$;

-- The riders the counter can choose from. Staff lists are otherwise the owner's.
create or replace function public.delivery_riders()
returns table (id uuid, full_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.full_name from public.staff s
  where s.role = 'rider' and s.is_active and public.is_counter()
  order by s.full_name;
$$;

-- Gives a delivery to a rider with a login, or with no rider back to everyone.
create or replace function public.assign_rider_login(p_order_id uuid, p_rider_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if not public.is_counter() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_rider_id is not null then
    select full_name into v_name from public.staff where id = p_rider_id and role = 'rider' and is_active;
    if not found then
      raise exception 'not_found';
    end if;
  end if;
  update public.deliveries d
    set rider_id = p_rider_id, rider_name = v_name, rider_phone = null,
        assigned_at = case when p_rider_id is not null then now() end,
        assigned_by = case when p_rider_id is not null then (select auth.uid()) end
    from public.orders o
    where d.order_id = p_order_id and o.id = d.order_id
      and o.status not in ('completed', 'rejected', 'cancelled');
  if not found then
    raise exception 'not_found';
  end if;
end;
$$;

/*
 * A rider gets their own deliveries and those nobody has taken. The customer's
 * name, number and note come only once the delivery is theirs. The owner and
 * manager see them all.
 */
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

/*
 * "Picked up" and "Delivered". Picking up a delivery nobody has makes it the
 * rider's, so two riders cannot both take it, even if the counter has already
 * sent it out. Delivering an unpaid cash order records the cash as taken by
 * whoever pressed it.
 */
create or replace function public.rider_move(p_order_id uuid, p_to public.order_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.staff_role := public.current_staff_role();
  v_me uuid := (select auth.uid());
  v_order public.orders;
  v_delivery public.deliveries;
  v_free boolean;
  v_taking boolean;
begin
  if not coalesce(v_role in ('owner', 'manager', 'rider') and p_to in ('out_for_delivery', 'completed'), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_order from public.orders
    where id = p_order_id and type = 'delivery' and app is null for update;
  if not found then
    raise exception 'not_found';
  end if;
  select * into v_delivery from public.deliveries where order_id = p_order_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  v_free := v_delivery.rider_id is null and v_delivery.rider_name is null;
  v_taking := v_role = 'rider' and v_free and p_to = 'out_for_delivery';
  if v_role = 'rider' and v_delivery.rider_id is distinct from v_me and not v_taking then
    raise exception 'not_yours';
  end if;
  if v_order.status::text <> (case p_to when 'completed' then 'out_for_delivery' else 'ready' end)
     and not (v_taking and v_order.status = 'out_for_delivery') then
    raise exception 'invalid_status_change';
  end if;

  if v_taking then
    update public.deliveries
      set rider_id = v_me, rider_name = (select full_name from public.staff where id = v_me),
          assigned_at = now(), assigned_by = v_me
      where order_id = p_order_id;
    -- Already sent out: only who has it was missing.
    if v_order.status = 'out_for_delivery' then
      return;
    end if;
  end if;

  if p_to = 'completed' and v_order.payment_status <> 'paid' then
    if v_order.payment_method <> 'shop' then
      raise exception 'not_paid';
    end if;
    perform public.log_order_event(v_me, 'payment_received', p_order_id,
      jsonb_build_object('order_no', v_order.order_no,
                         'total_paise', v_order.total_paise - public.paid_so_far(p_order_id), 'method', 'cash'));
    -- The payment row and the bill follow from this, as at the counter.
    update public.orders set payment_status = 'paid', paid_at = now(), paid_by = v_me where id = p_order_id;
  end if;

  update public.orders set status = p_to where id = p_order_id;

  insert into public.order_status_history (order_id, from_status, to_status, staff_id, staff_name)
  select p_order_id, v_order.status, p_to, s.id, s.full_name
  from public.staff s where s.id = v_me;
end;
$$;

revoke all on function public.delivery_riders(), public.assign_rider_login(uuid, uuid),
  public.rider_orders(), public.rider_move(uuid, public.order_status)
  from public, anon;
grant execute on function public.delivery_riders(), public.assign_rider_login(uuid, uuid),
  public.rider_orders(), public.rider_move(uuid, public.order_status)
  to authenticated, service_role;
