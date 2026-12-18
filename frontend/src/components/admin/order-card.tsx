import { MessageCircle, Phone } from "lucide-react";

import { assignRider, moveOrder, takePayment } from "@/app/admin/(panel)/orders/actions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatPaise } from "@/lib/money";
import { isFinal, STATUS_LABELS, TYPE_LABELS, type OrderStatus, type OrderType } from "@/lib/orders/status";
import { formatClock } from "@/lib/orders/time";
import { staffReply, whatsappLink } from "@/lib/orders/whatsapp";
import { ActionForm, FormMessage, SubmitButton } from "./action-form";
import { ConfirmAction } from "./confirm-action";
import { TextField } from "./fields";

type Delivery = { address: string; pincode: string; rider_name: string | null; rider_phone: string | null };

export type AdminOrder = {
  id: string;
  order_no: number;
  source: string;
  type: OrderType;
  status: OrderStatus;
  payment_status: "unpaid" | "paid";
  payment_method: "shop" | "upi";
  table_name: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  note: string;
  total_paise: number;
  discount_paise: number;
  reason: string | null;
  stock_used: boolean;
  created_at: string;
  order_items: { id: string; name: string; options: string[]; quantity: number; line_paise: number }[];
  deliveries: Delivery | null;
};

/** The usual next step from each status. */
function nextStep(order: AdminOrder): { to: OrderStatus; label: string } | null {
  switch (order.status) {
    case "waiting":
      return { to: "accepted", label: "Accept" };
    case "payment_pending":
      return order.payment_status === "paid" ? { to: "accepted", label: "Accept" } : null;
    case "accepted":
      return { to: "preparing", label: "Start cooking" };
    case "preparing":
      return { to: "ready", label: "Mark ready" };
    case "ready":
      if (order.type === "delivery") return { to: "out_for_delivery", label: "Out for delivery" };
      return order.payment_status === "paid" ? { to: "completed", label: "Complete" } : null;
    case "out_for_delivery":
      return order.payment_status === "paid" ? { to: "completed", label: "Delivered" } : null;
    default:
      return null;
  }
}

