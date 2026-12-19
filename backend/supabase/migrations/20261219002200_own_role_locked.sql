-- Nobody changes their own role or access while signed in, the owner included.
-- That is left to the backend: the database itself, or the service key.
create or replace function public.hold_own_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.id = (select auth.uid())
      and (new.role, new.is_active) is distinct from (old.role, old.is_active) then
    raise exception 'You cannot change your own role or access'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

revoke all on function public.hold_own_role() from public, anon, authenticated;

-- Triggers run in name order: this one answers before the last-owner check.
create trigger staff_hold_own_role before update on public.staff
  for each row execute function public.hold_own_role();
