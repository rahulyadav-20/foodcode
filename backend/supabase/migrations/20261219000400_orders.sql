-- Orders: tables, orders with their lines and history, deliveries and the rules
-- for placing and moving them. All money is whole paise and is worked out here.

create type public.order_type as enum ('dine_in', 'takeaway', 'delivery');
create type public.order_status as enum (
  'payment_pending', 'waiting', 'accepted', 'preparing', 'ready',
  'out_for_delivery', 'completed', 'rejected', 'cancelled');
create type public.payment_method as enum ('shop', 'upi');
create type public.payment_status as enum ('unpaid', 'paid');

-- ---------------------------------------------------------------- tables

create table public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 30),
  seats integer not null check (seats between 1 and 20),
  -- Goes into the table's QR link. Random, so it cannot be guessed.
  code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index restaurant_tables_name_unique on public.restaurant_tables (lower(name));
create trigger restaurant_tables_updated_at before update on public.restaurant_tables
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- orders

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity (start with 1001) unique,
  -- The private tracking link.
  tracking_token uuid not null unique default gen_random_uuid(),
  -- Sent by the browser, so a double tap makes one order.
  idempotency_key uuid not null unique,
  source text not null check (source in ('web', 'pos')),
  type public.order_type not null,
  status public.order_status not null,
  payment_method public.payment_method not null default 'shop',
  payment_status public.payment_status not null default 'unpaid',
  paid_at timestamptz,
  paid_by uuid references public.staff (id) on delete set null,
  table_id uuid references public.restaurant_tables (id) on delete restrict,
  table_name text,
  customer_name text check (char_length(customer_name) <= 60),
  customer_phone text check (customer_phone ~ '^\+91[6-9][0-9]{9}$'),
  marketing_ok boolean not null default false,
  note text not null default '' check (char_length(note) <= 200),
  subtotal_paise integer not null check (subtotal_paise >= 0),
  discount_paise integer not null default 0 check (discount_paise >= 0),
  delivery_paise integer not null default 0 check (delivery_paise >= 0),
  gst_rate_percent numeric(5, 2) not null,
  gst_included boolean not null,
  gst_paise integer not null check (gst_paise >= 0),
  total_paise integer not null check (total_paise >= 0),
  -- Why it was rejected or cancelled.
  reason text check (char_length(reason) <= 200),
  created_by uuid references public.staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint delivery_is_upi check (type <> 'delivery' or payment_method = 'upi'),
  constraint table_only_when_dining_in check ((type = 'dine_in') = (table_name is not null))
);
create index orders_status_idx on public.orders (status, created_at);
create index orders_created_idx on public.orders (created_at desc);

-- Names and prices are copied in, so an old order never changes with the menu.
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  dish_id uuid references public.menu_items (id) on delete set null,
  feast_id uuid references public.feasts (id) on delete set null,
  name text not null,
  options text[] not null default '{}',
  -- What a feast is made of, for the kitchen.
  contents text[] not null default '{}',
  unit_paise integer not null check (unit_paise >= 0),
  quantity integer not null check (quantity between 1 and 20),
  line_paise integer not null check (line_paise >= 0),
  sort_order integer not null default 0
);
create index order_items_order_idx on public.order_items (order_id);

create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  from_status public.order_status,
  to_status public.order_status not null,
  staff_id uuid references public.staff (id) on delete set null,
  staff_name text,
  reason text,
  created_at timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history (order_id, id);

create table public.deliveries (
  order_id uuid primary key references public.orders (id) on delete cascade,
  address text not null check (char_length(btrim(address)) between 5 and 300),
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  rider_name text check (char_length(rider_name) <= 60),
  rider_phone text check (rider_phone ~ '^\+91[6-9][0-9]{9}$'),
  assigned_at timestamptz,
  assigned_by uuid references public.staff (id) on delete set null
);

-- ---------------------------------------------------------------- live updates

-- Says only "something changed", so every staff screen, including the kitchen,
-- may listen without seeing prices or customers.
create table public.order_pings (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now()
);
alter publication supabase_realtime add table public.order_pings;

create or replace function public.ping_orders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.order_pings default values;
  -- Only the newest ones matter.
  delete from public.order_pings where created_at < now() - interval '1 day';
  return null;
end;
$$;

create trigger orders_ping after insert or update on public.orders
  for each statement execute function public.ping_orders();
create trigger deliveries_ping after update on public.deliveries
  for each statement execute function public.ping_orders();

-- ---------------------------------------------------------------- the rules

