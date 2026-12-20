import type { Metadata } from "next";
import Link from "next/link";

import { ToneHeading } from "@/components/admin/tone";
import { TONE } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { AllergyWarning } from "@/components/admin/allergy-warning";
import { CookTimer } from "@/components/admin/cook-timer";
import { Elapsed } from "@/components/admin/elapsed";
import { can } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { APP_LABELS, TYPE_LABELS, type DeliveryApp, type OrderType } from "@/lib/orders/status";
import { createClient } from "@/lib/supabase/server";
import { changeCookTime, cookOrder } from "./actions";

export const metadata: Metadata = { title: "Kitchen" };

/** What kitchen_orders() returns. No prices, and of the customer only an allergy. */
type KitchenOrder = {
  id: string;
  order_no: number;
  type: OrderType;
  table: string | null;
  status: "accepted" | "preparing" | "ready";
  note: string;
  allergy: string | null;
  app: DeliveryApp | null;
  app_ref: string | null;
  since: string;
  cook_minutes: number;
  /** When cooking started. */
  cooking_since: string | null;
  items: { name: string; options: string[]; contents: string[]; quantity: number }[];
};

const COLUMNS = [
  { status: "accepted", title: "New", tone: "critical", next: "preparing", label: "Start cooking" },
  { status: "preparing", title: "Preparing", tone: "warning", next: "ready", label: "Ready" },
  { status: "ready", title: "Ready", tone: "good", next: null, label: null },
] as const;

export default async function KitchenPage() {
  const staff = await requirePermission("viewKitchen");
  const supabase = await createClient();
  const [{ data, error }, unaccepted] = await Promise.all([
    supabase.rpc("kitchen_orders"),
    // Only for someone who can accept them: a cook is not shown orders until they are.
    can(staff.role, "manageOrders")
      ? supabase.from("orders").select("id", { count: "exact", head: true }).in("status", ["waiting", "payment_pending"])
      : null,
  ]);
  if (error || unaccepted?.error) throw new Error("The kitchen orders could not be read.");
  const orders = data as unknown as KitchenOrder[];
  const waiting = unaccepted?.count ?? 0;

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Kitchen</h1>
      {waiting ? (
        <Link href="/admin/orders" className={cn(TONE.critical, "tone-wash flex min-h-14 flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-tone p-3")}>
          <span className="font-bold">
            {waiting} {waiting === 1 ? "order is" : "orders are"} waiting to be accepted
          </span>
          <span className="font-semibold underline underline-offset-4">Open Orders</span>
        </Link>
      ) : null}
      {orders.length === 0 && !waiting ? (
        <p className="rounded-xl border border-dashed p-8 text-center font-semibold">
          No orders to cook. New ones appear here by themselves.
        </p>
      ) : null}
      <div className="grid items-start gap-4 md:grid-cols-3">
        {COLUMNS.map((column) => {
          const list = orders.filter((order) => order.status === column.status);
          return (
            <section key={column.status} aria-label={column.title} className="flex flex-col gap-3">
              <ToneHeading tone={column.tone} title={column.title} count={list.length} />
              {list.map((order) => (
                <article key={order.id} data-order={order.order_no} className={cn(TONE[column.tone], "flex flex-col gap-3 rounded-xl border-2 border-t-8 border-tone bg-card p-3")}>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-heading text-2xl font-extrabold">#{order.order_no}</h3>
                    <Elapsed since={order.since} />
                  </div>
                  <p className="text-lg font-bold break-words">
                    {order.app ? `${APP_LABELS[order.app]} · ${order.app_ref}` : (order.table ?? TYPE_LABELS[order.type])}
                  </p>
                  <ul className="flex flex-col gap-2 text-lg">
                    {order.items.map((item, i) => (
                      <li key={i}>
                        <span className="font-extrabold">{item.quantity} ×</span> {item.name}
                        {item.options.length ? <span className="font-semibold"> ({item.options.join(", ")})</span> : null}
                        {item.contents.length ? (
                          <span className="block text-sm text-muted-foreground">Each: {item.contents.join(", ")}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  <AllergyWarning allergy={order.allergy} />
                  {order.note ? <p className="rounded-lg bg-accent/40 p-2 text-lg font-bold">Note: {order.note}</p> : null}
                  {order.status === "preparing" && order.cooking_since ? (
                    <CookTimer since={order.cooking_since} minutes={order.cook_minutes} className="text-2xl" />
                  ) : null}
                  {order.status !== "ready" ? (
                    <ActionForm action={changeCookTime} aria-label={`Cooking time for order ${order.order_no}`} className="flex flex-col gap-1">
                      <input type="hidden" name="id" value={order.id} />
                      <div className="flex items-center gap-2">
                        <SubmitButton
                          name="by"
                          value="-5"
                          variant="outline"
                          className="h-12 flex-1 text-base"
                          pendingText="…"
                          {...(order.cook_minutes <= 5 ? { disabled: true } : {})}
                        >
                          −5 min
                        </SubmitButton>
                        <p className="min-w-24 text-center leading-tight">
                          <span className="block text-xl font-extrabold tabular-nums">{order.cook_minutes} min</span>
                          <span className="text-xs text-muted-foreground">Cooking time</span>
                        </p>
                        <SubmitButton name="by" value="5" variant="outline" className="h-12 flex-1 text-base" pendingText="…">
                          +5 min
                        </SubmitButton>
                      </div>
                      <FormMessage />
                    </ActionForm>
                  ) : null}
                  {column.next ? (
                    <ActionForm key={column.status} action={cookOrder} className="flex flex-col gap-1">
                      <input type="hidden" name="id" value={order.id} />
                      <input type="hidden" name="to" value={column.next} />
                      <SubmitButton className="h-16 w-full text-lg" pendingText="Working…">
                        {column.label}
                      </SubmitButton>
                      <FormMessage />
                    </ActionForm>
                  ) : null}
                </article>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
