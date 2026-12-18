-- Phase 9 roles. A new value cannot be used in the transaction that adds it,
-- so this file only adds them.
alter type public.staff_role add value if not exists 'manager';
alter type public.staff_role add value if not exists 'store_keeper';
