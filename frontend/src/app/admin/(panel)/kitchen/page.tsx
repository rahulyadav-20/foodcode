import type { Metadata } from "next";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { Elapsed } from "@/components/admin/elapsed";
import { requirePermission } from "@/lib/auth/session";
import { TYPE_LABELS, type OrderType } from "@/lib/orders/status";
import { createClient } from "@/lib/supabase/server";
import { cookOrder } from "./actions";

export const metadata: Metadata = { title: "Kitchen" };

/** What kitchen_orders() returns. There are no prices or customers in it. */
type KitchenOrder = {
  id: string;
  order_no: number;
  type: OrderType;
  table: string | null;
  status: "accepted" | "preparing" | "ready";
  note: string;
  since: string;
  items: { name: string; options: string[]; contents: string[]; quantity: number }[];
};

const COLUMNS = [
  { status: "accepted", title: "New", next: "preparing", label: "Start cooking" },
  { status: "preparing", title: "Preparing", next: "ready", label: "Ready" },
  { status: "ready", title: "Ready", next: null, label: null },
] as const;

export default async function KitchenPage() {
  await requirePermission("viewKitchen");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("kitchen_orders");
  if (error) throw new Error("The kitchen orders could not be read.");
  const orders = data as unknown as KitchenOrder[];

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Kitchen</h1>
      {orders.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center font-semibold">
          No orders to cook. New ones appear here by themselves.
        </p>
      ) : null}
      <div className="grid items-start gap-4 md:grid-cols-3">
        {COLUMNS.map((column) => {
          const list = orders.filter((order) => order.status === column.status);
          return (
            <section key={column.status} aria-label={column.title} className="flex flex-col gap-3">
              <h2 className="font-heading text-lg font-extrabold">
                {column.title} ({list.length})
              </h2>
              {list.map((order) => (
                <article key={order.id} data-order={order.order_no} className="flex flex-col gap-3 rounded-xl border-2 bg-card p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-heading text-2xl font-extrabold">#{order.order_no}</h3>
                    <Elapsed since={order.since} />
                  </div>
                  <p className="text-lg font-bold">{order.table ?? TYPE_LABELS[order.type]}</p>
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
                  {order.note ? <p className="rounded-lg bg-accent/40 p-2 text-lg font-bold">Note: {order.note}</p> : null}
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
