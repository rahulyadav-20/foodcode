-- The delivery rider's login. A new value cannot be used in the transaction that
-- adds it, so this file only adds it.
alter type public.staff_role add value if not exists 'rider';
