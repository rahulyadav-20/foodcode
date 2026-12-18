-- Menu: categories, dishes, options, feasts and dish photos.
-- All money is stored as whole paise.

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index categories_name_unique on public.categories (lower(name));

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 400),
  price_paise integer not null check (price_paise between 1 and 10000000),
  diet text not null check (diet in ('veg', 'non_veg')),
  tag text check (tag is null or char_length(tag) between 1 and 30),
  -- Plate drawing used until the dish has a photo: {"kind": "bowl", "a": "#...", "b": "#..."}
  art jsonb,
  photo_path text,
  is_sold_out boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index menu_items_category_idx on public.menu_items (category_id, sort_order);

-- A size replaces the dish price. An add-on is charged on top of it.
create table public.item_options (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.menu_items (id) on delete cascade,
  kind text not null check (kind in ('size', 'addon')),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  price_paise integer not null check (price_paise between 0 and 10000000),
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint size_has_price check (kind <> 'size' or price_paise > 0)
);
create unique index item_options_name_unique on public.item_options (item_id, kind, lower(name));

create table public.feasts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  serves text not null default '' check (char_length(serves) <= 40),
  -- The lines shown to customers. May mention sides that are not dishes.
  includes text[] not null default '{}',
  price_paise integer not null check (price_paise between 1 and 10000000),
  tag text check (tag is null or char_length(tag) between 1 and 30),
  photo_path text,
  is_sold_out boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.feast_items (
  feast_id uuid not null references public.feasts (id) on delete cascade,
  item_id uuid not null references public.menu_items (id) on delete restrict,
  quantity integer not null default 1 check (quantity between 1 and 20),
  sort_order integer not null default 0,
  primary key (feast_id, item_id)
);
create index feast_items_item_idx on public.feast_items (item_id);

create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();
create trigger menu_items_updated_at before update on public.menu_items
  for each row execute function public.set_updated_at();
create trigger item_options_updated_at before update on public.item_options
  for each row execute function public.set_updated_at();
create trigger feasts_updated_at before update on public.feasts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- price log

-- Runs inside the database, so a price cannot change without a log entry.
create or replace function public.log_price_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.price_paise is distinct from old.price_paise then
    perform public.write_activity('price_changed', tg_table_name, new.id::text,
      jsonb_build_object('name', new.name, 'from_paise', old.price_paise, 'to_paise', new.price_paise));
  end if;
  return new;
end;
$$;

create trigger menu_items_price_log after update on public.menu_items
  for each row execute function public.log_price_change();
create trigger item_options_price_log after update on public.item_options
  for each row execute function public.log_price_change();
create trigger feasts_price_log after update on public.feasts
  for each row execute function public.log_price_change();

-- ---------------------------------------------------------------- save a feast

-- Saves a feast and its dishes in one transaction. Row level security applies.
create or replace function public.save_feast(p_feast jsonb, p_items jsonb, p_id uuid default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_includes text[] := coalesce(
    (select array_agg(line order by n)
       from jsonb_array_elements_text(p_feast -> 'includes') with ordinality as t (line, n)),
    '{}');
begin
  if p_id is null then
    insert into public.feasts
      (slug, name, serves, includes, price_paise, tag, is_sold_out, is_active, sort_order)
    values (
      p_feast ->> 'slug', p_feast ->> 'name', p_feast ->> 'serves', v_includes,
      (p_feast ->> 'price_paise')::integer, p_feast ->> 'tag',
      (p_feast ->> 'is_sold_out')::boolean, (p_feast ->> 'is_active')::boolean,
      (p_feast ->> 'sort_order')::integer)
    returning id into v_id;
  else
    update public.feasts set
      name = p_feast ->> 'name',
      serves = p_feast ->> 'serves',
      includes = v_includes,
      price_paise = (p_feast ->> 'price_paise')::integer,
      tag = p_feast ->> 'tag',
      is_sold_out = (p_feast ->> 'is_sold_out')::boolean,
      is_active = (p_feast ->> 'is_active')::boolean,
      sort_order = (p_feast ->> 'sort_order')::integer
    where id = p_id
    returning id into v_id;

    if v_id is null then
      raise exception 'Feast not found' using errcode = 'no_data_found';
    end if;

    delete from public.feast_items where feast_id = v_id;
  end if;

  insert into public.feast_items (feast_id, item_id, quantity, sort_order)
  select v_id, (entry ->> 'item_id')::uuid, (entry ->> 'quantity')::integer, n - 1
  from jsonb_array_elements(p_items) with ordinality as t (entry, n);

  return v_id;
end;
$$;

revoke all on function public.save_feast(jsonb, jsonb, uuid) from public, anon;
grant execute on function public.save_feast(jsonb, jsonb, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- access

alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.item_options enable row level security;
alter table public.feasts enable row level security;
alter table public.feast_items enable row level security;

revoke all on public.categories, public.menu_items, public.item_options,
  public.feasts, public.feast_items from anon, authenticated;
grant select on public.categories, public.menu_items, public.item_options,
  public.feasts, public.feast_items to anon;
grant select, insert, update, delete on public.categories, public.menu_items,
  public.item_options, public.feasts, public.feast_items to authenticated;
grant all on public.categories, public.menu_items, public.item_options,
  public.feasts, public.feast_items to service_role;

-- Public: the active menu only.
create policy categories_public_read on public.categories for select to anon, authenticated
  using (is_active);
create policy menu_items_public_read on public.menu_items for select to anon, authenticated
  using (is_active and exists (
    select 1 from public.categories c where c.id = category_id and c.is_active));
create policy item_options_public_read on public.item_options for select to anon, authenticated
  using (exists (select 1 from public.menu_items m where m.id = item_id));
create policy feasts_public_read on public.feasts for select to anon, authenticated
  using (is_active);
create policy feast_items_public_read on public.feast_items for select to anon, authenticated
  using (exists (select 1 from public.feasts f where f.id = feast_id));

-- Owner and cashier also see hidden entries. Only the owner changes anything.
do $$
declare
  t text;
begin
  foreach t in array array['categories', 'menu_items', 'item_options', 'feasts', 'feast_items'] loop
    execute format(
      'create policy %I on public.%I for select to authenticated
         using ((select public.current_staff_role()) in (''owner'', ''cashier''))',
      t || '_staff_read', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated
         with check ((select public.current_staff_role()) = ''owner'')',
      t || '_owner_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated
         using ((select public.current_staff_role()) = ''owner'')
         with check ((select public.current_staff_role()) = ''owner'')',
      t || '_owner_update', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated
         using ((select public.current_staff_role()) = ''owner'')',
      t || '_owner_delete', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------- photos

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-photos', 'menu-photos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy menu_photos_owner on storage.objects for all to authenticated
  using (bucket_id = 'menu-photos' and (select public.current_staff_role()) = 'owner')
  with check (bucket_id = 'menu-photos' and (select public.current_staff_role()) = 'owner');
