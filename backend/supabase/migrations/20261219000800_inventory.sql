-- Inventory and expenses. Stock is never typed over: it is the total of its
-- movements. Quantities are whole units of grams, millilitres or pieces.

create type public.ingredient_unit as enum ('kg', 'litre', 'piece');
create type public.stock_kind as enum ('purchase', 'order', 'order_return', 'wastage', 'count');

create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  unit public.ingredient_unit not null,
  -- Warn at or below this.
  low_stock numeric(14, 3) not null default 0 check (low_stock >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index ingredients_name_unique on public.ingredients (lower(name));
create trigger ingredients_updated_at before update on public.ingredients
  for each row execute function public.set_updated_at();

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  phone text check (phone ~ '^\+91[6-9][0-9]{9}$'),
  note text not null default '' check (char_length(note) <= 200),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index suppliers_name_unique on public.suppliers (lower(name));
create trigger suppliers_updated_at before update on public.suppliers
  for each row execute function public.set_updated_at();

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  idempotency_key uuid not null unique,
  supplier_id uuid references public.suppliers (id) on delete restrict,
  bought_on date not null,
  note text not null default '' check (char_length(note) <= 200),
  total_paise integer not null check (total_paise >= 0),
  created_by uuid references public.staff (id) on delete set null,
  created_at timestamptz not null default now()
);
create index purchases_bought_idx on public.purchases (bought_on desc);

create table public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  quantity numeric(14, 3) not null check (quantity > 0),
  cost_paise integer not null check (cost_paise >= 0)
);
create index purchase_items_ingredient_idx on public.purchase_items (ingredient_id);

-- What one plate needs. option_id is null for a full plate, or a size or add-on.
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.menu_items (id) on delete cascade,
  option_id uuid references public.item_options (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  quantity numeric(14, 3) not null check (quantity > 0),
  unique nulls not distinct (item_id, option_id, ingredient_id)
);
create index recipes_ingredient_idx on public.recipes (ingredient_id);

create table public.stock_counts (
  id uuid primary key default gen_random_uuid(),
  request_key uuid not null,
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  expected numeric(14, 3) not null,
  counted numeric(14, 3) not null check (counted >= 0),
  note text not null default '' check (char_length(note) <= 200),
  counted_by uuid references public.staff (id) on delete set null,
  counted_by_name text,
  created_at timestamptz not null default now(),
  unique (request_key, ingredient_id)
);

create table public.stock_movements (
  id bigint generated always as identity primary key,
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  -- Positive comes in, negative goes out.
  quantity numeric(14, 3) not null,
  kind public.stock_kind not null,
  -- Paise for one gram, millilitre or piece at the time. Null if never bought.
  unit_cost numeric(16, 6),
  order_id uuid references public.orders (id) on delete set null,
  purchase_id uuid references public.purchases (id) on delete set null,
  note text not null default '' check (char_length(note) <= 200),
  request_key uuid,
  staff_id uuid references public.staff (id) on delete set null,
  staff_name text,
  created_at timestamptz not null default now()
);
create index stock_movements_ingredient_idx on public.stock_movements (ingredient_id, id);
create index stock_movements_created_idx on public.stock_movements (created_at);
-- An order takes, returns and wastes each ingredient once at most.
create unique index stock_once_per_order on public.stock_movements (order_id, ingredient_id, kind)
  where order_id is not null;
create unique index stock_once_per_request on public.stock_movements (request_key, ingredient_id, kind)
  where request_key is not null;

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  idempotency_key uuid not null unique,
  spent_on date not null,
  category text not null check (category in
    ('Rent', 'Salaries', 'Electricity', 'Gas', 'Water', 'Repairs', 'Packaging', 'Marketing', 'Other')),
  amount_paise integer not null check (amount_paise between 1 and 100000000),
  note text not null default '' check (char_length(note) <= 200),
  created_by uuid default auth.uid() references public.staff (id) on delete set null,
  created_at timestamptz not null default now()
);
create index expenses_spent_idx on public.expenses (spent_on desc);

create or replace function public.log_expense_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.expenses := case when tg_op = 'DELETE' then old else new end;
begin
  perform public.write_activity(
    case when tg_op = 'DELETE' then 'expense_removed' else 'expense_added' end,
    'expenses', v_row.id::text,
    jsonb_build_object('category', v_row.category, 'amount_paise', v_row.amount_paise,
                       'spent_on', v_row.spent_on));
  return v_row;
end;
$$;
create trigger expenses_log after insert or delete on public.expenses
  for each row execute function public.log_expense_change();

