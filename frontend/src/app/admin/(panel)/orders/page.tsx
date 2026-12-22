import type { Metadata } from "next";
import Link from "next/link";

import { OrderCard, type AdminOrder } from "@/components/admin/order-card";
import { ShopSwitches } from "@/components/admin/shop-switches";
import { ToneHeading } from "@/components/admin/tone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { can } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { startOfBusinessDay } from "@/lib/orders/time";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Orders" };

const FIELDS =
  "id, order_no, source, app, app_ref, app_payout, type, status, payment_status, payment_method, via_whatsapp, utr, proof_path, table_name, customer_name, customer_phone, note, subtotal_paise, total_paise, discount_paise, delivery_paise, reason, stock_used, created_at, cook_minutes, cooking_started_at, no_kot, order_items(id, name, options, quantity, line_paise, sort_order), deliveries(address, pincode, lat, lng, distance_m, rider_id, rider_name, rider_phone), payments(id, method, amount_paise, utr, received_at), refunds(id, method, amount_paise, reason), invoices(id)";

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  const staff = await requirePermission("manageOrders");
  const supabase = await createClient();
  // For a refund or a bill on an older order.
  const wanted = Number((await searchParams).order);
  const [found, live, done, riders] = await Promise.all([
    Number.isInteger(wanted) && wanted > 0 ? supabase.from("orders").select(FIELDS).eq("order_no", wanted).maybeSingle() : null,
    supabase
      .from("orders")
      .select(FIELDS)
      .not("status", "in", "(completed,rejected,cancelled)")
      .order("created_at")
      .order("sort_order", { referencedTable: "order_items" }),
    supabase
      .from("orders")
      .select(FIELDS)
      .in("status", ["completed", "rejected", "cancelled"])
      .gte("updated_at", startOfBusinessDay())
      .order("updated_at", { ascending: false })
      .order("sort_order", { referencedTable: "order_items" })
      .limit(50),
    supabase.rpc("delivery_riders"),
  ]);
  if (live.error || done.error || riders.error) throw new Error("The orders could not be read.");

  const orders = live.data as AdminOrder[];
  const isNew = (order: AdminOrder) => order.status === "waiting" || order.status === "payment_pending";
  const at = (...statuses: AdminOrder["status"][]) => orders.filter((order) => statuses.includes(order.status));
  const columns = [
    { title: "New", tone: "critical" as const, empty: "No new orders.", list: orders.filter(isNew) },
    { title: "Cooking", tone: "warning" as const, empty: "Nothing is being cooked.", list: at("accepted", "preparing") },
    { title: "Ready", tone: "good" as const, empty: "Nothing is ready.", list: at("ready", "out_for_delivery") },
  ];
  const finished = done.data as AdminOrder[];
  const older = (found?.data ?? null) as AdminOrder | null;

  // What the counter must know about the people whose orders are on screen.
  const phones = [...orders, ...finished, ...(older ? [older] : [])].flatMap((order) => order.customer_phone ?? []);
  const warned = phones.length
    ? await supabase.from("customers").select("phone, allergies").in("phone", [...new Set(phones)]).neq("allergies", "")
    : null;
  if (warned?.error) throw new Error("The customers' allergies could not be read.");
  const allergyOf = (order: AdminOrder) => warned?.data?.find((row) => row.phone === order.customer_phone)?.allergies;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-heading text-2xl font-extrabold">Orders</h1>
        <Link href="/admin/pos" className="font-semibold underline underline-offset-4">
          New counter order
        </Link>
      </div>

      <ShopSwitches compact canChange={can(staff.role, "manageWebsite")} />

      {/* Side by side on a wide screen. */}
      <div className="grid items-start gap-6 xl:grid-cols-3 xl:gap-4">
        {columns.map(({ title, tone, empty, list }) => (
          <section key={title} aria-label={title} className="flex min-w-0 flex-col gap-3">
            <ToneHeading tone={tone} title={title} count={list.length} />
            {list.length === 0 ? <p className="text-muted-foreground">{empty}</p> : null}
            {list.map((order) => (
              <OrderCard key={order.id} order={order} allergy={allergyOf(order)} riders={riders.data} />
            ))}
          </section>
        ))}
      </div>
      {/* For an older order. A plain form: the number goes into the address. */}
      <form className="flex flex-wrap items-end gap-2" action="/admin/orders">
        <Input
          name="order"
          inputMode="numeric"
          maxLength={9}
          defaultValue={wanted > 0 ? wanted : ""}
          aria-label="Find an order by number"
          placeholder="Order number"
          className="w-40"
        />
        <Button type="submit" variant="outline">
          Find
        </Button>
      </form>
      {wanted > 0 ? (
        <section aria-label="Found order" className="flex flex-col gap-3">
          {older ? <OrderCard order={older} allergy={allergyOf(older)} riders={riders.data} /> : <p className="text-muted-foreground">No order has that number.</p>}
        </section>
      ) : null}

      <section aria-label="Finished today" className="flex flex-col gap-3">
        <ToneHeading tone="quiet" title="Finished today" count={finished.length} />
        {finished.length === 0 ? <p className="text-muted-foreground">Nothing finished yet today.</p> : null}
        <div className="grid items-start gap-3 xl:grid-cols-3">
          {finished.map((order) => (
            <OrderCard key={order.id} order={order} allergy={allergyOf(order)} riders={riders.data} />
          ))}
        </div>
      </section>
    </>
  );
}