export function OrderCard({ order }: { order: AdminOrder }) {
  const step = nextStep(order);
  const open = !isFinal(order.status);
  const unpaid = order.payment_status === "unpaid";
  const isNew = order.status === "waiting" || order.status === "payment_pending";
  const stop = isNew ? ("rejected" as const) : ("cancelled" as const);
  const delivery = order.deliveries;

  return (
    <Card data-order={order.order_no} className={isNew ? "ring-2 ring-primary" : undefined}>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="font-heading text-lg font-extrabold">#{order.order_no}</h3>
          <p className="font-semibold">{[TYPE_LABELS[order.type], order.table_name].filter(Boolean).join(" · ")}</p>
          <p className="text-sm text-muted-foreground">
            {formatClock(order.created_at)} · {order.source === "web" ? "Website" : "Counter"}
          </p>
          <span className="ml-auto flex gap-1">
            <Badge variant={isNew ? "default" : "secondary"}>{STATUS_LABELS[order.status]}</Badge>
            <Badge variant={unpaid ? "destructive" : "outline"}>{unpaid ? "Not paid" : "Paid"}</Badge>
          </span>
        </div>

        {order.customer_name || order.customer_phone ? (
          <p className="flex flex-wrap items-center gap-x-3">
            <span className="font-semibold">{order.customer_name}</span>
            {order.customer_phone ? (
              <>
                <a className="inline-flex min-h-11 items-center gap-1 underline" href={`tel:${order.customer_phone}`}>
                  <Phone aria-hidden="true" className="size-4" />
                  {order.customer_phone}
                </a>
                <a
                  className="inline-flex min-h-11 items-center gap-1 underline"
                  href={whatsappLink(order.customer_phone, staffReply(order.status, order.order_no, order.reason))}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle aria-hidden="true" className="size-4" />
                  Reply on WhatsApp
                </a>
              </>
            ) : null}
          </p>
        ) : null}

        <ul className="divide-y">
          {order.order_items.map((item) => (
            <li key={item.id} className="flex justify-between gap-3 py-1">
              <span className="min-w-0">
                <span className="font-bold">{item.quantity} ×</span> {item.name}
                {item.options.length ? <span className="text-muted-foreground"> ({item.options.join(", ")})</span> : null}
              </span>
              <span className="shrink-0 tabular-nums">{formatPaise(item.line_paise)}</span>
            </li>
          ))}
        </ul>
        {order.note ? <p className="rounded-lg bg-accent/30 p-2 font-semibold">Note: {order.note}</p> : null}
        <p className="flex justify-between border-t pt-2 text-base font-bold">
          <span>
            Total
            {order.discount_paise ? (
              <span className="font-normal text-muted-foreground"> after {formatPaise(order.discount_paise)} discount</span>
            ) : null}
          </span>
          <span className="tabular-nums">{formatPaise(order.total_paise)}</span>
        </p>
        {order.reason ? <p className="text-sm">Reason: {order.reason}</p> : null}
        {order.status === "cancelled" && !unpaid ? (
          <p className="text-sm font-semibold text-destructive">
            This order was paid. Give the money back and note it in your books.
          </p>
        ) : null}

        {delivery ? (
          <div className="flex flex-col gap-2 rounded-lg border p-2">
            <p className="text-sm">
              Deliver to: {delivery.address}, {delivery.pincode}
            </p>
            {delivery.rider_name ? (
              <p className="text-sm font-semibold">
                Rider: {delivery.rider_name} ({delivery.rider_phone})
              </p>
            ) : null}
            {open ? (
              <ActionForm action={assignRider} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <input type="hidden" name="id" value={order.id} />
                <TextField label="Rider name" name="riderName" maxLength={60} defaultValue={delivery.rider_name ?? ""} />
                <TextField label="Rider mobile" name="riderPhone" type="tel" maxLength={20} defaultValue={delivery.rider_phone ?? ""} />
                <SubmitButton variant="outline">Assign rider</SubmitButton>
                <FormMessage className="sm:col-span-3" />
              </ActionForm>
            ) : null}
          </div>
        ) : null}

        {open ? (
          // A new status starts these buttons afresh, with no old message.
          <div key={`${order.status}:${order.payment_status}`} className="flex flex-wrap items-start gap-2">
            {step ? (
              <ActionForm action={moveOrder}>
                <input type="hidden" name="id" value={order.id} />
                <input type="hidden" name="to" value={step.to} />
                <SubmitButton pendingText="Working…">{step.label}</SubmitButton>
                <FormMessage />
              </ActionForm>
            ) : null}
            {unpaid && order.payment_method === "shop" ? (
              <ActionForm action={takePayment}>
                <input type="hidden" name="id" value={order.id} />
                <SubmitButton variant={step ? "outline" : "default"} pendingText="Working…">
                  Payment received
                </SubmitButton>
                <FormMessage />
              </ActionForm>
            ) : null}
            <span className="ml-auto">
              <ConfirmAction
                action={moveOrder}
                fields={{ id: order.id, to: stop }}
                label={isNew ? "Reject" : "Cancel order"}
                title={`${isNew ? "Reject" : "Cancel"} order #${order.order_no}?`}
                description="The customer will see your reason on their tracking page."
                triggerVariant="ghost"
              >
                <TextField label="Reason" name="reason" maxLength={200} required />
                {order.stock_used && !isNew ? (
                  <fieldset className="flex flex-col gap-1 text-sm">
                    <legend className="mb-1 font-medium">The ingredients for this order</legend>
                    {[
                      ["return", "Put them back in stock"],
                      ["waste", "They were used up or thrown away"],
                    ].map(([value, label]) => (
                      <label key={value} className="flex min-h-10 items-center gap-2">
                        <input type="radio" name="stock" value={value} required className="size-5 accent-primary" />
                        {label}
                      </label>
                    ))}
                  </fieldset>
                ) : null}
              </ConfirmAction>
            </span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
