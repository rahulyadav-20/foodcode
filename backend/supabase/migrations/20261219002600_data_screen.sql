-- The owner's Database screen: see every table, ask questions in SQL, and edit or
-- delete rows. Questions are answered by a role that cannot write at all. Edits
-- and deletes keep the old row.

-- ---------------------------------------------------------------- reading role

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'data_reader') then
    create role data_reader nologin bypassrls;
  end if;
end $$;
grant data_reader to postgres;
grant usage on schema public to data_reader;

-- ---------------------------------------------------------------- old rows

create table public.data_changes (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  -- One press of Save or Delete, with everything it touched.
  change uuid not null,
  actor_name text not null,
  table_name text not null,
  action text not null check (action in ('update', 'delete')),
  old_row jsonb not null,
  new_row jsonb
);
create index data_changes_change_idx on public.data_changes (change);

alter table public.data_changes enable row level security;
revoke all on public.data_changes from anon, authenticated, service_role;
grant select on public.data_changes to authenticated, service_role;
create policy data_changes_owner on public.data_changes for select to authenticated
  using ((select public.current_staff_role()) = 'owner');

-- Only while the Database screen is making a change.
create or replace function public.keep_old_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_change text := current_setting('foodcode.data_change', true);
begin
  if coalesce(v_change, '') <> '' then
    insert into public.data_changes (change, actor_name, table_name, action, old_row, new_row)
    values (v_change::uuid, coalesce(public.staff_display_name(), 'System'), tg_table_name, lower(tg_op),
            to_jsonb(old), case when tg_op = 'UPDATE' then to_jsonb(new) end);
  end if;
  return null;
end;
$$;
revoke all on function public.keep_old_row() from public, anon, authenticated;

-- A table added later needs this trigger too.
do $$
declare
  t text;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public' and tablename not in ('data_changes', 'order_pings', 'rate_limits', 'app_errors')
  loop
    execute format('create trigger %I after update or delete on public.%I for each row execute function public.keep_old_row()',
                   t || '_keep_old', t);
  end loop;
end $$;

grant select on all tables in schema public to data_reader;
alter default privileges for role postgres in schema public grant select on tables to data_reader;
grant execute on function public.has_role(public.staff_role[]) to data_reader;

