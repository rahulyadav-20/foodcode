-- Growth: customers, coupons, loyalty points, feedback, campaigns and attendance.

-- ---------------------------------------------------------------- customers

-- One row for each mobile number that has ordered or booked. Numbers are not
-- verified, so nothing here is ever shown to someone who types one in.
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^\+91[6-9][0-9]{9}$'),
  name text check (char_length(name) <= 60),
  marketing_ok boolean not null default false,
  stopped_at timestamptz,
  -- Goes into the "stop offers" link.
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger customers_updated_at before update on public.customers
  for each row execute function public.set_updated_at();

create or replace function public.remember_customer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.customer_phone is not null then
    insert into public.customers as c (phone, name, marketing_ok)
    values (new.customer_phone, new.customer_name, new.marketing_ok)
    on conflict (phone) do update set
      name = coalesce(excluded.name, c.name),
      -- Ticking the box again is new permission.
      marketing_ok = c.marketing_ok or excluded.marketing_ok,
      stopped_at = case when excluded.marketing_ok then null else c.stopped_at end;
  end if;
  return new;
end;
$$;

create trigger orders_remember_customer after insert on public.orders
  for each row execute function public.remember_customer();
create trigger reservations_remember_customer after insert on public.reservations
  for each row execute function public.remember_customer();

insert into public.customers (phone, name, marketing_ok)
select customer_phone, (array_agg(customer_name order by created_at desc))[1], bool_or(marketing_ok)
from (
  select customer_phone, customer_name, marketing_ok, created_at from public.orders
  union all
  select customer_phone, customer_name, marketing_ok, created_at from public.reservations
) seen
where customer_phone is not null
group by customer_phone;

-- ---------------------------------------------------------------- coupons

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{3,20}$'),
  kind text not null check (kind in ('percent', 'amount')),
  -- A percentage, or paise.
  value integer not null check (value > 0),
  min_order_paise integer not null default 0 check (min_order_paise >= 0),
  max_off_paise integer check (max_off_paise > 0),
  starts_on date,
  ends_on date,
  max_uses integer check (max_uses > 0),
  once_per_phone boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint percent_range check (kind <> 'percent' or value <= 100),
  constraint dates_in_order check (starts_on is null or ends_on is null or ends_on >= starts_on)
);
create trigger coupons_updated_at before update on public.coupons
  for each row execute function public.set_updated_at();

create or replace function public.log_coupon_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.write_activity(
    case when tg_op = 'INSERT' then 'coupon_added' else 'coupon_changed' end,
    'coupons', new.id::text,
    jsonb_build_object('code', new.code, 'kind', new.kind, 'value', new.value, 'active', new.is_active));
  return new;
end;
$$;
create trigger coupons_log after insert or update on public.coupons
  for each row execute function public.log_coupon_change();

alter table public.orders
  add column coupon_code text,
  add column coupon_paise integer not null default 0 check (coupon_paise >= 0),
  add column points_used integer not null default 0 check (points_used >= 0),
  add column points_paise integer not null default 0 check (points_paise >= 0);
create index orders_coupon_idx on public.orders (coupon_code) where coupon_code is not null;

