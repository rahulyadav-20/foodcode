-- Who can be sent offers, with what each person has ordered. The Campaigns screen
-- uses it to split the list: new, regulars, not seen for a while.
-- Only people who agreed and have not stopped are ever returned.
create or replace function public.marketing_audience()
returns table (
  id uuid, name text, phone text, joined timestamptz,
  orders_90 bigint, orders_all bigint, last_order timestamptz, spend_paise bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not coalesce(public.has_role('owner', 'manager'), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
  select c.id, c.name, c.phone, c.created_at,
    count(o.id) filter (where o.created_at >= now() - interval '90 days'),
    count(o.id),
    max(o.created_at),
    coalesce(sum(o.total_paise), 0)::bigint
  from public.customers c
  left join public.orders o
    on o.customer_phone = c.phone
   and o.payment_status = 'paid'
   and o.status not in ('rejected', 'cancelled')
  where c.marketing_ok and c.stopped_at is null
  group by c.id
  order by c.name nulls last, c.created_at
  limit 2000;
end;
$$;

revoke all on function public.marketing_audience() from public, anon;
grant execute on function public.marketing_audience() to authenticated, service_role;