create or replace function public.order_can_move(
  p_from public.order_status, p_to public.order_status, p_type public.order_type)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_from in ('payment_pending', 'waiting') then p_to in ('accepted', 'rejected', 'cancelled')
    when p_from = 'accepted' then p_to in ('preparing', 'cancelled')
    when p_from = 'preparing' then p_to in ('ready', 'cancelled')
    when p_from = 'ready' then
      p_to = 'cancelled'
      or (p_type = 'delivery' and p_to = 'out_for_delivery')
      or (p_type <> 'delivery' and p_to = 'completed')
    when p_from = 'out_for_delivery' then p_to in ('completed', 'cancelled')
    else false
  end;
$$;

-- Applies to every update, whoever makes it.
create or replace function public.guard_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.subtotal_paise, new.discount_paise, new.delivery_paise, new.gst_paise, new.total_paise,
      new.type, new.idempotency_key, new.tracking_token)
     is distinct from
     (old.subtotal_paise, old.discount_paise, old.delivery_paise, old.gst_paise, old.total_paise,
      old.type, old.idempotency_key, old.tracking_token) then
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

create trigger orders_guard before update on public.orders
  for each row execute function public.guard_order();

-- Hours are Indian time and may run past midnight. Equal times mean all day.
create or replace function public.is_open(p_hours jsonb, p_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case
    when p_hours is null or jsonb_typeof(p_hours) <> 'object' then true
    else (
      select case when shut > opens then local >= opens and local < shut
                  else local >= opens or local < shut end
      from (select (p_at at time zone 'Asia/Kolkata')::time as local,
                   (p_hours ->> 'open')::time as opens,
                   (p_hours ->> 'close')::time as shut) as t)
  end;
$$;

create or replace function public.log_order_event(
  p_staff_id uuid, p_action text, p_order_id uuid, p_details jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.activity_logs (actor_id, actor_name, action, entity_type, entity_id, details)
  values (p_staff_id, coalesce((select full_name from public.staff where id = p_staff_id), 'System'),
          p_action, 'orders', p_order_id::text, p_details);
$$;

-- ---------------------------------------------------------------- placing

/*
 * Makes an order, its lines and its first status together. Only the server may
 * call it. p_staff_id is set for counter orders and null for website orders.
 * Nothing the browser says about price is read.
 */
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
  v_delivery integer := 0;
  v_delivery_settings jsonb;
  v_tax jsonb;
  v_rate numeric;
  v_included boolean;
  v_taxable integer;
  v_gst integer;
  v_total integer;
  v_pin text := p_order ->> 'pincode';
  v_paid boolean := false;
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
    select 1 from public.staff where id = p_staff_id and is_active and role in ('owner', 'cashier')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if v_web then
    if (select value from public.settings where key = 'ordering_paused') = 'true'::jsonb then
      raise exception 'ordering_paused';
    end if;
    if not public.is_open((select value from public.settings where key = 'opening_hours'), now()) then
      raise exception 'closed';
    end if;
    -- Online payment and delivery open with the payment phase.
    if v_type = 'delivery' or v_method <> 'shop' then
      raise exception 'delivery_unavailable';
    end if;
    if v_name is null or v_phone is null then
      raise exception 'contact_required';
    end if;
  end if;

  if v_type = 'delivery' then
    v_method := 'upi';
    v_delivery_settings := (select value from public.settings where key = 'delivery');
    if v_delivery_settings is null or not coalesce(v_delivery_settings -> 'pincodes', '[]') ? coalesce(v_pin, '') then
      raise exception 'outside_delivery_area';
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

  if not v_web then
    v_discount := coalesce((p_order ->> 'discount_paise')::integer, 0);
    if v_discount < 0 or v_discount > v_subtotal then
      raise exception 'bad_discount';
    end if;
    v_paid := coalesce((p_order ->> 'paid')::boolean, false) and v_method = 'shop';
  end if;

  v_tax := (select value from public.settings where key = 'gst');
  v_rate := coalesce((v_tax ->> 'rate_percent')::numeric, 0);
  v_included := coalesce((v_tax ->> 'prices_include_gst')::boolean, true);
  v_taxable := v_subtotal - v_discount + v_delivery;
  if v_included then
    v_gst := round(v_taxable * v_rate / (100 + v_rate));
    v_total := v_taxable;
  else
    v_gst := round(v_taxable * v_rate / 100);
    v_total := v_taxable + v_gst;
  end if;

  insert into public.orders (
    idempotency_key, source, type, status, payment_method, payment_status, paid_at, paid_by,
    table_id, table_name, customer_name, customer_phone, marketing_ok, note,
    subtotal_paise, discount_paise, delivery_paise, gst_rate_percent, gst_included, gst_paise,
    total_paise, created_by)
  values (
    v_key, case when v_web then 'web' else 'pos' end, v_type,
    case when v_method = 'upi' then 'payment_pending' else 'waiting' end::public.order_status,
    v_method, case when v_paid then 'paid' else 'unpaid' end::public.payment_status,
    case when v_paid then now() end, case when v_paid then p_staff_id end,
    v_table.id, v_table.name, v_name, v_phone,
    coalesce((p_order ->> 'marketing_ok')::boolean, false) and v_phone is not null,
    coalesce(btrim(p_order ->> 'note'), ''),
    v_subtotal, v_discount, v_delivery, v_rate, v_included, v_gst, v_total, p_staff_id)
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
    insert into public.deliveries (order_id, address, pincode)
    values (v_order.id, p_order ->> 'address', v_pin);
  end if;

  insert into public.order_status_history (order_id, to_status, staff_id, staff_name)
  values (v_order.id, v_order.status, p_staff_id,
          (select full_name from public.staff where id = p_staff_id));

  if v_discount > 0 then
    perform public.log_order_event(p_staff_id, 'discount_given', v_order.id,
      jsonb_build_object('order_no', v_order.order_no, 'discount_paise', v_discount,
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

revoke all on function public.place_order(jsonb, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.place_order(jsonb, jsonb, uuid) to service_role;

-- ---------------------------------------------------------------- moving

-- Staff call these as themselves; each checks the role again.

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
  if v_role is null or (v_role = 'kitchen' and p_to not in ('preparing', 'ready')) then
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
  if coalesce(public.current_staff_role() in ('owner', 'cashier'), false) is false then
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
  if coalesce(public.current_staff_role() in ('owner', 'cashier'), false) is false then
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

-- The kitchen sees what to cook, with no prices and no customer details.
create or replace function public.kitchen_orders()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(public.current_staff_role() in ('owner', 'kitchen'), false) is false then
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

revoke all on function public.change_order_status(uuid, public.order_status, text),
  public.mark_order_paid(uuid), public.assign_rider(uuid, text, text), public.kitchen_orders()
  from public, anon;
grant execute on function public.change_order_status(uuid, public.order_status, text),
  public.mark_order_paid(uuid), public.assign_rider(uuid, text, text), public.kitchen_orders()
  to authenticated, service_role;
revoke all on function public.log_order_event(uuid, text, uuid, jsonb), public.ping_orders()
  from public, anon, authenticated;

-- ---------------------------------------------------------------- access

alter table public.restaurant_tables enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.deliveries enable row level security;
alter table public.order_pings enable row level security;

revoke all on public.restaurant_tables, public.orders, public.order_items,
  public.order_status_history, public.deliveries, public.order_pings from anon, authenticated;

-- Visitors have no access at all: the server reads and writes for them.
grant select on public.orders, public.order_items, public.order_status_history,
  public.deliveries, public.order_pings to authenticated;
grant select, insert, update on public.restaurant_tables to authenticated;
grant all on public.restaurant_tables, public.orders, public.order_items,
  public.order_status_history, public.deliveries, public.order_pings to service_role;

create policy orders_counter_read on public.orders for select to authenticated
  using ((select public.current_staff_role()) in ('owner', 'cashier'));
create policy order_items_counter_read on public.order_items for select to authenticated
  using ((select public.current_staff_role()) in ('owner', 'cashier'));
create policy order_history_counter_read on public.order_status_history for select to authenticated
  using ((select public.current_staff_role()) in ('owner', 'cashier'));
create policy deliveries_counter_read on public.deliveries for select to authenticated
  using ((select public.current_staff_role()) in ('owner', 'cashier'));
create policy order_pings_staff_read on public.order_pings for select to authenticated
  using ((select public.current_staff_role()) is not null);

create policy tables_counter_read on public.restaurant_tables for select to authenticated
  using ((select public.current_staff_role()) in ('owner', 'cashier'));
create policy tables_owner_insert on public.restaurant_tables for insert to authenticated
  with check ((select public.current_staff_role()) = 'owner');
create policy tables_owner_update on public.restaurant_tables for update to authenticated
  using ((select public.current_staff_role()) = 'owner')
  with check ((select public.current_staff_role()) = 'owner');
