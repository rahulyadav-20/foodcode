import { openBill, partPayment, refund } from "@/app/admin/(panel)/orders/actions";
import { Button } from "@/components/ui/button";
import { formatPaise, paiseToInput } from "@/lib/money";
import { APP_LABELS } from "@/lib/orders/status";
import { formatClock } from "@/lib/orders/time";
import { newKey } from "@/lib/new-key";
import { PAY_LABELS, PAYMENT_REMINDER_MINUTES, type PayMethod } from "@/lib/payments";
import { ActionForm, FormMessage, SubmitButton } from "./action-form";
import { ConfirmAction } from "./confirm-action";
import { SelectField, TextField } from "./fields";
import { Overdue } from "./overdue";
import type { AdminOrder } from "./order-card";

const methods = (Object.entries(PAY_LABELS) as [PayMethod, string][]).map(([value, label]) => (
  <option key={value} value={value}>
    {label}
  </option>
));

/** What has been paid, and what is left to pay or to give back. */
export function moneyOf(order: AdminOrder) {
  const paid = order.payments.reduce((sum, row) => sum + row.amount_paise, 0);
  const back = order.refunds.reduce((sum, row) => sum + row.amount_paise, 0);
  const stopped = order.status === "rejected" || order.status === "cancelled";
  // The app holds its customer's money, so there is none here to give back.
  const held = order.app ? 0 : paid - back;
  return { paid, back, held, due: order.total_paise - paid, stopped, unpaid: order.payment_status === "unpaid" };
}

/** What has been paid and given back, and what the customer says. Always in view. */
export function OrderMoney({ order }: { order: AdminOrder }) {
  const { held, stopped, unpaid } = moneyOf(order);
  const waiting = unpaid && !stopped && order.payment_method === "upi";
  if (!waiting && !order.payments.length && !order.refunds.length) return null;

  return (
    <div className="flex flex-col gap-2">
      {waiting ? (
        <div className="flex flex-col gap-1 rounded-lg border border-primary/40 p-2 text-sm">
          {order.utr ? (
            <p>
              The customer says they paid. UTR <span className="font-bold whitespace-nowrap">{order.utr}</span>. Check your UPI app
              before pressing Payment received.
              {order.proof_path ? (
                <>
                  {" "}
                  <a className="font-semibold underline" href={`/admin/orders/${order.id}/proof`} target="_blank" rel="noreferrer">
                    See screenshot
                  </a>
                </>
              ) : null}
            </p>
          ) : (
            <p>Waiting for the customer to pay by UPI.</p>
          )}
          <Overdue since={order.created_at} minutes={PAYMENT_REMINDER_MINUTES}>
            Over {PAYMENT_REMINDER_MINUTES} minutes without a confirmed payment. Check your UPI app, or reject the order.
          </Overdue>
        </div>
      ) : null}

      {order.payments.length || order.refunds.length ? (
        <ul aria-label="Money" className="text-sm">
          {order.payments.map((row) => (
            <li key={row.id}>
              Paid {formatPaise(row.amount_paise)} {row.method === "app" ? `through ${APP_LABELS[order.app!]}` : `by ${PAY_LABELS[row.method]}`} at{" "}
              {formatClock(row.received_at)}
              {row.utr ? ` · UTR ${row.utr}` : ""}
            </li>
          ))}
          {order.refunds.map((row) => (
            <li key={row.id} className="font-semibold">
              Refunded {formatPaise(row.amount_paise)} by {PAY_LABELS[row.method]}: {row.reason}
            </li>
          ))}
        </ul>
      ) : null}
      {stopped && held > 0 ? (
        <p className="text-sm font-semibold text-destructive">
          {formatPaise(held)} was paid for this order. Give it back and record the refund.
        </p>
      ) : null}

    </div>
  );
}

export function BillButton({ order }: { order: AdminOrder }) {
  // The app gives its own customer the bill.
  if (order.app || (moneyOf(order).stopped && !order.invoices)) return null;
  return (
    <form action={openBill}>
      <input type="hidden" name="id" value={order.id} />
      <Button type="submit" variant="outline">
        Bill
      </Button>
    </form>
  );
}

/** Giving money back, and taking it in parts. */
export function MoneyActions({ order }: { order: AdminOrder }) {
  const { paid, back, held, due, stopped, unpaid } = moneyOf(order);
  return (
    <>
      {held > 0 ? (
        <ConfirmAction
          key={`${paid}:${back}`}
          action={refund}
          fields={{ id: order.id, key: newKey() }}
          label="Refund"
          title={`Refund for order #${order.order_no}`}
          description="First send the money back yourself, then write it down here."
          triggerVariant="outline"
        >
          <SelectField label="Given back by" name="method" defaultValue={order.payments[0]?.method === "upi" ? "upi" : "cash"}>
            {methods}
          </SelectField>
          <TextField label="Amount in ₹" name="amount" inputMode="decimal" defaultValue={paiseToInput(held)} required />
          <TextField label="UPI reference (optional)" name="reference" maxLength={60} />
          <TextField label="Why" name="reason" maxLength={200} required />
        </ConfirmAction>
      ) : null}
      {unpaid && !stopped && due > 0 ? (
        <details key={due} className="w-full">
          <summary className="min-h-10 cursor-pointer py-2 text-sm font-semibold underline">Split or pay another way</summary>
          <ActionForm action={partPayment} aria-label="Part payment" className="grid gap-2 pt-1 @md:grid-cols-3 @md:items-end">
            <input type="hidden" name="id" value={order.id} />
            <SelectField label="Paid by" name="method">
              {methods}
            </SelectField>
            <TextField label="Amount received in ₹" name="amount" inputMode="decimal" defaultValue={paiseToInput(due)} required />
            <TextField label="UTR, if UPI" name="utr" inputMode="numeric" maxLength={14} />
            <SubmitButton variant="outline" className="justify-self-start" pendingText="Working…">
              Record this part
            </SubmitButton>
            <FormMessage className="@md:col-span-3" />
          </ActionForm>
        </details>
      ) : null}
    </>
  );
}
