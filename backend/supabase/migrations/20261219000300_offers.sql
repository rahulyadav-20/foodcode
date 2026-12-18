-- Offers shown on the website, and the note about seating.

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  body text not null default '' check (char_length(body) <= 300),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger offers_updated_at before update on public.offers
  for each row execute function public.set_updated_at();

-- Offers are restaurant settings, so every change is logged.
create or replace function public.log_offer_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.offers := case when tg_op = 'DELETE' then old else new end;
begin
  perform public.write_activity(
    case tg_op when 'INSERT' then 'offer_added' when 'UPDATE' then 'offer_changed' else 'offer_removed' end,
    'offers', v_row.id::text,
    jsonb_build_object('title', v_row.title, 'shown', v_row.is_active));
  return v_row;
end;
$$;

create trigger offers_log after insert or update or delete on public.offers
  for each row execute function public.log_offer_change();

alter table public.offers enable row level security;
revoke all on public.offers from anon, authenticated;
grant select on public.offers to anon;
grant select, insert, update, delete on public.offers to authenticated;
grant all on public.offers to service_role;

create policy offers_public_read on public.offers for select to anon, authenticated
  using (is_active);
create policy offers_staff_read on public.offers for select to authenticated
  using ((select public.current_staff_role()) in ('owner', 'cashier'));
create policy offers_owner_insert on public.offers for insert to authenticated
  with check ((select public.current_staff_role()) = 'owner');
create policy offers_owner_update on public.offers for update to authenticated
  using ((select public.current_staff_role()) = 'owner')
  with check ((select public.current_staff_role()) = 'owner');
create policy offers_owner_delete on public.offers for delete to authenticated
  using ((select public.current_staff_role()) = 'owner');