-- Bills, the record of what was done, staff logins and the site's own workings.
create or replace function public.data_view_only(p_table text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_table in ('activity_logs', 'data_changes', 'invoices', 'invoice_counters', 'staff', 'rate_limits',
                     'phone_codes', 'order_pings');
$$;

-- ---------------------------------------------------------------- reading

create or replace function public.owner_tables()
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_out json[] := '{}';
  t record;
  v_rows bigint;
begin
  if not coalesce(public.has_role('owner'), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  for t in
    select c.oid, c.relname from pg_catalog.pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    order by c.relname
  loop
    execute format('select count(*) from public.%I', t.relname) into v_rows;
    v_out := v_out || json_build_object(
      'name', t.relname,
      'rows', v_rows,
      'viewOnly', public.data_view_only(t.relname),
      'columns', (
        select json_agg(json_build_object(
                 'name', a.attname,
                 'type', pg_catalog.format_type(a.atttypid, a.atttypmod),
                 'nullable', not a.attnotnull,
                 'key', coalesce(a.attnum = any(i.indkey), false),
                 'fixed', a.attidentity <> '' or a.attgenerated <> '' or coalesce(a.attnum = any(i.indkey), false))
               order by a.attnum)
        from pg_catalog.pg_attribute a
        left join pg_catalog.pg_index i on i.indrelid = a.attrelid and i.indisprimary
        where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped));
  end loop;
  return array_to_json(v_out);
end;
$$;

-- One page of a table, newest first, or the one row that has the given key.
create or replace function public.owner_rows(
  p_table text, p_search text default '', p_key jsonb default null, p_offset integer default 0)
returns json
language plpgsql
security definer
set search_path = ''
set timezone = 'Asia/Kolkata'
as $$
declare
  v_rel oid;
  v_order text;
  v_where constant text :=
    'where ($1 = '''' or strpos(lower(t::text), lower($1)) > 0) and ($2 is null or to_jsonb(t) @> $2)';
  v_total bigint;
  v_rows json;
begin
  if not coalesce(public.has_role('owner'), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select c.oid into v_rel from pg_catalog.pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname = p_table;
  if v_rel is null then
    raise exception 'not_found';
  end if;

  -- Dates first, then the key, so pages do not overlap.
  select string_agg(format('t.%I desc nulls last', a.attname),
           ', ' order by array_position(array['created_at', 'at', 'received_at', 'issued_at', 'updated_at'], a.attname::text) nulls last, a.attnum)
    into v_order
  from pg_catalog.pg_attribute a
  left join pg_catalog.pg_index i on i.indrelid = a.attrelid and i.indisprimary
  where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped
    and (a.attname in ('created_at', 'at', 'received_at', 'issued_at', 'updated_at') or a.attnum = any(i.indkey));

  execute format('select count(*) from public.%I as t %s', p_table, v_where)
    into v_total using coalesce(p_search, ''), p_key;
  execute format(
    'select coalesce(json_agg(row_to_json(page)), ''[]''::json) from (select * from public.%I as t %s order by %s limit 50 offset $3) as page',
    p_table, v_where, coalesce(v_order, '1'))
    into v_rows using coalesce(p_search, ''), p_key, greatest(coalesce(p_offset, 0), 0);
  return json_build_object('total', v_total, 'rows', v_rows);
end;
$$;

-- A question in SQL. Whatever is typed, it runs as data_reader, which has no
-- right to write, in a transaction that cannot write.
create or replace function public.owner_query(p_sql text)
returns json
language plpgsql
security definer
set search_path = public
set timezone = 'Asia/Kolkata'
as $$
declare
  v_sql text := regexp_replace(coalesce(p_sql, ''), '[;[:space:]]+$', '');
  v_rows json;
begin
  if not coalesce(public.has_role('owner'), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if btrim(v_sql) = '' or length(v_sql) > 5000 then
    raise exception 'bad_request';
  end if;
  set local transaction_read_only = on;
  execute format(
    E'select coalesce(json_agg(row_to_json(answer)), ''[]''::json) from (select * from (\n%s\n) as asked limit 1001) as answer',
    v_sql)
    into v_rows;
  return v_rows;
end;
$$;

-- Handing the reading functions to the role that cannot write.
grant create on schema public to data_reader;
alter function public.owner_tables() owner to data_reader;
alter function public.owner_rows(text, text, jsonb, integer) owner to data_reader;
alter function public.owner_query(text) owner to data_reader;
revoke create on schema public from data_reader;

-- ---------------------------------------------------------------- changing

-- The table may be changed, and the key names exactly one row's primary key.
create or replace function public.check_data_target(p_table text, p_key jsonb)
returns oid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_rel oid;
  v_key text[];
begin
  if not coalesce(public.has_role('owner'), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select c.oid into v_rel from pg_catalog.pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname = p_table;
  if v_rel is null then
    raise exception 'not_found';
  end if;
  if public.data_view_only(p_table) then
    raise exception 'view_only';
  end if;
  select array_agg(a.attname::text order by a.attname::text) into v_key
  from pg_catalog.pg_index i
  join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
  where i.indrelid = v_rel and i.indisprimary;
  if v_key is null or jsonb_typeof(p_key) is distinct from 'object'
     or (select array_agg(k order by k) from jsonb_object_keys(p_key) as k) is distinct from v_key then
    raise exception 'bad_request';
  end if;
  return v_rel;
end;
$$;

create or replace function public.owner_update_row(p_table text, p_key jsonb, p_values jsonb)
returns void
language plpgsql
security definer
set search_path = ''
set timezone = 'Asia/Kolkata'
as $$
declare
  v_rel oid := public.check_data_target(p_table, p_key);
  v_columns text;
  v_count integer;
  v_changed integer;
begin
  -- Only real columns that are not the key and are not numbered by the database.
  select string_agg(format('%I', a.attname), ', '), count(*) into v_columns, v_count
  from pg_catalog.pg_attribute a
  where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped
    and a.attidentity = '' and a.attgenerated = '' and not p_key ? a.attname::text and p_values ? a.attname::text;
  if v_count = 0 or v_count <> (select count(*) from jsonb_object_keys(p_values)) then
    raise exception 'bad_request';
  end if;

  perform set_config('foodcode.data_change', gen_random_uuid()::text, true);
  execute format(
    'update public.%1$I as t set (%2$s) = (select %2$s from jsonb_populate_record(t, $1)) where to_jsonb(t) @> $2',
    p_table, v_columns)
    using p_values, p_key;
  get diagnostics v_changed = row_count;
  if v_changed <> 1 then
    raise exception 'not_found';
  end if;
  perform set_config('foodcode.data_change', '', true);
  perform public.write_activity('data_changed', p_table, p_key::text, jsonb_build_object('table', p_table));
  -- Open order screens read themselves again.
  insert into public.order_pings default values;
end;
$$;

-- Deletes one row, and returns what else that removes or changes. With p_preview
-- it only tells, and nothing is deleted.
create or replace function public.owner_delete_row(p_table text, p_key jsonb, p_preview boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
set timezone = 'Asia/Kolkata'
as $$
declare
  v_rel oid := public.check_data_target(p_table, p_key);
  v_change uuid := gen_random_uuid();
  v_also jsonb;
  v_count integer;
begin
  begin
    perform set_config('foodcode.data_change', v_change::text, true);
    execute format('delete from public.%I as t where to_jsonb(t) @> $1', p_table) using p_key;
    get diagnostics v_count = row_count;
    if v_count <> 1 then
      raise exception 'not_found';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('table', table_name, 'action', action, 'rows', n)
             order by action, table_name), '[]'::jsonb)
      into v_also
    from (select table_name, action, count(*) as n from public.data_changes
          where change = v_change and not (table_name = p_table and action = 'delete' and old_row @> p_key)
          group by table_name, action) as touched;
    if p_preview then
      -- Undoes everything since "begin", the delete included.
      raise exception using errcode = 'FC001', message = 'preview';
    end if;
    perform set_config('foodcode.data_change', '', true);
  exception when sqlstate 'FC001' then
    return v_also;
  end;
  perform public.write_activity('data_deleted', p_table, p_key::text, jsonb_build_object('table', p_table));
  insert into public.order_pings default values;
  return v_also;
end;
$$;

revoke all on function public.owner_tables() from public, anon;
revoke all on function public.owner_rows(text, text, jsonb, integer) from public, anon;
revoke all on function public.owner_query(text) from public, anon;
revoke all on function public.check_data_target(text, jsonb) from public, anon, authenticated;
revoke all on function public.owner_update_row(text, jsonb, jsonb) from public, anon;
revoke all on function public.owner_delete_row(text, jsonb, boolean) from public, anon;
grant execute on function public.owner_tables() to authenticated, service_role;
grant execute on function public.owner_rows(text, text, jsonb, integer) to authenticated, service_role;
grant execute on function public.owner_query(text) to authenticated, service_role;
grant execute on function public.owner_update_row(text, jsonb, jsonb) to authenticated, service_role;
grant execute on function public.owner_delete_row(text, jsonb, boolean) to authenticated, service_role;
