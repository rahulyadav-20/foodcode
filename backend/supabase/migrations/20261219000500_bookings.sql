-- Table booking: bookings, walk-in table sessions and the floor plan.

create extension if not exists btree_gist with schema extensions;

-- Where each table is drawn on the floor plan.
alter table public.restaurant_tables
  add column floor_x smallint not null default 1 check (floor_x between 1 and 4),
  add column floor_y smallint not null default 1 check (floor_y between 1 and 6);

create type public.reservation_status as enum (
  'pending', 'confirmed', 'arrived', 'completed', 'cancelled', 'no_show');

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  booking_no bigint generated always as identity (start with 501) unique,
  -- The private link the guest keeps.
  token uuid not null unique default gen_random_uuid(),
  idempotency_key uuid not null unique,
  source text not null check (source in ('web', 'staff')),
  status public.reservation_status not null,
  table_id uuid not null references public.restaurant_tables (id) on delete restrict,
  table_name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  guests smallint not null check (guests between 1 and 20),
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 60),
  customer_phone text not null check (customer_phone ~ '^\+91[6-9][0-9]{9}$'),
  marketing_ok boolean not null default false,
  occasion text not null default '' check (char_length(occasion) <= 40),
  requests text not null default '' check (char_length(requests) <= 300),
  reason text check (char_length(reason) <= 200),
  created_by uuid references public.staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The database itself refuses two bookings for one table at one time.
  constraint one_booking_per_table_at_a_time exclude using gist (
    table_id with =, tstzrange(starts_at, ends_at) with &&)
    where (status in ('pending', 'confirmed', 'arrived'))
);
create index reservations_starts_idx on public.reservations (starts_at);
create trigger reservations_updated_at before update on public.reservations
  for each row execute function public.set_updated_at();

-- People sitting at a table now, whether they booked or walked in.
create table public.table_sessions (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.restaurant_tables (id) on delete restrict,
  reservation_id uuid unique references public.reservations (id) on delete set null,
  guests smallint check (guests between 1 and 20),
  opened_at timestamptz not null default now(),
  opened_by uuid references public.staff (id) on delete set null,
  -- Set when they ask for the bill.
  billing_at timestamptz,
  closed_at timestamptz,
  closed_by uuid references public.staff (id) on delete set null
);
create unique index table_sessions_one_open on public.table_sessions (table_id) where closed_at is null;

create trigger reservations_ping after insert or update on public.reservations
  for each statement execute function public.ping_orders();
create trigger table_sessions_ping after insert or update on public.table_sessions
  for each statement execute function public.ping_orders();

-- ---------------------------------------------------------------- the rules