-- What a code takes off. p_check_phone is off for a preview, so a preview
-- never says whether a number has ordered before.
create or replace function public.coupon_discount(
  p_code text, p_subtotal integer, p_phone text, p_check_phone boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.coupons;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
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

-- ---------------------------------------------------------------- loyalty points

-- Off until the owner turns it on.
insert into public.settings (key, value, is_public)
values ('loyalty', '{"enabled": false, "points_per_100": 5, "paise_per_point": 100, "min_points": 50}', false)
on conflict (key) do nothing;

create table public.loyalty_transactions (
  id bigint generated always as identity primary key,
  customer_id uuid not null references public.customers (id) on delete cascade,
  order_id uuid references public.orders (id) on delete set null,
  points integer not null check (points <> 0),
  kind text not null check (kind in ('earn', 'redeem', 'return')),
  created_at timestamptz not null default now()
);
create index loyalty_customer_idx on public.loyalty_transactions (customer_id);
-- An order earns, spends and gives back points once at most.
create unique index loyalty_once_per_order on public.loyalty_transactions (order_id, kind)
  where order_id is not null;

create or replace function public.order_points()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loyalty jsonb := (select value from public.settings where key = 'loyalty');
  v_customer uuid;
  v_points integer;
begin
  if new.status is not distinct from old.status then
    return null;
  end if;
  select id into v_customer from public.customers where phone = new.customer_phone;
  if v_customer is null then
    return null;
  end if;
  if new.status = 'completed' and coalesce((v_loyalty ->> 'enabled')::boolean, false) then
    v_points := floor(new.total_paise * coalesce((v_loyalty ->> 'points_per_100')::numeric, 0) / 10000);
    if v_points > 0 then
      insert into public.loyalty_transactions (customer_id, order_id, points, kind)
      values (v_customer, new.id, v_points, 'earn') on conflict do nothing;
    end if;
  elsif new.status in ('rejected', 'cancelled') and new.points_used > 0 then
    insert into public.loyalty_transactions (customer_id, order_id, points, kind)
    values (v_customer, new.id, new.points_used, 'return') on conflict do nothing;
  end if;
  return null;
end;
$$;
create trigger orders_points after update on public.orders
  for each row execute function public.order_points();

-- Proof that the customer holds the phone, needed for each use of points.
create table public.phone_codes (
  phone text primary key check (phone ~ '^\+91[6-9][0-9]{9}$'),
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  verified_at timestamptz
);

create or replace function public.make_phone_code(p_phone text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := lpad(((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint)
                       % 1000000)::text, 6, '0');
begin
  if not public.has_role('owner', 'manager', 'cashier') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.phone_codes (phone, code_hash, expires_at)
  values (p_phone, encode(sha256(convert_to(p_phone || v_code, 'UTF8')), 'hex'), now() + interval '10 minutes')
  on conflict (phone) do update
    set code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, verified_at = null;
  return v_code;
end;
$$;

create or replace function public.check_phone_code(p_phone text, p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.phone_codes;
begin
  if not public.has_role('owner', 'manager', 'cashier') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v from public.phone_codes where phone = p_phone for update;
  if not found or v.expires_at < now() or v.attempts >= 5 then
    return false;
  end if;
  if v.code_hash = encode(sha256(convert_to(p_phone || btrim(p_code), 'UTF8')), 'hex') then
    update public.phone_codes set verified_at = now() where phone = p_phone;
    return true;
  end if;
  update public.phone_codes set attempts = attempts + 1 where phone = p_phone;
  return false;
end;
$$;

-- ---------------------------------------------------------------- feedback

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 500),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- campaigns

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  message text not null check (char_length(btrim(message)) between 1 and 600),
  created_by uuid default auth.uid() references public.staff (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.campaign_sends (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  sent_by uuid references public.staff (id) on delete set null,
  sent_at timestamptz not null default now(),
  primary key (campaign_id, customer_id)
);

-- Checks permission at the moment of sending, and records it.
create or replace function public.send_campaign_to(p_campaign_id uuid, p_customer_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer public.customers;
  v_message text;
begin
  if not public.has_role('owner', 'manager') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select message into v_message from public.campaigns where id = p_campaign_id;
  select * into v_customer from public.customers where id = p_customer_id for update;
  if v_message is null or v_customer.id is null then
    raise exception 'not_found';
  end if;
  if not v_customer.marketing_ok or v_customer.stopped_at is not null then
    raise exception 'no_permission';
  end if;
  insert into public.campaign_sends (campaign_id, customer_id, sent_by)
  values (p_campaign_id, p_customer_id, (select auth.uid()))
  on conflict (campaign_id, customer_id) do update set sent_at = now(), sent_by = excluded.sent_by;
  return jsonb_build_object('phone', v_customer.phone, 'message', v_message,
                            'token', v_customer.unsubscribe_token);
end;
$$;

-- ---------------------------------------------------------------- attendance

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id) on delete cascade,
  staff_name text not null,
  clock_in timestamptz not null default now(),
  clock_out timestamptz check (clock_out >= clock_in),
  edited_by uuid references public.staff (id) on delete set null
);
create unique index attendance_one_open on public.attendance (staff_id) where clock_out is null;
create index attendance_in_idx on public.attendance (clock_in desc);

create or replace function public.check_in()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.current_staff_role() is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.attendance (staff_id, staff_name)
  select id, full_name from public.staff where id = (select auth.uid())
  on conflict (staff_id) where clock_out is null do nothing;
  if not found then
    raise exception 'already_in';
  end if;
end;
$$;

create or replace function public.check_out()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.current_staff_role() is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.attendance set clock_out = now() where staff_id = (select auth.uid()) and clock_out is null;
  if not found then
    raise exception 'not_in';
  end if;
end;
$$;

create or replace function public.fix_attendance(p_id uuid, p_in timestamptz, p_out timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.attendance;
begin
  if not public.has_role('owner', 'manager') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_in is null or p_out is null or p_out < p_in or p_out - p_in > interval '24 hours' or p_out > now() then
    raise exception 'bad_times';
  end if;
  select * into v from public.attendance where id = p_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  update public.attendance set clock_in = p_in, clock_out = p_out, edited_by = (select auth.uid()) where id = p_id;
  perform public.write_activity('attendance_fixed', 'attendance', p_id::text,
    jsonb_build_object('name', v.staff_name, 'from_in', v.clock_in, 'from_out', v.clock_out,
                       'to_in', p_in, 'to_out', p_out));
end;
$$;

-- ---------------------------------------------------------------- access

alter table public.customers enable row level security;
alter table public.coupons enable row level security;
alter table public.loyalty_transactions enable row level security;
alter table public.phone_codes enable row level security;
alter table public.feedback enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_sends enable row level security;
alter table public.attendance enable row level security;

revoke all on public.customers, public.coupons, public.loyalty_transactions, public.phone_codes,
  public.feedback, public.campaigns, public.campaign_sends, public.attendance from anon, authenticated;

grant select on public.customers, public.loyalty_transactions, public.feedback, public.campaign_sends,
  public.attendance to authenticated;
grant update (marketing_ok, stopped_at) on public.customers to authenticated;
grant select, insert, update on public.coupons to authenticated;
grant select, insert on public.campaigns to authenticated;
grant all on public.customers, public.coupons, public.loyalty_transactions, public.phone_codes,
  public.feedback, public.campaigns, public.campaign_sends, public.attendance to service_role;

create policy customers_read on public.customers for select to authenticated
  using ((select public.has_role('owner', 'manager', 'cashier')));
create policy customers_stop on public.customers for update to authenticated
  using ((select public.has_role('owner', 'manager')))
  with check ((select public.has_role('owner', 'manager')));
create policy coupons_read on public.coupons for select to authenticated
  using ((select public.has_role('owner', 'manager', 'cashier')));
create policy coupons_insert on public.coupons for insert to authenticated
  with check ((select public.has_role('owner', 'manager')));
create policy coupons_update on public.coupons for update to authenticated
  using ((select public.has_role('owner', 'manager')))
  with check ((select public.has_role('owner', 'manager')));
create policy loyalty_read on public.loyalty_transactions for select to authenticated
  using ((select public.has_role('owner', 'manager', 'cashier')));
create policy feedback_read on public.feedback for select to authenticated
  using ((select public.has_role('owner', 'manager')));
create policy campaigns_read on public.campaigns for select to authenticated
  using ((select public.has_role('owner', 'manager')));
create policy campaigns_insert on public.campaigns for insert to authenticated
  with check ((select public.has_role('owner', 'manager')));
create policy campaign_sends_read on public.campaign_sends for select to authenticated
  using ((select public.has_role('owner', 'manager')));
create policy attendance_read on public.attendance for select to authenticated
  using (staff_id = (select auth.uid()) or (select public.has_role('owner', 'manager')));

revoke all on function public.remember_customer(), public.log_coupon_change(), public.order_points(),
  public.coupon_discount(text, integer, text, boolean) from public, anon, authenticated;
grant execute on function public.coupon_discount(text, integer, text, boolean) to service_role;
revoke all on function public.make_phone_code(text), public.check_phone_code(text, text),
  public.send_campaign_to(uuid, uuid), public.check_in(), public.check_out(),
  public.fix_attendance(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.make_phone_code(text), public.check_phone_code(text, text),
  public.send_campaign_to(uuid, uuid), public.check_in(), public.check_out(),
  public.fix_attendance(uuid, timestamptz, timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------- placing, with coupons and points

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
  v_coupon text := nullif(upper(btrim(p_order ->> 'coupon')), '');
  v_coupon_paise integer := 0;
  v_points integer := coalesce((p_order ->> 'points')::integer, 0);
  v_points_paise integer := 0;
  v_loyalty jsonb;
  v_customer uuid;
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

  if v_coupon is not null then
    v_coupon_paise := public.coupon_discount(v_coupon, v_subtotal - v_discount, v_phone, true);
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
    if v_points_paise > v_subtotal - v_discount - v_coupon_paise then
      raise exception 'too_many_points';
    end if;
  end if;

  v_tax := (select value from public.settings where key = 'gst');
  v_rate := coalesce((v_tax ->> 'rate_percent')::numeric, 0);
  v_included := coalesce((v_tax ->> 'prices_include_gst')::boolean, true);
  v_taxable := v_subtotal - v_discount - v_coupon_paise - v_points_paise + v_delivery;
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
    total_paise, created_by, coupon_code, coupon_paise, points_used, points_paise)
  values (
    v_key, case when v_web then 'web' else 'pos' end, v_type,
    case when v_method = 'upi' then 'payment_pending' else 'waiting' end::public.order_status,
    v_method, case when v_paid then 'paid' else 'unpaid' end::public.payment_status,
    case when v_paid then now() end, case when v_paid then p_staff_id end,
    v_table.id, v_table.name, v_name, v_phone,
    coalesce((p_order ->> 'marketing_ok')::boolean, false) and v_phone is not null,
    coalesce(btrim(p_order ->> 'note'), ''),
    v_subtotal, v_discount + v_coupon_paise + v_points_paise, v_delivery, v_rate, v_included, v_gst, v_total,
    p_staff_id, case when v_coupon_paise > 0 then v_coupon end, v_coupon_paise, v_points, v_points_paise)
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

  if v_points > 0 then
    insert into public.loyalty_transactions (customer_id, order_id, points, kind)
    values (v_customer, v_order.id, -v_points, 'redeem');
  end if;

  if v_order.discount_paise > 0 then
    perform public.log_order_event(p_staff_id, 'discount_given', v_order.id,
      jsonb_build_object('order_no', v_order.order_no, 'discount_paise', v_order.discount_paise,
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
