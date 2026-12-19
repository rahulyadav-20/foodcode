-- Staff sign in with an email address or a mobile number, and only the owner
-- decides what those are.

alter table public.staff
  add column phone text unique check (phone ~ '^\+91[6-9][0-9]{9}$');

-- A login's email address is set from the Staff screen. Supabase would otherwise
-- let a signed-in person change their own, so the database holds it to what the
-- owner wrote down. The owner's change writes the staff row first, then the login.
create or replace function public.keep_staff_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.staff
    where id = new.id and lower(email) is distinct from lower(new.email)
  ) then
    raise exception 'Only the owner can change a staff email address'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

revoke all on function public.keep_staff_email() from public, anon, authenticated;

create trigger staff_keep_email before update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.keep_staff_email();

-- Changes to what someone signs in with are logged too.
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
  elsif (new.role, new.is_active, new.full_name, new.email, new.phone)
      is distinct from (old.role, old.is_active, old.full_name, old.email, old.phone) then
    perform public.write_activity('staff_updated', 'staff', new.id::text,
      jsonb_build_object('name', new.full_name,
        'from_role', old.role, 'to_role', new.role,
        'from_active', old.is_active, 'to_active', new.is_active,
        'from_email', old.email, 'to_email', new.email,
        'from_phone', old.phone, 'to_phone', new.phone));
  end if;
  return new;
end;
$$;
