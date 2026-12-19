import { Navigation, Phone } from "lucide-react";
import type { Metadata } from "next";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { CookTimer } from "@/components/admin/cook-timer";
import { Elapsed } from "@/components/admin/elapsed";
import { ToneHeading } from "@/components/admin/tone";
import { buttonVariants } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/session";
import { directionsLink, formatKm } from "@/lib/delivery";
import { formatPaise } from "@/lib/money";
import type { OrderStatus } from "@/lib/orders/status";
import { createClient } from "@/lib/supabase/server";
import { TONE } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { moveDelivery } from "./actions";

export const metadata: Metadata = { title: "Deliveries" };

/** What rider_orders() returns. The customer is left out until the delivery is the rider's. */
type Delivery = {
  id: string;
  order_no: number;
  status: Extract<OrderStatus, "accepted" | "preparing" | "ready" | "out_for_delivery">;
  cash: boolean;
  due_paise: number;
  address: string;
  pincode: string | null;
  lat: number | null;
  lng: number | null;
  distance_m: number | null;
  mine: boolean;
  rider: string | null;
  name: string | null;
  phone: string | null;
  note: string;
  since: string;
  cook_minutes: number;
  cooking_since: string | null;
  items: { name: string; options: string[]; quantity: number }[];
};

type Board = { orders: Delivery[]; delivered_today: number; cash_today_paise: number };

/** Big enough to tap on a phone, at a kerb. */
const LINK_BUTTON = cn(buttonVariants({ variant: "outline" }), "h-12 flex-1 gap-2 text-base");

export default async function DeliveriesPage() {
  const staff = await requirePermission("viewDeliveries");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rider_orders");
  if (error) throw new Error("The deliveries could not be read.");
  const board = data as unknown as Board;
  const rider = staff.role === "rider";

  // Sent out by the counter with no rider named: a rider still has to take it.
  const toPickUp = (order: Delivery) =>
    order.status === "ready" || (rider && order.status === "out_for_delivery" && !order.mine && !order.rider);
  // What needs the rider soonest comes first, on top on a phone.
  const columns = [
    {
      title: "On the way",
      tone: "blue" as const,
      list: board.orders.filter((order) => order.status === "out_for_delivery" && !toPickUp(order)),
    },
    { title: "Ready to pick up", tone: "good" as const, list: board.orders.filter(toPickUp) },
    {
      title: "Being cooked",
      tone: "warning" as const,
      list: board.orders.filter((order) => order.status === "accepted" || order.status === "preparing"),
    },
  ];

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Deliveries</h1>
      {rider ? (
        <p data-testid="my-day" className="rounded-xl border p-3 font-semibold">
          Delivered today: {board.delivered_today}. Cash to hand in at the counter: {formatPaise(board.cash_today_paise)}.
        </p>
      ) : null}
      {board.orders.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center font-semibold">
          No deliveries right now. New ones appear here by themselves.
        </p>
      ) : null}
      <div className="grid items-start gap-4 md:grid-cols-3">
        {columns.map(({ title, tone, list }) => (
          <section key={title} aria-label={title} className="flex min-w-0 flex-col gap-3">
            <ToneHeading tone={tone} title={title} count={list.length} />
            {list.map((order) => (
              <DeliveryCard
                key={order.id}
                order={order}
                tone={TONE[tone]}
                step={toPickUp(order) ? "out_for_delivery" : order.status === "out_for_delivery" ? "completed" : null}
                showRider={!rider}
              />
            ))}
          </section>
        ))}
      </div>
    </>
  );
}

function DeliveryCard({
  order,
  tone,
  step,
  showRider,
}: {
  order: Delivery;
  tone: string;
  step: "out_for_delivery" | "completed" | null;
  showRider: boolean;
}) {
  const address = [order.address, order.pincode].filter(Boolean).join(", ");
  // Orders typed in by staff have no spot on the map, so the address is searched.
  const directions =
    order.lat !== null && order.lng !== null
      ? directionsLink({ lat: order.lat, lng: order.lng })
      : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
  const due = order.due_paise;
  // Money not yet in, and not to be taken at the door.
  const blocked = step === "completed" && due > 0 && !order.cash;

  return (
    <article data-order={order.order_no} className={cn(tone, "flex flex-col gap-3 rounded-xl border-2 border-t-8 border-tone bg-card p-3")}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-heading text-2xl font-extrabold">#{order.order_no}</h3>
        <Elapsed since={order.since} />
      </div>

      <div>
        <p className="text-lg font-bold break-words">{address}</p>
        {order.distance_m !== null ? <p className="text-sm font-semibold">{formatKm(order.distance_m)} away</p> : null}
        {order.name ? <p className="break-words">{order.name}</p> : null}
        {showRider ? (
          <p className="text-sm font-semibold">{order.rider ? `Rider: ${order.rider}` : "No rider yet"}</p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <a href={directions} target="_blank" rel="noreferrer" className={LINK_BUTTON}>
          <Navigation aria-hidden="true" />
          Directions
        </a>
        {order.phone ? (
          <a href={`tel:${order.phone}`} className={LINK_BUTTON}>
            <Phone aria-hidden="true" />
            Call
          </a>
        ) : null}
      </div>

      <ul className="flex flex-col gap-1">
        {order.items.map((item, i) => (
          <li key={i}>
            <span className="font-extrabold">{item.quantity} ×</span> {item.name}
            {item.options.length ? <span className="text-muted-foreground"> ({item.options.join(", ")})</span> : null}
          </li>
        ))}
      </ul>
      {order.note ? <p className="rounded-lg bg-accent/40 p-2 font-bold break-words">Note: {order.note}</p> : null}
      {/* So the rider knows when to be back. */}
      {order.status === "preparing" && order.cooking_since ? (
        <CookTimer since={order.cooking_since} minutes={order.cook_minutes} className="text-lg" />
      ) : null}

      <p className={cn(due > 0 && "tone-critical tone-wash", "rounded-lg border p-2 text-lg font-extrabold")}>
        {due <= 0
          ? "Paid. Collect nothing."
          : order.cash
            ? `Collect ${formatPaise(due)} in cash.`
            : `Not paid yet: ${formatPaise(due)}. Ask the restaurant.`}
      </p>

      {step && !blocked ? (
        <ActionForm key={order.status} action={moveDelivery} className="flex flex-col gap-1">
          <input type="hidden" name="id" value={order.id} />
          <input type="hidden" name="to" value={step} />
          <SubmitButton className="h-16 w-full text-lg whitespace-normal" pendingText="Working…">
            {step === "out_for_delivery" ? "Picked up" : due > 0 ? `Delivered, ${formatPaise(due)} collected` : "Delivered"}
          </SubmitButton>
          <FormMessage />
        </ActionForm>
      ) : null}
    </article>
  );
}
