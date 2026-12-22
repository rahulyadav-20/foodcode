import { MessageCircle, Navigation, Phone } from "lucide-react";
import Link from "next/link";

import { assignRider, assignRiderLogin, moveOrder, takePayment } from "@/app/admin/(panel)/orders/actions";
import { ArtIcon } from "@/components/admin/art-icon";
import { PayoutLines } from "@/components/admin/payout-lines";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { payoutFrom } from "@/lib/app-payout";
import { directionsLink, formatKm } from "@/lib/delivery";
import { formatPaise } from "@/lib/money";
import { APP_LABELS, isFinal, STATUS_LABELS, TYPE_LABELS, type DeliveryApp, type OrderStatus, type OrderType } from "@/lib/orders/status";
import { formatClock } from "@/lib/orders/time";
import { riderMessage, staffReply, whatsappLink } from "@/lib/orders/whatsapp";
import { TONE, type Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { AllergyWarning } from "./allergy-warning";
import { ActionForm, FormMessage, SubmitButton } from "./action-form";
import { ConfirmAction } from "./confirm-action";
import { CookTimer } from "./cook-timer";
import { SelectField, TextField } from "./fields";
import { ToneBadge } from "./tone";
import { BillButton, MoneyActions, moneyOf, OrderMoney } from "./order-money";

type Delivery = {
  address: string;
  /** Only on orders from before delivery went by distance. */
  pincode: string | null;
  lat: number | null;
  lng: number | null;
  distance_m: number | null;
  /** Set for a rider with a login. A typed-in rider has only a name and number. */
  rider_id: string | null;
  rider_name: string | null;
  rider_phone: string | null;
};

/** The riders with a login, to choose from. */
export type Rider = { id: string; full_name: string };

export type AdminOrder = {
  id: string;
  order_no: number;
  source: string;
  /** Set for an order typed in from a delivery app, with its number there. */
  app: DeliveryApp | null;
  app_ref: string | null;
  /** What that app pays for it, if its rates were set. */
  app_payout: unknown;
  type: OrderType;
  status: OrderStatus;
  payment_status: "unpaid" | "paid";
  payment_method: "shop" | "upi";
  via_whatsapp: boolean;
  utr: string | null;
  proof_path: string | null;
  delivery_paise: number;
  payments: { id: string; method: "cash" | "upi" | "app"; amount_paise: number; utr: string | null; received_at: string }[];
  refunds: { id: string; method: "cash" | "upi"; amount_paise: number; reason: string }[];
  invoices: { id: string } | null;
  table_name: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  note: string;
  subtotal_paise: number;
  total_paise: number;
  discount_paise: number;
  reason: string | null;
  stock_used: boolean;
  created_at: string;
  cook_minutes: number;
  cooking_started_at: string | null;
  /** Billed at the counter with no kitchen ticket. */
  no_kot: boolean;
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

/** Red needs someone now, amber is being made, green is ready to go. */
const STATUS_TONE: Record<OrderStatus, Tone> = {
  payment_pending: "critical",
  waiting: "critical",
  accepted: "warning",
  preparing: "warning",
  ready: "good",
  out_for_delivery: "good",
  completed: "quiet",
  rejected: "quiet",
  cancelled: "quiet",
};

const KINDS = {
  dine_in: "chair",
  takeaway: "bags",
  delivery: "scooter",
} as const;

export function OrderCard({ order, riders, allergy }: { order: AdminOrder; riders: Rider[]; allergy?: string | null }) {
  const step = nextStep(order);
  const open = !isFinal(order.status);
  const unpaid = order.payment_status === "unpaid";
  const isNew = order.status === "waiting" || order.status === "payment_pending";
  const stop = isNew ? ("rejected" as const) : ("cancelled" as const);
  const delivery = order.deliveries;
  const tone = STATUS_TONE[order.status];
  const app = order.app ? APP_LABELS[order.app] : null;
  const payout = payoutFrom(order.app_payout);
  const { held, due, stopped } = moneyOf(order);
  const directions =
    delivery && delivery.lat !== null && delivery.lng !== null ? directionsLink({ lat: delivery.lat, lng: delivery.lng }) : null;
  const hasMore = open || held > 0 || (unpaid && !stopped && due > 0);

  return (
    <Card data-order={order.order_no} className={cn(TONE[tone], "border-t-4 border-tone", isNew && "ring-2 ring-tone")}>
      <CardContent className="@container flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="font-heading text-lg font-extrabold">#{order.order_no}</h3>
          <p className="flex items-center gap-1.5 self-center font-semibold">
            <ArtIcon art={KINDS[order.type]} size={24} />
            {[TYPE_LABELS[order.type], order.table_name].filter(Boolean).join(" · ")}
          </p>
          <p className="text-sm text-muted-foreground">
            {formatClock(order.created_at)} · {app ?? (order.via_whatsapp ? "WhatsApp" : order.source === "web" ? "Website" : "Counter")}
            {order.no_kot ? " · Bill only, no KOT" : ""}
          </p>
          <span className="ml-auto flex gap-1">
            <ToneBadge tone={tone}>{STATUS_LABELS[order.status]}</ToneBadge>
            <ToneBadge tone={unpaid ? "critical" : "good"}>{unpaid ? "Not paid" : "Paid"}</ToneBadge>
          </span>
        </div>

        {/* What the rider asks for at the counter. */}
        {app ? (
          <p className="rounded-lg bg-muted px-2 py-1 font-bold break-words">
            {app} order {order.app_ref}
          </p>
        ) : null}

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
                  aria-label="Reply on WhatsApp"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 underline"
                  href={whatsappLink(order.customer_phone, staffReply(order.status, order.order_no, order.reason))}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle aria-hidden="true" className="size-4 @max-sm:size-5" />
                  {/* Only the picture on a narrow card, so it stays on the name's line. */}
                  <span className="@max-sm:sr-only">WhatsApp</span>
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
        <AllergyWarning allergy={allergy} />
        {order.note ? <p className="rounded-lg bg-accent/30 p-2 font-semibold">Note: {order.note}</p> : null}
        {order.status === "accepted" ? <p className="text-sm font-semibold">Cooking time: {order.cook_minutes} min</p> : null}
        {order.status === "preparing" && order.cooking_started_at ? (
          <CookTimer since={order.cooking_started_at} minutes={order.cook_minutes} />
        ) : null}
        <p className="flex justify-between border-t pt-2 text-base font-bold">
          <span>
            Total
            {order.discount_paise ? (
              <span className="font-normal text-muted-foreground"> after {formatPaise(order.discount_paise)} discount</span>
            ) : null}
          </span>
          <span className="tabular-nums">{formatPaise(order.total_paise)}</span>
        </p>
        {app && order.total_paise !== order.subtotal_paise ? (
          <p className="text-sm">
            At menu prices: {formatPaise(order.subtotal_paise)}. {app} price used above.
          </p>
        ) : null}
        {payout ? (
          <details className="rounded-lg bg-muted px-2">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-bold">
              <span>You get</span>
              <span className="tabular-nums">{formatPaise(payout.payout)}</span>
            </summary>
            {/* The total is already in the line that opens this. */}
            <div className="border-t py-2">
              <PayoutLines payout={payout} total={false} />
            </div>
          </details>
        ) : app && !stopped ? (
          <p className="text-sm text-muted-foreground">{app}’s rates were not set, so your share is not known.</p>
        ) : null}
        {order.delivery_paise ? <p className="text-sm">Includes {formatPaise(order.delivery_paise)} delivery charge.</p> : null}
        {order.reason ? <p className="text-sm">Reason: {order.reason}</p> : null}

        {delivery ? (
          <div className="flex flex-col gap-2 rounded-lg border p-2">
            <p className="text-sm">
              Deliver to: {[delivery.address, delivery.pincode].filter(Boolean).join(", ")}
            </p>
            {directions ? (
              <p className="flex flex-wrap items-center gap-x-3 text-sm">
                {delivery.distance_m !== null ? <span className="font-semibold">{formatKm(delivery.distance_m)} away</span> : null}
                <a
                  className="inline-flex min-h-10 items-center gap-1 font-semibold underline"
                  href={directions}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Navigation aria-hidden="true" className="size-4" />
                  Directions
                </a>
              </p>
            ) : null}
            {delivery.rider_name ? (
              <p className="text-sm font-semibold">
                Rider: {delivery.rider_name}
                {delivery.rider_phone ? ` (${delivery.rider_phone})` : null}
              </p>
            ) : null}
            {open && delivery.rider_phone ? (
              <a
                className="inline-flex min-h-11 items-center gap-2 self-start rounded-lg border px-3 text-sm font-semibold"
                href={whatsappLink(
                  delivery.rider_phone,
                  riderMessage({
                    orderNo: order.order_no,
                    customer: [order.customer_name, order.customer_phone].filter(Boolean).join(", "),
                    address: [delivery.address, delivery.pincode].filter(Boolean).join(", "),
                    directions,
                    duePaise: due,
                    cash: order.payment_method === "shop",
                  }),
                )}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle aria-hidden="true" className="size-4" />
                Send to rider on WhatsApp
              </a>
            ) : null}
            {open ? (
              <details>
                <summary className="min-h-10 cursor-pointer py-2 text-sm font-semibold underline">
                  {delivery.rider_name ? "Change rider" : "Assign a rider"}
                </summary>
                <div className="flex flex-col gap-3">
                  {riders.length ? (
                    <ActionForm action={assignRiderLogin} className="grid gap-2 @lg:grid-cols-[1fr_auto] @lg:items-end">
                      <input type="hidden" name="id" value={order.id} />
                      {/* The list alone starts afresh on the saved rider, so the message stays. */}
                      <SelectField
                        key={delivery.rider_id ?? ""}
                        label="Rider with a login"
                        name="riderId"
                        defaultValue={delivery.rider_id ?? ""}
                      >
                        <option value="">Any rider: first to pick it up</option>
                        {riders.map((rider) => (
                          <option key={rider.id} value={rider.id}>
                            {rider.full_name}
                          </option>
                        ))}
                      </SelectField>
                      <SubmitButton variant="outline">Save rider</SubmitButton>
                      <FormMessage className="@lg:col-span-2" />
                    </ActionForm>
                  ) : null}
                  <ActionForm action={assignRider} className="grid gap-2 @lg:grid-cols-[1fr_1fr_auto] @lg:items-end">
                    <input type="hidden" name="id" value={order.id} />
                    <TextField
                      label={riders.length ? "Or someone else" : "Rider name"}
                      name="riderName"
                      maxLength={60}
                      defaultValue={delivery.rider_id ? "" : (delivery.rider_name ?? "")}
                    />
                    <TextField label="Rider mobile" name="riderPhone" type="tel" maxLength={20} defaultValue={delivery.rider_phone ?? ""} />
                    <SubmitButton variant="outline">Assign rider</SubmitButton>
                    <FormMessage className="@lg:col-span-3" />
                  </ActionForm>
                </div>
              </details>
            ) : null}
          </div>
        ) : null}

        <OrderMoney order={order} />
        <div className="flex flex-wrap items-start gap-2">
          {open ? (
            // A new status starts these buttons afresh, with no old message.
            <div key={`${order.status}:${order.payment_status}`} className="contents">
              {step ? (
                <ActionForm action={moveOrder}>
                  <input type="hidden" name="id" value={order.id} />
                  <input type="hidden" name="to" value={step.to} />
                  <SubmitButton pendingText="Working…">{step.label}</SubmitButton>
                  <FormMessage />
                </ActionForm>
              ) : null}
              {unpaid ? (
                <ActionForm action={takePayment}>
                  <input type="hidden" name="id" value={order.id} />
                  <SubmitButton variant={step ? "outline" : "default"} pendingText="Working…">
                    Payment received
                  </SubmitButton>
                  <FormMessage />
                </ActionForm>
              ) : null}
            </div>
          ) : null}
          <BillButton order={order} />
          {!order.no_kot && !app && !isNew && !stopped ? (
            <Link href={`/admin/orders/${order.id}/kot`} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline" })}>
              KOT
            </Link>
          ) : null}
          {hasMore ? (
            // Open from the start when money has to be given back.
            <details className="ml-auto open:ml-0 open:basis-full" open={stopped && held > 0}>
              <summary className="flex min-h-10 cursor-pointer items-center justify-end px-2 text-sm font-semibold underline">
                More
              </summary>
              <div className="flex flex-wrap items-start gap-2 pt-2">
                {open ? (
                    <ConfirmAction
                      action={moveOrder}
                      fields={{ id: order.id, to: stop }}
                      label={isNew ? "Reject" : "Cancel order"}
                      title={`${isNew ? "Reject" : "Cancel"} order #${order.order_no}?`}
                      description={
                        app ? `Cancel it in the ${app} app too.` : "The customer will see your reason on their tracking page."
                      }
                      triggerVariant="outline"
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
                ) : null}
                <MoneyActions order={order} />
              </div>
            </details>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
