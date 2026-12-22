-- A bill with no kitchen ticket ("non-KOT"): a drink, packed food or anything
-- sold across the counter that is not cooked. It is paid on the spot, comes off
-- the stock, gets its bill number and counts in the day's sales like any order,
-- but it never shows on the kitchen screen and has no cooking time.

alter table public.orders add column no_kot boolean not null default false;

-- Same rules as before, with one way round: an order the bill-only function has
-- marked may go from accepted straight to completed. The switch lives for that
-- one transaction, and nothing but the function below turns it on.
create or replace function public.guard_order()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_bill_only boolean := coalesce(current_setting('foodcode.bill_only', true), '') = 'on';
begin
  if (new.subtotal_paise, new.discount_paise, new.delivery_paise, new.gst_paise, new.total_paise,
      new.type, new.idempotency_key, new.tracking_token, new.app, new.app_payout)
     is distinct from
     (old.subtotal_paise, old.discount_paise, old.delivery_paise, old.gst_paise, old.total_paise,
      old.type, old.idempotency_key, old.tracking_token, old.app, old.app_payout) then
    raise exception 'order_is_fixed';
  end if;
  if old.payment_status = 'paid' and new.payment_status <> 'paid' then
    raise exception 'order_is_fixed';
  end if;
  if new.no_kot is distinct from old.no_kot and not v_bill_only then
    raise exception 'order_is_fixed';
  end if;

  if new.status is distinct from old.status then
    if not public.order_can_move(old.status, new.status, old.type)
       and not (v_bill_only and new.no_kot and old.status = 'accepted' and new.status = 'completed') then
      raise exception 'invalid_status_change';
    end if;
    if new.status in ('rejected', 'cancelled') and coalesce(btrim(new.reason), '') = '' then
      raise exception 'reason_required';
    end if;
    -- Nothing is finished, and no online payment is accepted, until it is paid.
    if new.payment_status <> 'paid'
       and (new.status = 'completed' or (old.status = 'payment_pending' and new.status = 'accepted')) then
      raise exception 'not_paid';
    end if;
  end if;
  new.updated_at = now();
  return new;
end;
$$;

-- Places the order as place_order does (prices, stock, GST, discount, coupon and
-- points all worked out there), paid, then completes it without a kitchen step.
create or replace function public.place_bill_only(p_order jsonb, p_lines jsonb, p_staff_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_id uuid;
begin
  if p_staff_id is null or not exists (
    select 1 from public.staff where id = p_staff_id and is_active and role in ('owner', 'manager', 'cashier')) then
    raise exception 'not_allowed';
  end if;
  -- An app (Swiggy, Zomato, Toing) order and a table's order are cooked, so they have a ticket.
  if nullif(p_order ->> 'app', '') is not null
     or nullif(p_order ->> 'table_code', '') is not null
     or coalesce(p_order ->> 'type', '') <> 'takeaway' then
    raise exception 'not_allowed';
  end if;

  -- The switch is on from here to the end of this transaction, and only here.
  perform set_config('foodcode.bill_only', 'on', true);
  v_result := public.place_order(
    p_order || jsonb_build_object('paid', true, 'payment_method', 'shop'), p_lines, p_staff_id);
  -- The same tap sent twice finds the order made the first time; leave it be.
  if not coalesce((v_result ->> 'created')::boolean, false) then
    perform set_config('foodcode.bill_only', 'off', true);
    return v_result;
  end if;

  v_id := (v_result ->> 'id')::uuid;
  update public.orders set no_kot = true, status = 'completed' where id = v_id;
  perform set_config('foodcode.bill_only', 'off', true);
  insert into public.order_status_history (order_id, from_status, to_status, staff_id, staff_name)
  values (v_id, 'accepted', 'completed', p_staff_id, (select full_name from public.staff where id = p_staff_id));
  perform public.log_order_event(p_staff_id, 'bill_only', v_id,
    jsonb_build_object('order_no', (v_result ->> 'order_no')::bigint, 'total_paise', (v_result ->> 'total_paise')::integer));
  return v_result;
end;
$$;

revoke all on function public.place_bill_only(jsonb, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.place_bill_only(jsonb, jsonb, uuid) to service_role;

-- "We are preparing it" must not be written to a customer whose bill is only a receipt.
create or replace function public.notify_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_text text;
begin
  if tg_op = 'INSERT' then
    if new.source = 'web' then
      perform public.queue_restaurant_alert('order_new',
        'New order #' || new.order_no || ', ' || replace(new.type::text, '_', '-')
        || ', Rs ' || to_char(new.total_paise / 100.0, 'FM999999990.00'), new.id, null);
    end if;
  elsif new.status is distinct from old.status
        and coalesce(current_setting('foodcode.bill_only', true), '') <> 'on' then
    v_text := case
      when new.status = 'accepted' then 'is accepted. We are preparing it.'
      when new.status = 'ready' and new.type <> 'delivery' then 'is ready.'
      when new.status = 'out_for_delivery' then 'is on its way.'
      when new.status in ('rejected', 'cancelled') then 'is cancelled. Please call us if you paid.'
    end;
    if v_text is not null then
      perform public.queue_message('sms', new.customer_phone,
        'order_' || case when new.status = 'rejected' then 'cancelled' else new.status::text end,
        'FOOD CODE: your order #' || new.order_no || ' ' || v_text, new.id, null);
    end if;
  end if;
  return null;
exception when others then
  raise warning 'An order message could not be queued: %', sqlerrm;
  return null;
end;
$$;