create view public.ingredient_stock with (security_invoker = true) as
  select i.id, i.name, i.unit, i.low_stock, i.is_active,
    coalesce((select sum(m.quantity) from public.stock_movements m where m.ingredient_id = i.id), 0)::numeric(14, 3) as stock,
    (select sum(p.cost_paise) / nullif(sum(p.quantity), 0) from public.purchase_items p where p.ingredient_id = i.id) as unit_cost
  from public.ingredients i;

-- ---------------------------------------------------------------- helpers

create or replace function public.average_cost(p_ingredient uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select sum(cost_paise) / nullif(sum(quantity), 0) from public.purchase_items where ingredient_id = p_ingredient;
$$;

create or replace function public.require_stock_staff()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_role('owner', 'manager', 'store_keeper') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.staff_display_name()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select full_name from public.staff where id = (select auth.uid());
$$;

-- ---------------------------------------------------------------- using stock

create or replace function public.order_ingredients(p_order_id uuid)
returns table (ingredient_id uuid, quantity numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with lines as (
    select i.dish_id as item_id, i.quantity as plates, i.options
    from public.order_items i where i.order_id = p_order_id and i.dish_id is not null
    union all
    -- The dishes inside a feast, as full plates.
    select f.item_id, f.quantity * i.quantity, '{}'::text[]
    from public.order_items i join public.feast_items f on f.feast_id = i.feast_id
    where i.order_id = p_order_id
  ), sized as (
    select l.*, (select o.id from public.item_options o
                 where o.item_id = l.item_id and o.kind = 'size' and o.name = any (l.options)) as size_id
    from lines l
  )
  select r.ingredient_id, sum(r.quantity * s.plates)
  from sized s
  join public.recipes r on r.item_id = s.item_id
  where
    -- The size's own recipe if it has one, otherwise the full plate's.
    r.option_id is not distinct from
      case when exists (select 1 from public.recipes x where x.item_id = s.item_id and x.option_id = s.size_id)
           then s.size_id end
    or r.option_id in (select o.id from public.item_options o
                       where o.item_id = s.item_id and o.kind = 'addon' and o.name = any (s.options))
  group by r.ingredient_id;
$$;

alter table public.orders add column stock_used boolean not null default false;

-- Takes the ingredients when an order is accepted, and only then. A cancelled
-- order that took some must say what happens to them.
create or replace function public.use_order_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_taken integer;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if new.status = 'accepted' then
    insert into public.stock_movements (ingredient_id, quantity, kind, order_id, unit_cost, staff_id, staff_name)
    select n.ingredient_id, -n.quantity, 'order', new.id, public.average_cost(n.ingredient_id),
           (select auth.uid()), public.staff_display_name()
    from public.order_ingredients(new.id) n
    on conflict do nothing;
    get diagnostics v_taken = row_count;
    if v_taken > 0 then
      new.stock_used := true;
    end if;
  elsif new.status = 'cancelled' and old.stock_used
        and coalesce(current_setting('foodcode.stock_choice', true), '') <> 'made' then
    raise exception 'stock_choice_required';
  end if;
  return new;
end;
$$;

-- Runs after orders_guard, which checks the status change itself.
create trigger orders_stock before update on public.orders
  for each row execute function public.use_order_stock();

create or replace function public.cancel_order(p_order_id uuid, p_reason text, p_waste boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_waste is null then
    raise exception 'stock_choice_required';
  end if;
  perform set_config('foodcode.stock_choice', 'made', true);
  -- Checks the role and the status rules.
  perform public.change_order_status(p_order_id, 'cancelled', p_reason);
  perform set_config('foodcode.stock_choice', '', true);

  insert into public.stock_movements
    (ingredient_id, quantity, kind, order_id, unit_cost, note, staff_id, staff_name)
  select ingredient_id, -quantity, 'order_return', order_id, unit_cost, 'Order cancelled',
         (select auth.uid()), public.staff_display_name()
  from public.stock_movements where order_id = p_order_id and kind = 'order'
  on conflict do nothing;

  -- Used up or thrown away: it goes out again, as wastage.
  if p_waste then
    insert into public.stock_movements
      (ingredient_id, quantity, kind, order_id, unit_cost, note, staff_id, staff_name)
    select ingredient_id, quantity, 'wastage', order_id, unit_cost, 'Order cancelled',
           (select auth.uid()), public.staff_display_name()
    from public.stock_movements where order_id = p_order_id and kind = 'order'
    on conflict do nothing;
  end if;
end;
$$;

-- ---------------------------------------------------------------- staff entries

create or replace function public.record_purchase(p_purchase jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key uuid := (p_purchase ->> 'idempotency_key')::uuid;
  v_id uuid;
begin
  perform public.require_stock_staff();
  perform pg_advisory_xact_lock(hashtextextended(v_key::text, 0));
  select id into v_id from public.purchases where idempotency_key = v_key;
  if found then
    return v_id;
  end if;
  if coalesce(jsonb_array_length(p_purchase -> 'lines'), 0) not between 1 and 50 then
    raise exception 'empty_purchase';
  end if;

  insert into public.purchases (idempotency_key, supplier_id, bought_on, note, total_paise, created_by)
  select v_key, (p_purchase ->> 'supplier_id')::uuid, (p_purchase ->> 'bought_on')::date,
         coalesce(btrim(p_purchase ->> 'note'), ''),
         (select sum((l ->> 'cost_paise')::integer) from jsonb_array_elements(p_purchase -> 'lines') l),
         (select auth.uid())
  returning id into v_id;

  insert into public.purchase_items (purchase_id, ingredient_id, quantity, cost_paise)
  select v_id, (l ->> 'ingredient_id')::uuid, (l ->> 'quantity')::numeric, (l ->> 'cost_paise')::integer
  from jsonb_array_elements(p_purchase -> 'lines') l;

  -- One movement for each ingredient, even if it is listed twice.
  insert into public.stock_movements
    (ingredient_id, quantity, kind, unit_cost, purchase_id, request_key, staff_id, staff_name)
  select ingredient_id, sum(quantity), 'purchase', sum(cost_paise) / sum(quantity), v_id, v_key,
         (select auth.uid()), public.staff_display_name()
  from public.purchase_items where purchase_id = v_id group by ingredient_id;

  return v_id;
end;
$$;

create or replace function public.record_wastage(
  p_ingredient_id uuid, p_quantity numeric, p_note text, p_key uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_stock_staff();
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'bad_quantity';
  end if;
  if coalesce(btrim(p_note), '') = '' then
    raise exception 'reason_required';
  end if;
  insert into public.stock_movements
    (ingredient_id, quantity, kind, unit_cost, note, request_key, staff_id, staff_name)
  values (p_ingredient_id, -p_quantity, 'wastage', public.average_cost(p_ingredient_id), btrim(p_note),
          p_key, (select auth.uid()), public.staff_display_name())
  on conflict do nothing;
end;
$$;

create or replace function public.record_count(p_lines jsonb, p_note text, p_key uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_line record;
  v_expected numeric;
begin
  perform public.require_stock_staff();
  perform pg_advisory_xact_lock(hashtextextended(p_key::text, 0));
  if exists (select 1 from public.stock_counts where request_key = p_key) then
    return;
  end if;
  for v_line in
    select (l ->> 'ingredient_id')::uuid as ingredient_id, (l ->> 'counted')::numeric as counted
    from jsonb_array_elements(p_lines) l
  loop
    select coalesce(sum(quantity), 0) into v_expected
      from public.stock_movements where ingredient_id = v_line.ingredient_id;
    insert into public.stock_counts
      (request_key, ingredient_id, expected, counted, note, counted_by, counted_by_name)
    values (p_key, v_line.ingredient_id, v_expected, v_line.counted, coalesce(btrim(p_note), ''),
            (select auth.uid()), public.staff_display_name());
    if v_line.counted <> v_expected then
      insert into public.stock_movements
        (ingredient_id, quantity, kind, unit_cost, note, request_key, staff_id, staff_name)
      values (v_line.ingredient_id, v_line.counted - v_expected, 'count',
              public.average_cost(v_line.ingredient_id), 'Stock count', p_key,
              (select auth.uid()), public.staff_display_name());
    end if;
  end loop;
end;
$$;

create or replace function public.save_recipe(p_item_id uuid, p_lines jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_stock_staff();
  if exists (
    select 1 from jsonb_array_elements(p_lines) l
    where l ->> 'option_id' is not null and not exists (
      select 1 from public.item_options o where o.id = (l ->> 'option_id')::uuid and o.item_id = p_item_id)
  ) then
    raise exception 'bad_request';
  end if;
  delete from public.recipes where item_id = p_item_id;
  insert into public.recipes (item_id, option_id, ingredient_id, quantity)
  select p_item_id, (l ->> 'option_id')::uuid, (l ->> 'ingredient_id')::uuid, (l ->> 'quantity')::numeric
  from jsonb_array_elements(p_lines) l;
end;
$$;

-- ---------------------------------------------------------------- sold out by itself

alter table public.menu_items add column sold_out_by_stock boolean not null default false;

-- A person's own choice takes over from the automatic one.
create or replace function public.keep_manual_sold_out()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_sold_out is distinct from old.is_sold_out and new.sold_out_by_stock = old.sold_out_by_stock then
    new.sold_out_by_stock := false;
  end if;
  return new;
end;
$$;
create trigger menu_items_manual_sold_out before update on public.menu_items
  for each row execute function public.keep_manual_sold_out();

-- Marks a dish sold out when its smallest plate cannot be made, and brings it
-- back when it can. Only dishes this marked are ever brought back.
create or replace function public.refresh_sold_out()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_on boolean := coalesce(
    (select value = 'true'::jsonb from public.settings where key = 'auto_sold_out'), false);
begin
  update public.menu_items m set is_sold_out = false, sold_out_by_stock = false
    where m.sold_out_by_stock
      and (not v_on or not exists (select 1 from public.recipes r where r.item_id = m.id));
  if not v_on then
    return;
  end if;

  with need as (
    select r.item_id, r.ingredient_id, min(r.quantity) as quantity
    from public.recipes r left join public.item_options o on o.id = r.option_id
    where o.id is null or o.kind = 'size'
    group by r.item_id, r.ingredient_id
  ), short as (
    select n.item_id, bool_or(
      coalesce((select sum(s.quantity) from public.stock_movements s where s.ingredient_id = n.ingredient_id), 0)
      < n.quantity) as is_short
    from need n group by n.item_id
  )
  update public.menu_items m set is_sold_out = s.is_short, sold_out_by_stock = s.is_short
    from short s
    where m.id = s.item_id
      and ((s.is_short and not m.is_sold_out) or (not s.is_short and m.sold_out_by_stock));
end;
$$;

create or replace function public.stock_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.refresh_sold_out();
  return null;
end;
$$;

create trigger stock_movements_sold_out after insert on public.stock_movements
  for each statement execute function public.stock_changed();
create trigger recipes_sold_out after insert or update or delete on public.recipes
  for each statement execute function public.stock_changed();
create trigger settings_sold_out after insert or update on public.settings
  for each row when (new.key = 'auto_sold_out') execute function public.stock_changed();

insert into public.settings (key, value, is_public) values ('auto_sold_out', 'false', false)
  on conflict (key) do nothing;

-- ---------------------------------------------------------------- access

alter table public.ingredients enable row level security;
alter table public.suppliers enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.recipes enable row level security;
alter table public.stock_counts enable row level security;
alter table public.stock_movements enable row level security;
alter table public.expenses enable row level security;

revoke all on public.ingredients, public.suppliers, public.purchases, public.purchase_items,
  public.recipes, public.stock_counts, public.stock_movements, public.expenses,
  public.ingredient_stock from anon, authenticated;

grant select, insert, update on public.ingredients, public.suppliers to authenticated;
-- These change only through the functions above.
grant select on public.purchases, public.purchase_items, public.recipes, public.stock_counts,
  public.stock_movements, public.ingredient_stock to authenticated;
grant select, insert, delete on public.expenses to authenticated;
grant all on public.ingredients, public.suppliers, public.purchases, public.purchase_items,
  public.recipes, public.stock_counts, public.stock_movements, public.expenses,
  public.ingredient_stock to service_role;

do $$
declare
  t text;
begin
  foreach t in array array['ingredients', 'suppliers', 'purchases', 'purchase_items', 'recipes',
                           'stock_counts', 'stock_movements'] loop
    execute format(
      'create policy %I on public.%I for select to authenticated
         using ((select public.has_role(''owner'', ''manager'', ''store_keeper'')))', t || '_stock_read', t);
  end loop;
  foreach t in array array['ingredients', 'suppliers'] loop
    execute format(
      'create policy %I on public.%I for insert to authenticated
         with check ((select public.has_role(''owner'', ''manager'', ''store_keeper'')))', t || '_stock_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated
         using ((select public.has_role(''owner'', ''manager'', ''store_keeper'')))
         with check ((select public.has_role(''owner'', ''manager'', ''store_keeper'')))', t || '_stock_update', t);
  end loop;
end;
$$;

create policy expenses_read on public.expenses for select to authenticated
  using ((select public.has_role('owner', 'manager')));
create policy expenses_insert on public.expenses for insert to authenticated
  with check ((select public.has_role('owner', 'manager')));
create policy expenses_delete on public.expenses for delete to authenticated
  using ((select public.has_role('owner', 'manager')));

revoke all on function public.log_expense_change(), public.average_cost(uuid), public.require_stock_staff(),
  public.staff_display_name(), public.order_ingredients(uuid), public.use_order_stock(),
  public.keep_manual_sold_out(), public.refresh_sold_out(), public.stock_changed()
  from public, anon, authenticated;
-- The stock view works out the average cost for whoever may read it.
revoke all on function public.cancel_order(uuid, text, boolean), public.record_purchase(jsonb),
  public.record_wastage(uuid, numeric, text, uuid), public.record_count(jsonb, text, uuid),
  public.save_recipe(uuid, jsonb) from public, anon;
grant execute on function public.cancel_order(uuid, text, boolean), public.record_purchase(jsonb),
  public.record_wastage(uuid, numeric, text, uuid), public.record_count(jsonb, text, uuid),
  public.save_recipe(uuid, jsonb) to authenticated, service_role;