create or replace function public.booking_length()
returns interval
language sql
stable
set search_path = ''
as $$
  select make_interval(mins => coalesce(
    (select (value #>> '{}')::integer from public.settings where key = 'booking_minutes'), 120));
$$;

/*
 * Whether a table can be had from p_starts. People already sitting there keep it
 * for the usual time, and for half an hour ahead for as long as they stay. A
 * table nobody remembered to free is forgotten after 12 hours.
 */
create or replace function public.table_state(p_table_id uuid, p_starts timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when exists (
      select 1 from public.reservations r
      where r.table_id = p_table_id and r.status in ('pending', 'confirmed', 'arrived')
        and tstzrange(r.starts_at, r.ends_at) && tstzrange(p_starts, p_starts + public.booking_length()))
      then 'booked'
    when exists (
      select 1 from public.table_sessions s
      where s.table_id = p_table_id and s.closed_at is null
        and s.opened_at > now() - interval '12 hours'
        and p_starts < greatest(s.opened_at + public.booking_length(), now() + interval '30 minutes'))
      then 'occupied'
    else 'free'
  end;
$$;

-- What the floor plan shows. No names or numbers are in it.
create or replace function public.table_availability(p_starts timestamptz, p_guests integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'name', t.name, 'seats', t.seats, 'x', t.floor_x, 'y', t.floor_y,
    'state', case when t.seats < p_guests then 'small' else public.table_state(t.id, p_starts) end
  ) order by t.floor_y, t.floor_x, t.name), '[]'::jsonb)
  from public.restaurant_tables t where t.is_active;
$$;

/*
 * Makes a booking. Only the server may call it. p_staff_id is set for bookings
 * taken by staff, which need no further confirming.
 */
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
    select 1 from public.staff where id = p_staff_id and is_active and role in ('owner', 'cashier')) then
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
  if coalesce(public.current_staff_role() in ('owner', 'cashier'), false) is false then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.change_reservation(
  p_id uuid, p_to public.reservation_status, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.reservations;
begin
  perform public.require_counter_staff();
  select * into v_row from public.reservations where id = p_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if not (case v_row.status
            when 'pending' then p_to in ('confirmed', 'arrived', 'cancelled', 'no_show')
            when 'confirmed' then p_to in ('arrived', 'cancelled', 'no_show')
            when 'arrived' then p_to = 'completed'
            else false
          end) then
    raise exception 'invalid_status_change';
  end if;
  -- Nobody has missed a booking, or arrived for one, long before its time.
  if (p_to = 'no_show' and v_row.starts_at > now())
     or (p_to = 'arrived' and v_row.starts_at > now() + interval '2 hours') then
    raise exception 'too_early';
  end if;

  if p_to = 'arrived' then
    -- Their own dine-in order may have seated them already.
    update public.table_sessions set reservation_id = p_id, guests = v_row.guests
      where table_id = v_row.table_id and closed_at is null and reservation_id is null;
    if not found then
      begin
        insert into public.table_sessions (table_id, reservation_id, guests, opened_by)
        values (v_row.table_id, p_id, v_row.guests, (select auth.uid()));
      exception when unique_violation then
        raise exception 'table_occupied';
      end;
    end if;
  elsif p_to = 'completed' then
    update public.table_sessions set closed_at = now(), closed_by = (select auth.uid())
      where reservation_id = p_id and closed_at is null;
  end if;

  update public.reservations
    set status = p_to,
        reason = case when p_to = 'cancelled' then nullif(btrim(p_reason), '') else reason end
    where id = p_id;

  if p_to in ('cancelled', 'no_show') then
    perform public.write_activity('booking_' || p_to::text, 'reservations', p_id::text,
      jsonb_build_object('booking_no', v_row.booking_no, 'reason', nullif(btrim(p_reason), '')));
  end if;
end;
$$;

-- Seats people who walk in.
create or replace function public.open_table(p_table_id uuid, p_guests integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_counter_staff();
  perform 1 from public.restaurant_tables where id = p_table_id and is_active for update;
  if not found then
    raise exception 'bad_table';
  end if;
  if exists (
    select 1 from public.reservations
    where table_id = p_table_id and status in ('pending', 'confirmed')
      and starts_at <= now() + interval '15 minutes' and ends_at > now()) then
    raise exception 'table_booked';
  end if;
  begin
    insert into public.table_sessions (table_id, guests, opened_by)
    values (p_table_id, p_guests, (select auth.uid()));
  exception when unique_violation then
    raise exception 'table_occupied';
  end;
end;
$$;

create or replace function public.close_table(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking uuid;
begin
  perform public.require_counter_staff();
  update public.table_sessions set closed_at = now(), closed_by = (select auth.uid())
    where id = p_session_id and closed_at is null
    returning reservation_id into v_booking;
  if not found then
    raise exception 'not_found';
  end if;
  update public.reservations set status = 'completed' where id = v_booking and status = 'arrived';
end;
$$;

create or replace function public.mark_billing(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_counter_staff();
  update public.table_sessions
    set billing_at = case when billing_at is null then now() end
    where id = p_session_id and closed_at is null;
  if not found then
    raise exception 'not_found';
  end if;
end;
$$;

-- An accepted dine-in order means someone is at the table.
create or replace function public.seat_dine_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.type = 'dine_in' and new.table_id is not null
     and new.status = 'accepted' and old.status <> 'accepted' then
    insert into public.table_sessions (table_id) values (new.table_id)
      on conflict (table_id) where closed_at is null do nothing;
  end if;
  return new;
end;
$$;

create trigger orders_seat_dine_in after update on public.orders
  for each row execute function public.seat_dine_in();

revoke all on function public.booking_length(), public.table_state(uuid, timestamptz),
  public.table_availability(timestamptz, integer), public.place_reservation(jsonb, uuid),
  public.require_counter_staff(), public.seat_dine_in()
  from public, anon, authenticated;
grant execute on function public.booking_length(), public.table_state(uuid, timestamptz),
  public.table_availability(timestamptz, integer), public.place_reservation(jsonb, uuid)
  to service_role;
revoke all on function public.change_reservation(uuid, public.reservation_status, text),
  public.open_table(uuid, integer), public.close_table(uuid), public.mark_billing(uuid)
  from public, anon;
grant execute on function public.change_reservation(uuid, public.reservation_status, text),
  public.open_table(uuid, integer), public.close_table(uuid), public.mark_billing(uuid)
  to authenticated, service_role;

-- ---------------------------------------------------------------- access

alter table public.reservations enable row level security;
alter table public.table_sessions enable row level security;
revoke all on public.reservations, public.table_sessions from anon, authenticated;
-- Visitors have no access at all: the server reads and writes for them.
grant select on public.reservations, public.table_sessions to authenticated;
grant all on public.reservations, public.table_sessions to service_role;

create policy reservations_counter_read on public.reservations for select to authenticated
  using ((select public.current_staff_role()) in ('owner', 'cashier'));
create policy table_sessions_counter_read on public.table_sessions for select to authenticated
  using ((select public.current_staff_role()) in ('owner', 'cashier'));
