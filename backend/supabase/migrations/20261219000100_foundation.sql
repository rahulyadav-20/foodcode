-- Foundation: staff, settings, activity logs and rate limits.

-- Nothing is reachable by the public or by signed-in users until granted.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

create type public.staff_role as enum ('owner', 'cashier', 'kitchen');

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- staff

create table public.staff (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 80),
  role public.staff_role not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger staff_updated_at before update on public.staff
  for each row execute function public.set_updated_at();

-- The signed-in user's role, or null when not active staff.
create or replace function public.current_staff_role()
returns public.staff_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.staff where id = (select auth.uid()) and is_active;
$$;

revoke all on function public.current_staff_role() from public, anon;
grant execute on function public.current_staff_role() to authenticated, service_role;

create or replace function public.protect_last_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'owner' and old.is_active and (new.role <> 'owner' or not new.is_active) then
    -- Lock the owner rows so two owners cannot remove each other at once.
    perform 1 from public.staff where role = 'owner' and is_active for update;
    if not exists (
      select 1 from public.staff where role = 'owner' and is_active and id <> old.id
    ) then
      raise exception 'The restaurant must keep at least one active owner'
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

create trigger staff_keep_one_owner before update on public.staff
  for each row execute function public.protect_last_owner();

-- ---------------------------------------------------------------- activity logs

create table public.activity_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.staff (id) on delete set null,
  actor_name text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index activity_logs_created_at_idx on public.activity_logs (created_at desc);

-- Only triggers write logs, so no staff member can forge or skip an entry.
create or replace function public.write_activity(
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_details jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_name text;
begin
  select id, full_name into v_actor, v_name from public.staff where id = (select auth.uid());
  insert into public.activity_logs (actor_id, actor_name, action, entity_type, entity_id, details)
  values (v_actor, coalesce(v_name, 'System'), p_action, p_entity_type, p_entity_id, p_details);
end;
$$;

revoke all on function public.write_activity(text, text, text, jsonb) from public, anon, authenticated;

create or replace function public.log_staff_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_activity('staff_created', 'staff', new.id::text,
      jsonb_build_object('name', new.full_name, 'role', new.role));
  elsif (new.role, new.is_active, new.full_name) is distinct from (old.role, old.is_active, old.full_name) then
    perform public.write_activity('staff_updated', 'staff', new.id::text,
      jsonb_build_object('name', new.full_name,
        'from_role', old.role, 'to_role', new.role,
        'from_active', old.is_active, 'to_active', new.is_active));
  end if;
  return new;
end;
$$;

create trigger staff_log after insert or update on public.staff
  for each row execute function public.log_staff_change();

-- ---------------------------------------------------------------- settings

-- A null value means "not set yet". Screens must show it as a placeholder.
create table public.settings (
  key text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  value jsonb,
  is_public boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.staff (id) on delete set null
);

create or replace function public.stamp_setting()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at = now();
  select id into new.updated_by from public.staff where id = (select auth.uid());
  return new;
end;
$$;

create trigger settings_stamp before update on public.settings
  for each row execute function public.stamp_setting();

create or replace function public.log_setting_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.value, new.is_public) is distinct from (old.value, old.is_public) then
    perform public.write_activity('setting_changed', 'settings', new.key,
      jsonb_build_object('from', old.value, 'to', new.value));
  end if;
  return new;
end;
$$;

create trigger settings_log after update on public.settings
  for each row execute function public.log_setting_change();

-- ---------------------------------------------------------------- rate limits

create table public.rate_limits (
  key text primary key,
  window_started_at timestamptz not null default now(),
  hits integer not null default 1
);

-- Counts one attempt. Returns false once the limit for the window is passed.
create or replace function public.consume_rate_limit(p_key text, p_max integer, p_window_seconds integer)
returns boolean
language sql
security definer
set search_path = ''
as $$
  insert into public.rate_limits as r (key, window_started_at, hits)
  values (p_key, now(), 1)
  on conflict (key) do update set
    hits = case
      when r.window_started_at < now() - make_interval(secs => p_window_seconds) then 1
      else r.hits + 1
    end,
    window_started_at = case
      when r.window_started_at < now() - make_interval(secs => p_window_seconds) then now()
      else r.window_started_at
    end
  returning hits <= p_max;
$$;

revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;

-- ---------------------------------------------------------------- access

alter table public.staff enable row level security;
alter table public.activity_logs enable row level security;
alter table public.settings enable row level security;
alter table public.rate_limits enable row level security;

revoke all on public.staff, public.activity_logs, public.settings, public.rate_limits
  from anon, authenticated;

grant select, insert, update on public.staff to authenticated;
grant select on public.activity_logs to authenticated;
grant select on public.settings to anon;
grant select, insert, update on public.settings to authenticated;
grant all on public.staff, public.activity_logs, public.settings, public.rate_limits to service_role;

create policy staff_read_self on public.staff for select to authenticated
  using (id = (select auth.uid()));
create policy staff_owner_read on public.staff for select to authenticated
  using ((select public.current_staff_role()) = 'owner');
create policy staff_owner_insert on public.staff for insert to authenticated
  with check ((select public.current_staff_role()) = 'owner');
create policy staff_owner_update on public.staff for update to authenticated
  using ((select public.current_staff_role()) = 'owner')
  with check ((select public.current_staff_role()) = 'owner');

create policy activity_owner_read on public.activity_logs for select to authenticated
  using ((select public.current_staff_role()) = 'owner');

create policy settings_public_read on public.settings for select to anon, authenticated
  using (is_public);
create policy settings_staff_read on public.settings for select to authenticated
  using ((select public.current_staff_role()) in ('owner', 'cashier'));
create policy settings_owner_insert on public.settings for insert to authenticated
  with check ((select public.current_staff_role()) = 'owner');
create policy settings_owner_update on public.settings for update to authenticated
  using ((select public.current_staff_role()) = 'owner')
  with check ((select public.current_staff_role()) = 'owner');
