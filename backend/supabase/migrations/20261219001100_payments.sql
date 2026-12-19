-- Payments, refunds, numbered bills, day closing, message alerts and delivery.

create type public.pay_method as enum ('cash', 'upi');
create type public.notify_status as enum ('queued', 'sent', 'delivered', 'failed');

alter table public.orders
  add column via_whatsapp boolean not null default false,
  -- What the customer says they paid with. It proves nothing until staff check.
  add column utr text check (utr ~ '^\d{12}$'),
  add column utr_at timestamptz,
  add column proof_path text;
-- The owner may allow cash on delivery.
alter table public.orders drop constraint delivery_is_upi;

create or replace function public.is_counter()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(public.current_staff_role() in ('owner', 'manager', 'cashier'), false);
$$;

/* Online payment is offered only when the owner has given both details. */
create or replace function public.upi_ready()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) = 2 from public.settings
  where key in ('upi_vpa', 'upi_payee_name') and jsonb_typeof(value) = 'string' and btrim(value #>> '{}') <> '';
$$;

-- Whoever changes where the money goes must be the owner.
create or replace function public.guard_payment_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.key in ('upi_vpa', 'upi_payee_name')
     and public.current_staff_role() is not null and public.current_staff_role() <> 'owner' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger settings_payment_guard before insert or update on public.settings
  for each row execute function public.guard_payment_settings();

-- ---------------------------------------------------------------- money

-- One UPI reference number can pay only one order.
create table public.utr_numbers (
  utr text primary key check (utr ~ '^\d{12}$'),
  order_id uuid not null references public.orders (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  method public.pay_method not null,
  amount_paise integer not null check (amount_paise > 0),
  utr text check (utr ~ '^\d{12}$'),
  received_at timestamptz not null default now(),
  received_by uuid references public.staff (id) on delete set null
);
create index payments_order_idx on public.payments (order_id);
create index payments_time_idx on public.payments (received_at);
create unique index payments_utr_unique on public.payments (utr) where utr is not null;

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  method public.pay_method not null,
  amount_paise integer not null check (amount_paise > 0),
  reference text not null default '' check (char_length(reference) <= 60),
  reason text not null check (char_length(btrim(reason)) between 1 and 200),
  refunded_at timestamptz not null default now(),
  refunded_by uuid references public.staff (id) on delete set null,
  request_key uuid not null unique
);
create index refunds_order_idx on public.refunds (order_id);
create index refunds_time_idx on public.refunds (refunded_at);

create or replace function public.paid_so_far(p_order_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(amount_paise), 0)::integer from public.payments where order_id = p_order_id;
$$;

create or replace function public.claim_utr(p_utr text, p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_utr !~ '^\d{12}$' then
    raise exception 'bad_utr';
  end if;
  insert into public.utr_numbers (utr, order_id) values (p_utr, p_order_id) on conflict (utr) do nothing;
  if (select order_id from public.utr_numbers where utr = p_utr) is distinct from p_order_id then
    raise exception 'utr_used';
  end if;
end;
$$;

-- ---------------------------------------------------------------- bills

create table public.invoice_counters (fy text primary key, last_no integer not null);

-- A bill keeps its own copy of everything, so nothing later can change it.
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  fy text not null,
  seq integer not null,
  number text not null unique,
  order_id uuid unique references public.orders (id) on delete set null,
  data jsonb not null,
  issued_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancel_reason text,
  unique (fy, seq)
);

create or replace function public.guard_invoice()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'invoice_is_fixed';
  end if;
  if (new.id, new.fy, new.seq, new.number, new.data, new.issued_at)
     is distinct from (old.id, old.fy, old.seq, old.number, old.data, old.issued_at)
     or (new.order_id is not null and new.order_id is distinct from old.order_id)
     or (old.cancelled_at is not null
         and (new.cancelled_at, new.cancel_reason) is distinct from (old.cancelled_at, old.cancel_reason)) then
    raise exception 'invoice_is_fixed';
  end if;
  return new;
end;
$$;
create trigger invoices_guard before update or delete on public.invoices
  for each row execute function public.guard_invoice();

create or replace function public.issue_invoice_for(p_order_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_id uuid;
  v_day date := (now() at time zone 'Asia/Kolkata')::date;
  v_year integer;
  v_fy text;
  v_no integer;
begin
  -- Locked, so two taps make one bill.
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  select id into v_id from public.invoices where order_id = p_order_id;
  if v_id is not null then
    return v_id;
  end if;
  if v_order.status in ('rejected', 'cancelled') then
    raise exception 'cannot_bill';
  end if;

  -- The Indian financial year runs from April to March.
  v_year := extract(year from v_day)::integer - case when extract(month from v_day) < 4 then 1 else 0 end;
  v_fy := v_year || '-' || lpad(((v_year + 1) % 100)::text, 2, '0');
  -- The counter's row is held until the bill is saved, so numbers never repeat or skip.
  insert into public.invoice_counters as c (fy, last_no) values (v_fy, 1)
    on conflict (fy) do update set last_no = c.last_no + 1
    returning last_no into v_no;

  insert into public.invoices (fy, seq, number, order_id, data)
  values (v_fy, v_no, v_fy || '/' || lpad(v_no::text, 6, '0'), p_order_id, jsonb_build_object(
    'order_no', v_order.order_no, 'type', v_order.type, 'table', v_order.table_name,
    'customer', v_order.customer_name,
    'lines', (select coalesce(jsonb_agg(jsonb_build_object(
                'name', i.name, 'options', i.options, 'quantity', i.quantity,
                'unit_paise', i.unit_paise, 'line_paise', i.line_paise) order by i.sort_order), '[]')
              from public.order_items i where i.order_id = p_order_id),
    'subtotal_paise', v_order.subtotal_paise, 'discount_paise', v_order.discount_paise,
    'delivery_paise', v_order.delivery_paise, 'gst_rate', v_order.gst_rate_percent,
    'gst_included', v_order.gst_included, 'gst_paise', v_order.gst_paise,
    'total_paise', v_order.total_paise,
    'business', (select coalesce(jsonb_object_agg(s.key, s.value), '{}') from public.settings s
                 where s.key in ('restaurant_name', 'address', 'phone', 'gstin', 'fssai_number'))))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.issue_invoice(p_order_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_counter() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return public.issue_invoice_for(p_order_id);
end;
$$;

-- Runs when the whole change is saved, after the order's lines exist.
create or replace function public.order_was_paid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_missing integer;
begin
  if new.payment_status = 'paid' and (tg_op = 'INSERT' or old.payment_status <> 'paid') then
    -- Paid without saying how, such as a counter order ticked as paid.
    v_missing := new.total_paise - public.paid_so_far(new.id);
    if v_missing > 0 then
      insert into public.payments (order_id, method, amount_paise, received_at, received_by)
      values (new.id, (case when new.payment_method = 'upi' then 'upi' else 'cash' end)::public.pay_method,
              v_missing, coalesce(new.paid_at, now()), new.paid_by);
    end if;
    if exists (select 1 from public.orders where id = new.id and status not in ('rejected', 'cancelled')) then
      perform public.issue_invoice_for(new.id);
    end if;
  end if;
  return null;
end;
$$;
create constraint trigger orders_paid after insert or update of payment_status on public.orders
  deferrable initially deferred for each row execute function public.order_was_paid();

-- A stopped order keeps its bill number, marked as cancelled.
create or replace function public.cancel_invoice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('rejected', 'cancelled') and old.status not in ('rejected', 'cancelled') then
    update public.invoices set cancelled_at = now(), cancel_reason = coalesce(new.reason, 'Order cancelled')
      where order_id = new.id and cancelled_at is null;
  end if;
  return null;
end;
$$;
create trigger orders_cancel_invoice after update of status on public.orders
  for each row execute function public.cancel_invoice();

-- ---------------------------------------------------------------- taking money

/* All or part of a bill. Staff check UPI money in the bank's app first. */
create or replace function public.record_payment(
  p_order_id uuid, p_method public.pay_method, p_amount integer default null, p_utr text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_left integer;
  v_amount integer;
  v_utr text := nullif(btrim(p_utr), '');
begin
  if not public.is_counter() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_order.status in ('rejected', 'cancelled') then
    raise exception 'cannot_take_payment';
  end if;
  if v_order.payment_status = 'paid' then
    raise exception 'already_paid';
  end if;
  v_left := v_order.total_paise - public.paid_so_far(p_order_id);
  v_amount := coalesce(p_amount, v_left);
  if v_amount < 0 or v_amount > v_left or (v_amount = 0 and v_left > 0) then
    raise exception 'bad_amount';
  end if;
  if v_utr is not null then
    if p_method <> 'upi' then
      raise exception 'bad_utr';
    end if;
    perform public.claim_utr(v_utr, p_order_id);
    if exists (select 1 from public.payments where utr = v_utr) then
      raise exception 'utr_used';
    end if;
  end if;

  if v_amount > 0 then
    insert into public.payments (order_id, method, amount_paise, utr, received_by)
    values (p_order_id, p_method, v_amount, v_utr, (select auth.uid()));
    perform public.log_order_event((select auth.uid()), 'payment_received', p_order_id,
      jsonb_build_object('order_no', v_order.order_no, 'total_paise', v_amount, 'method', p_method));
  end if;
  if public.paid_so_far(p_order_id) >= v_order.total_paise then
    update public.orders set payment_status = 'paid', paid_at = now(), paid_by = (select auth.uid())
      where id = p_order_id;
  end if;
end;
$$;

-- "Payment received": the rest of the bill, in the way the order said it would be paid.
create or replace function public.mark_order_paid(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_method public.pay_method;
  v_utr text;
begin
  if not public.is_counter() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select case when payment_method = 'upi' then 'upi' else 'cash' end,
         case when payment_method = 'upi' and not exists (select 1 from public.payments p where p.utr = o.utr)
              then o.utr end
    into v_method, v_utr
    from public.orders o where id = p_order_id;
  if not found then
    raise exception 'not_found';
  end if;
  perform public.record_payment(p_order_id, v_method, null, v_utr);
end;
$$;

/* Money given back by hand, written down. */
create or replace function public.record_refund(
  p_order_id uuid, p_method public.pay_method, p_amount integer, p_reference text, p_reason text, p_key uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_left integer;
begin
  if not public.is_counter() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  -- A double tap records one refund.
  if exists (select 1 from public.refunds where request_key = p_key) then
    return;
  end if;
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'reason_required';
  end if;
  v_left := public.paid_so_far(p_order_id)
            - coalesce((select sum(amount_paise) from public.refunds where order_id = p_order_id), 0);
  if p_amount is null or p_amount <= 0 or p_amount > v_left then
    raise exception 'bad_amount';
  end if;
  insert into public.refunds (order_id, method, amount_paise, reference, reason, refunded_by, request_key)
  values (p_order_id, p_method, p_amount, coalesce(btrim(p_reference), ''), btrim(p_reason),
          (select auth.uid()), p_key);
  perform public.log_order_event((select auth.uid()), 'refund_recorded', p_order_id,
    jsonb_build_object('order_no', v_order.order_no, 'amount_paise', p_amount, 'reason', btrim(p_reason)));
end;
$$;

/* From the customer's private link. Called by the server alone. */
create or replace function public.submit_utr(p_token uuid, p_utr text, p_proof text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where tracking_token = p_token for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_order.payment_method <> 'upi' or v_order.payment_status = 'paid'
     or v_order.status in ('rejected', 'cancelled', 'completed') then
    raise exception 'cannot_take_payment';
  end if;
  perform public.claim_utr(p_utr, v_order.id);
  if exists (select 1 from public.payments where utr = p_utr) then
    raise exception 'utr_used';
  end if;
  -- A mistyped number is let go, so its real owner can still use it.
  if v_order.utr is distinct from p_utr then
    delete from public.utr_numbers u where u.utr = v_order.utr
      and not exists (select 1 from public.payments p where p.utr = u.utr);
  end if;
  update public.orders set utr = p_utr, utr_at = now(), proof_path = coalesce(p_proof, proof_path)
    where id = v_order.id;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
-- No storage rules: only the server can read or write these.

-- ---------------------------------------------------------------- day closing

create table public.cash_closings (
  day date primary key,
  expected_cash_paise integer not null,
  counted_cash_paise integer not null check (counted_cash_paise >= 0),
  upi_paise integer not null,
  note text not null default '' check (char_length(note) <= 200),
  closed_at timestamptz not null default now(),
  closed_by uuid references public.staff (id) on delete set null,
  closed_by_name text
);

-- What came in and went back on one Indian day.
create or replace function public.day_totals(p_day date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := p_day::timestamp at time zone 'Asia/Kolkata';
  v_to timestamptz := (p_day + 1)::timestamp at time zone 'Asia/Kolkata';
begin
  if not public.is_counter() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'cash_paise', (select coalesce(sum(amount_paise), 0) from public.payments
                   where method = 'cash' and received_at >= v_from and received_at < v_to),
    'upi_paise', (select coalesce(sum(amount_paise), 0) from public.payments
                  where method = 'upi' and received_at >= v_from and received_at < v_to),
    'cash_refund_paise', (select coalesce(sum(amount_paise), 0) from public.refunds
                          where method = 'cash' and refunded_at >= v_from and refunded_at < v_to),
    'upi_refund_paise', (select coalesce(sum(amount_paise), 0) from public.refunds
                         where method = 'upi' and refunded_at >= v_from and refunded_at < v_to),
    'payments', (select count(*) from public.payments where received_at >= v_from and received_at < v_to));
end;
$$;

create or replace function public.close_day(p_day date, p_counted integer, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_totals jsonb;
  v_expected integer;
  v_again boolean;
begin
  if not public.is_counter() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_day is null or p_day > (now() at time zone 'Asia/Kolkata')::date or p_counted is null or p_counted < 0 then
    raise exception 'bad_request';
  end if;
  v_totals := public.day_totals(p_day);
  v_expected := (v_totals ->> 'cash_paise')::integer - (v_totals ->> 'cash_refund_paise')::integer;
  v_again := exists (select 1 from public.cash_closings where day = p_day);
  insert into public.cash_closings as c (day, expected_cash_paise, counted_cash_paise, upi_paise, note, closed_by, closed_by_name)
  values (p_day, v_expected, p_counted,
          (v_totals ->> 'upi_paise')::integer - (v_totals ->> 'upi_refund_paise')::integer,
          coalesce(btrim(p_note), ''), (select auth.uid()),
          (select full_name from public.staff where id = (select auth.uid())))
  on conflict (day) do update set
    expected_cash_paise = excluded.expected_cash_paise, counted_cash_paise = excluded.counted_cash_paise,
    upi_paise = excluded.upi_paise, note = excluded.note, closed_at = now(),
    closed_by = excluded.closed_by, closed_by_name = excluded.closed_by_name;
  perform public.write_activity(case when v_again then 'day_reclosed' else 'day_closed' end, 'cash_closings',
    p_day::text, jsonb_build_object('day', p_day, 'expected_paise', v_expected, 'counted_paise', p_counted));
end;
$$;

-- ---------------------------------------------------------------- messages

create table public.notifications (
  id bigint generated always as identity primary key,
  channel text not null check (channel in ('sms', 'email')),
  recipient text not null check (char_length(recipient) between 3 and 120),
  event text not null,
  order_id uuid references public.orders (id) on delete cascade,
  reservation_id uuid references public.reservations (id) on delete cascade,
  body text not null,
  status public.notify_status not null default 'queued',
  attempts integer not null default 0,
  -- True when it was only written down, not really sent.
  test_mode boolean,
  error text,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  -- Once for each event.
  unique nulls not distinct (event, channel, recipient, order_id, reservation_id)
);
create index notifications_queue_idx on public.notifications (id) where status = 'queued';

create or replace function public.queue_message(
  p_channel text, p_recipient text, p_event text, p_body text, p_order uuid, p_booking uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (channel, recipient, event, body, order_id, reservation_id)
  select p_channel, p_recipient, p_event, p_body, p_order, p_booking
  where coalesce(p_recipient, '') <> ''
    and (select value from public.settings where key = 'alerts_enabled') = 'true'::jsonb
  on conflict do nothing;
$$;

create or replace function public.queue_restaurant_alert(p_event text, p_body text, p_order uuid, p_booking uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_number text;
begin
  for v_number in
    select jsonb_array_elements_text(value) from public.settings
    where key = 'alert_numbers' and jsonb_typeof(value) = 'array'
  loop
    perform public.queue_message('sms', v_number, p_event, p_body, p_order, p_booking);
  end loop;
  perform public.queue_message('email', (select value #>> '{}' from public.settings where key = 'email'),
                               p_event, p_body, p_order, p_booking);
end;
$$;

-- A message problem is noted and passed over: it never stops an order.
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
  elsif new.status is distinct from old.status then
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
create trigger orders_notify after insert or update of status on public.orders
  for each row execute function public.notify_order();

create or replace function public.notify_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_when text := to_char(new.starts_at at time zone 'Asia/Kolkata', 'DD Mon, HH12:MI AM');
begin
  if tg_op = 'INSERT' and new.source = 'web' then
    perform public.queue_restaurant_alert('booking_new',
      'New booking #' || new.booking_no || ' for ' || new.guests || ' on ' || v_when, null, new.id);
  end if;
  if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status <> 'confirmed') then
    perform public.queue_message('sms', new.customer_phone, 'booking_confirmed',
      'FOOD CODE: your booking #' || new.booking_no || ' for ' || v_when || ' is confirmed.', null, new.id);
  end if;
  return null;
exception when others then
  raise warning 'A booking message could not be queued: %', sqlerrm;
  return null;
end;
$$;
create trigger reservations_notify after insert or update of status on public.reservations
  for each row execute function public.notify_booking();

/* Hands out waiting messages so that two senders never take the same one. */
create or replace function public.claim_notifications(p_limit integer)
returns setof public.notifications
language sql
security definer
set search_path = ''
as $$
  update public.notifications set locked_at = now(), attempts = attempts + 1
  where id in (
    select id from public.notifications
    where status = 'queued' and attempts < 3 and (locked_at is null or locked_at < now() - interval '2 minutes')
    order by id limit p_limit for update skip locked)
  returning *;
$$;

-- ---------------------------------------------------------------- reports

alter function public.report(timestamptz, timestamptz) rename to report_base;

create or replace function public.report(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  -- Checks the role.
  v_result jsonb := public.report_base(p_from, p_to);
  v_refunds bigint;
begin
  select coalesce(sum(amount_paise), 0) into v_refunds from public.refunds
    where refunded_at >= p_from and refunded_at < p_to;
  if v_result ? 'profit' then
    v_result := jsonb_set(v_result, '{profit,profit_paise}',
      to_jsonb((v_result #>> '{profit,profit_paise}')::bigint - v_refunds));
  end if;
  return v_result || jsonb_build_object('money', jsonb_build_object(
    'refunds_paise', v_refunds,
    'cash_paise', (select coalesce(sum(amount_paise), 0) from public.payments
                   where method = 'cash' and received_at >= p_from and received_at < p_to),
    'upi_paise', (select coalesce(sum(amount_paise), 0) from public.payments
                  where method = 'upi' and received_at >= p_from and received_at < p_to)));
end;
$$;

-- Orders paid before this get their payment written down.
insert into public.payments (order_id, method, amount_paise, received_at, received_by)
select id, (case when payment_method = 'upi' then 'upi' else 'cash' end)::public.pay_method,
       total_paise, coalesce(paid_at, created_at), paid_by
from public.orders where payment_status = 'paid' and total_paise > 0;

-- ---------------------------------------------------------------- access

alter table public.utr_numbers enable row level security;
alter table public.payments enable row level security;
alter table public.refunds enable row level security;
alter table public.invoice_counters enable row level security;
alter table public.invoices enable row level security;
alter table public.cash_closings enable row level security;
alter table public.notifications enable row level security;

revoke all on public.utr_numbers, public.payments, public.refunds, public.invoice_counters,
  public.invoices, public.cash_closings, public.notifications from anon, authenticated;
-- These change only through the functions above.
grant select on public.payments, public.refunds, public.invoices, public.cash_closings,
  public.notifications to authenticated;
grant all on public.utr_numbers, public.payments, public.refunds, public.invoice_counters,
  public.invoices, public.cash_closings, public.notifications to service_role;

create policy payments_counter_read on public.payments for select to authenticated
  using ((select public.is_counter()));
create policy refunds_counter_read on public.refunds for select to authenticated
  using ((select public.is_counter()));
create policy invoices_counter_read on public.invoices for select to authenticated
  using ((select public.is_counter()));
create policy closings_counter_read on public.cash_closings for select to authenticated
  using ((select public.is_counter()));
create policy notifications_manager_read on public.notifications for select to authenticated
  using ((select public.has_role('owner', 'manager')));

revoke all on function public.upi_ready(), public.guard_payment_settings(), public.paid_so_far(uuid),
  public.claim_utr(text, uuid), public.issue_invoice_for(uuid), public.order_was_paid(),
  public.cancel_invoice(), public.submit_utr(uuid, text, text), public.queue_message(text, text, text, text, uuid, uuid),
  public.queue_restaurant_alert(text, text, uuid, uuid), public.notify_order(), public.notify_booking(),
  public.claim_notifications(integer), public.report_base(timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.submit_utr(uuid, text, text), public.claim_notifications(integer),
  public.upi_ready() to service_role;

revoke all on function public.issue_invoice(uuid), public.record_payment(uuid, public.pay_method, integer, text),
  public.mark_order_paid(uuid), public.record_refund(uuid, public.pay_method, integer, text, text, uuid),
  public.day_totals(date), public.close_day(date, integer, text), public.report(timestamptz, timestamptz),
  public.is_counter() from public, anon;
grant execute on function public.issue_invoice(uuid), public.record_payment(uuid, public.pay_method, integer, text),
  public.mark_order_paid(uuid), public.record_refund(uuid, public.pay_method, integer, text, text, uuid),
  public.day_totals(date), public.close_day(date, integer, text), public.report(timestamptz, timestamptz),
  public.is_counter() to authenticated, service_role;

-- ---------------------------------------------------------------- placing orders

create or replace function public.place_order(p_order jsonb, p_lines jsonb, p_staff_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key uuid := (p_order ->> 'idempotency_key')::uuid;
  v_web boolean := p_staff_id is null;
  v_type public.order_type := (p_order ->> 'type')::public.order_type;
  v_method public.payment_method := coalesce(p_order ->> 'payment_method', 'shop')::public.payment_method;
  v_name text := nullif(btrim(p_order ->> 'name'), '');
  v_phone text := nullif(p_order ->> 'phone', '');
  v_order public.orders;
  v_table public.restaurant_tables;
  v_dish public.menu_items;
  v_feast public.feasts;
  v_option public.item_options;
  v_line jsonb;
  v_addon text;
  v_unit integer;
  v_qty integer;
  v_options text[];
  v_contents text[];
  v_blocked text;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal integer := 0;
  v_discount integer := 0;
  v_delivery integer := 0;
  v_delivery_settings jsonb;
  v_tax jsonb;
  v_rate numeric;
  v_included boolean;
  v_taxable integer;
  v_gst integer;
  v_total integer;
  v_pin text := p_order ->> 'pincode';
  v_paid boolean := false;
  v_coupon text := nullif(upper(btrim(p_order ->> 'coupon')), '');
  v_coupon_paise integer := 0;
  v_points integer := coalesce((p_order ->> 'points')::integer, 0);
  v_points_paise integer := 0;
  v_loyalty jsonb;
  v_customer uuid;
  v_whatsapp boolean := coalesce((p_order ->> 'whatsapp')::boolean, false);
begin
  if v_key is null then
    raise exception 'bad_request';
  end if;
  -- Two taps at once wait here, and the second finds the first one's order.
  perform pg_advisory_xact_lock(hashtextextended(v_key::text, 0));
  select * into v_order from public.orders where idempotency_key = v_key;
  if found then
    return jsonb_build_object('id', v_order.id, 'order_no', v_order.order_no,
      'token', v_order.tracking_token, 'total_paise', v_order.total_paise, 'created', false);
  end if;

  if not v_web and not exists (
    select 1 from public.staff where id = p_staff_id and is_active and role in ('owner', 'manager', 'cashier')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if v_web then
    if (select value from public.settings where key = 'ordering_paused') = 'true'::jsonb then
      raise exception 'ordering_paused';
    end if;
    if not public.is_open((select value from public.settings where key = 'opening_hours'), now()) then
      raise exception 'closed';
    end if;
    -- Online payment needs the restaurant's UPI ID.
    if v_type <> 'delivery' and v_method = 'upi' and not public.upi_ready() then
      raise exception 'upi_unavailable';
    end if;
    if v_name is null or v_phone is null then
      raise exception 'contact_required';
    end if;
  end if;

  if v_type = 'delivery' then
    -- Paid online unless cash was chosen and the owner allows it.
    if (p_order ->> 'payment_method') is distinct from 'shop' then
      v_method := 'upi';
    end if;
    v_delivery_settings := (select value from public.settings where key = 'delivery');
    if v_web and (jsonb_array_length(coalesce(v_delivery_settings -> 'pincodes', '[]')) = 0
        or not coalesce((v_delivery_settings ->> case when v_whatsapp then 'whatsapp' else 'website' end)::boolean, true)) then
      raise exception 'delivery_unavailable';
    end if;
    if v_delivery_settings is null or not coalesce(v_delivery_settings -> 'pincodes', '[]') ? coalesce(v_pin, '') then
      raise exception 'outside_delivery_area';
    end if;
    if v_method = 'shop' and not coalesce((v_delivery_settings ->> 'cash')::boolean, false) then
      raise exception 'cash_unavailable';
    end if;
    -- On the website the customer pays at once. On WhatsApp, staff can send the details.
    if v_web and v_method = 'upi' and not v_whatsapp and not public.upi_ready() then
      raise exception 'upi_unavailable';
    end if;
    v_delivery := coalesce((v_delivery_settings ->> 'charge_paise')::integer, 0);
  end if;

  if v_type = 'dine_in' then
    select * into v_table from public.restaurant_tables
      where code = p_order ->> 'table_code' and is_active;
    if not found then
      raise exception 'bad_table';
    end if;
  end if;

  if coalesce(jsonb_array_length(p_lines), 0) not between 1 and 40 then
    raise exception 'empty_order';
  end if;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_qty := (v_line ->> 'qty')::integer;
    if v_qty is null or v_qty not between 1 and 20 then
      raise exception 'bad_quantity';
    end if;
    v_options := '{}';
    v_contents := '{}';

    if v_line ->> 'type' = 'dish' then
      select m.* into v_dish from public.menu_items m
        join public.categories c on c.id = m.category_id
        where m.id = (v_line ->> 'id')::uuid and m.is_active and c.is_active
        for share of m;
      if not found then
        raise exception 'unavailable';
      end if;
      if v_dish.is_sold_out then
        raise exception 'sold_out' using detail = v_dish.name;
      end if;

      if v_line ->> 'sizeId' is not null then
        select * into v_option from public.item_options
          where id = (v_line ->> 'sizeId')::uuid and item_id = v_dish.id and kind = 'size' and is_available;
        if not found then
          raise exception 'unavailable' using detail = v_dish.name;
        end if;
        v_unit := v_option.price_paise;
        v_options := array[v_option.name];
      else
        v_unit := v_dish.price_paise;
        if exists (select 1 from public.item_options where item_id = v_dish.id and kind = 'size') then
          v_options := array['Full'];
        end if;
      end if;

      for v_addon in
        select distinct value from jsonb_array_elements_text(coalesce(v_line -> 'addonIds', '[]'))
      loop
        select * into v_option from public.item_options
          where id = v_addon::uuid and item_id = v_dish.id and kind = 'addon' and is_available;
        if not found then
          raise exception 'unavailable' using detail = v_dish.name;
        end if;
        v_unit := v_unit + v_option.price_paise;
        v_options := v_options || v_option.name;
      end loop;

      v_lines := v_lines || jsonb_build_object('dish', v_dish.id, 'name', v_dish.name,
        'options', v_options, 'contents', v_contents, 'unit', v_unit, 'qty', v_qty);

    elsif v_line ->> 'type' = 'feast' then
      select * into v_feast from public.feasts where id = (v_line ->> 'id')::uuid and is_active for share;
      if not found then
        raise exception 'unavailable';
      end if;
      select m.name into v_blocked from public.feast_items f
        join public.menu_items m on m.id = f.item_id
        where f.feast_id = v_feast.id and (m.is_sold_out or not m.is_active) limit 1;
      if v_feast.is_sold_out or v_blocked is not null then
        raise exception 'sold_out' using detail = v_feast.name;
      end if;
      select coalesce(array_agg(f.quantity || ' x ' || m.name order by f.sort_order), '{}')
        into v_contents
        from public.feast_items f join public.menu_items m on m.id = f.item_id
        where f.feast_id = v_feast.id;
      v_unit := v_feast.price_paise;
      v_lines := v_lines || jsonb_build_object('feast', v_feast.id, 'name', v_feast.name,
        'options', v_options, 'contents', v_contents, 'unit', v_unit, 'qty', v_qty);
    else
      raise exception 'bad_request';
    end if;
    v_subtotal := v_subtotal + v_unit * v_qty;
  end loop;

  if v_web and v_type = 'delivery'
     and v_subtotal < coalesce((v_delivery_settings ->> 'min_paise')::integer, 0) then
    raise exception 'delivery_minimum'
      using detail = trim_scale((v_delivery_settings ->> 'min_paise')::numeric / 100)::text;
  end if;

  if not v_web then
    v_discount := coalesce((p_order ->> 'discount_paise')::integer, 0);
    if v_discount < 0 or v_discount > v_subtotal then
      raise exception 'bad_discount';
    end if;
    v_paid := coalesce((p_order ->> 'paid')::boolean, false) and v_method = 'shop';
  end if;

  if v_coupon is not null then
    v_coupon_paise := public.coupon_discount(v_coupon, v_subtotal - v_discount, v_phone, true);
  end if;

  if v_points <> 0 then
    -- Points are used at the counter, after the phone is checked.
    if v_web or v_points < 0 then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    v_loyalty := (select value from public.settings where key = 'loyalty');
    if not coalesce((v_loyalty ->> 'enabled')::boolean, false) then
      raise exception 'points_off';
    end if;
    -- One order at a time for one number, so points cannot be used twice.
    perform pg_advisory_xact_lock(hashtextextended('points:' || coalesce(v_phone, ''), 0));
    select id into v_customer from public.customers where phone = v_phone;
    if v_points < coalesce((v_loyalty ->> 'min_points')::integer, 1)
       or v_points > coalesce((select sum(points) from public.loyalty_transactions where customer_id = v_customer), 0) then
      raise exception 'not_enough_points';
    end if;
    delete from public.phone_codes where phone = v_phone and verified_at > now() - interval '10 minutes';
    if not found then
      raise exception 'phone_not_verified';
    end if;
    v_points_paise := v_points * coalesce((v_loyalty ->> 'paise_per_point')::integer, 0);
    if v_points_paise > v_subtotal - v_discount - v_coupon_paise then
      raise exception 'too_many_points';
    end if;
  end if;

  v_tax := (select value from public.settings where key = 'gst');
  v_rate := coalesce((v_tax ->> 'rate_percent')::numeric, 0);
  v_included := coalesce((v_tax ->> 'prices_include_gst')::boolean, true);
  v_taxable := v_subtotal - v_discount - v_coupon_paise - v_points_paise + v_delivery;
  if v_included then
    v_gst := round(v_taxable * v_rate / (100 + v_rate));
    v_total := v_taxable;
  else
    v_gst := round(v_taxable * v_rate / 100);
    v_total := v_taxable + v_gst;
  end if;

  insert into public.orders (
    idempotency_key, source, type, status, payment_method, payment_status, paid_at, paid_by,
    table_id, table_name, customer_name, customer_phone, marketing_ok, note,
    subtotal_paise, discount_paise, delivery_paise, gst_rate_percent, gst_included, gst_paise,
    total_paise, created_by, coupon_code, coupon_paise, points_used, points_paise, via_whatsapp)
  values (
    v_key, case when v_web then 'web' else 'pos' end, v_type,
    case when v_method = 'upi' then 'payment_pending' else 'waiting' end::public.order_status,
    v_method, case when v_paid then 'paid' else 'unpaid' end::public.payment_status,
    case when v_paid then now() end, case when v_paid then p_staff_id end,
    v_table.id, v_table.name, v_name, v_phone,
    coalesce((p_order ->> 'marketing_ok')::boolean, false) and v_phone is not null,
    coalesce(btrim(p_order ->> 'note'), ''),
    v_subtotal, v_discount + v_coupon_paise + v_points_paise, v_delivery, v_rate, v_included, v_gst, v_total,
    p_staff_id, case when v_coupon_paise > 0 then v_coupon end, v_coupon_paise, v_points, v_points_paise,
    v_web and v_whatsapp)
  returning * into v_order;

  insert into public.order_items
    (order_id, dish_id, feast_id, name, options, contents, unit_paise, quantity, line_paise, sort_order)
  select v_order.id, (l ->> 'dish')::uuid, (l ->> 'feast')::uuid, l ->> 'name',
         array(select jsonb_array_elements_text(l -> 'options')),
         array(select jsonb_array_elements_text(l -> 'contents')),
         (l ->> 'unit')::integer, (l ->> 'qty')::integer,
         (l ->> 'unit')::integer * (l ->> 'qty')::integer, n
  from jsonb_array_elements(v_lines) with ordinality as t (l, n);

  if v_type = 'delivery' then
    insert into public.deliveries (order_id, address, pincode)
    values (v_order.id, p_order ->> 'address', v_pin);
  end if;

  insert into public.order_status_history (order_id, to_status, staff_id, staff_name)
  values (v_order.id, v_order.status, p_staff_id,
          (select full_name from public.staff where id = p_staff_id));

  if v_points > 0 then
    insert into public.loyalty_transactions (customer_id, order_id, points, kind)
    values (v_customer, v_order.id, -v_points, 'redeem');
  end if;

  if v_order.discount_paise > 0 then
    perform public.log_order_event(p_staff_id, 'discount_given', v_order.id,
      jsonb_build_object('order_no', v_order.order_no, 'discount_paise', v_order.discount_paise,
                         'subtotal_paise', v_subtotal));
  end if;
  if v_paid then
    perform public.log_order_event(p_staff_id, 'payment_received', v_order.id,
      jsonb_build_object('order_no', v_order.order_no, 'total_paise', v_total));
  end if;

  -- A counter order to be paid at the shop goes straight to the kitchen.
  if not v_web and v_method = 'shop' then
    update public.orders set status = 'accepted' where id = v_order.id;
    insert into public.order_status_history (order_id, from_status, to_status, staff_id, staff_name)
    values (v_order.id, 'waiting', 'accepted', p_staff_id,
            (select full_name from public.staff where id = p_staff_id));
  end if;

  return jsonb_build_object('id', v_order.id, 'order_no', v_order.order_no,
    'token', v_order.tracking_token, 'total_paise', v_order.total_paise, 'created', true);
end;
$$;
