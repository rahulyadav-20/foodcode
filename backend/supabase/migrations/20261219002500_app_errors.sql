-- Errors the website ran into, so the owner can see that something is wrong
-- without reading server logs. Only the server writes them.
create table public.app_errors (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  path text not null check (char_length(path) <= 200),
  message text not null check (char_length(message) <= 500)
);
create index app_errors_at_idx on public.app_errors (at desc);

alter table public.app_errors enable row level security;
revoke all on public.app_errors from anon, authenticated;
grant select on public.app_errors to authenticated;
grant all on public.app_errors to service_role;
create policy app_errors_owner_read on public.app_errors for select to authenticated
  using ((select public.current_staff_role()) = 'owner');

-- Old ones are dropped as new ones arrive.
create or replace function public.forget_old_errors()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.app_errors where at < now() - interval '30 days';
  return null;
end;
$$;
revoke all on function public.forget_old_errors() from public, anon, authenticated;
create trigger app_errors_forget after insert on public.app_errors
  for each statement execute function public.forget_old_errors();
