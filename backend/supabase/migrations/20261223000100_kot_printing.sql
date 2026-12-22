-- Kitchen tickets that print by themselves. A screen with a printer asks which
-- orders still need a ticket, takes one (so no second printer prints it too), prints
-- it, and says it is done. Nothing here changes an order, so staff screens are not
-- told to refresh for it.

create table public.kot_prints (
  order_id uuid primary key references public.orders (id) on delete cascade,
  -- Set while one printer is working on it. If that printer never finishes,
  -- another may take it after a minute.
  claimed_at timestamptz,
  printed_at timestamptz
);
alter table public.kot_prints enable row level security;
revoke all on public.kot_prints from public, anon, authenticated;
grant all on public.kot_prints to service_role;

-- Cooked orders that were accepted in the last 45 minutes and have no ticket yet.
-- A bill-only order has no kitchen step, so no ticket.
create or replace function public.kot_ready(p_limit integer default 5)
returns table (id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id
  from public.orders o
  left join public.kot_prints k on k.order_id = o.id
  where not o.no_kot
    and o.status in ('accepted', 'preparing')
    and (k.order_id is null
         or (k.printed_at is null and (k.claimed_at is null or k.claimed_at < now() - interval '60 seconds')))
    and exists (
      select 1 from public.order_status_history h
      where h.order_id = o.id and h.to_status = 'accepted' and h.created_at > now() - interval '45 minutes')
  order by o.created_at
  limit greatest(1, least(coalesce(p_limit, 5), 20));
$$;

-- True when this caller now holds the ticket, false when another printer has it,
-- it is printed already, or the order is not one to print.
create or replace function public.claim_kot(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  insert into public.kot_prints (order_id, claimed_at)
  select o.id, now()
  from public.orders o
  where o.id = p_order_id and not o.no_kot and o.status in ('accepted', 'preparing')
  on conflict (order_id) do update set claimed_at = now()
    where public.kot_prints.printed_at is null
      and (public.kot_prints.claimed_at is null or public.kot_prints.claimed_at < now() - interval '60 seconds');
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

-- Marks the ticket as printed. Also used for an order taken while the internet was
-- down, whose slip came out of the counter's own printer.
create or replace function public.finish_kot(p_order_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.kot_prints (order_id, printed_at) values (p_order_id, now())
  on conflict (order_id) do update set printed_at = coalesce(public.kot_prints.printed_at, now()), claimed_at = null;
$$;

revoke all on function public.kot_ready(integer), public.claim_kot(uuid), public.finish_kot(uuid) from public, anon, authenticated;
grant execute on function public.kot_ready(integer), public.claim_kot(uuid), public.finish_kot(uuid) to service_role;
