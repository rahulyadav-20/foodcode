import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { OrderCard, type AdminOrder } from "@/components/admin/order-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { can } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { startOfDayIST } from "@/lib/orders/time";
import { createClient } from "@/lib/supabase/server";
import { setPaused } from "./actions";

export const metadata: Metadata = { title: "Orders" };

const FIELDS =
  "id, order_no, source, type, status, payment_status, payment_method, table_name, customer_name, customer_phone, note, total_paise, discount_paise, reason, stock_used, created_at, order_items(id, name, options, quantity, line_paise, sort_order), deliveries(address, pincode, rider_name, rider_phone)";

export default async function OrdersPage() {
  const staff = await requirePermission("manageOrders");
  const supabase = await createClient();
  const [live, done, pause] = await Promise.all([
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
      .gte("updated_at", startOfDayIST())
      .order("updated_at", { ascending: false })
      .order("sort_order", { referencedTable: "order_items" })
      .limit(50),
    supabase.from("settings").select("value").eq("key", "ordering_paused").maybeSingle(),
  ]);
  if (live.error || done.error) throw new Error("The orders could not be read.");

  const orders = live.data as AdminOrder[];
  const isNew = (order: AdminOrder) => order.status === "waiting" || order.status === "payment_pending";
  const sections = [
    { title: "New", empty: "No new orders.", list: orders.filter(isNew) },
    { title: "In progress", empty: "Nothing is being prepared.", list: orders.filter((order) => !isNew(order)) },
    { title: "Finished today", empty: "Nothing finished yet today.", list: done.data as AdminOrder[] },
  ];
  const paused = pause.data?.value === true;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-heading text-2xl font-extrabold">Orders</h1>
        <Link href="/admin/pos" className="font-semibold underline underline-offset-4">
          New counter order
        </Link>
        {can(staff.role, "manageWebsite") ? (
          <ActionForm action={setPaused} className="ml-auto flex items-center gap-2">
            <input type="hidden" name="paused" value={String(!paused)} />
            <FormMessage />
            <SubmitButton variant={paused ? "default" : "outline"} size="sm">
              {paused ? "Resume online orders" : "Pause online orders"}
            </SubmitButton>
          </ActionForm>
        ) : null}
      </div>

      {paused ? (
        <Alert variant="destructive">
          <AlertTitle>Online ordering is paused</AlertTitle>
          <AlertDescription>The website is not taking orders.</AlertDescription>
        </Alert>
      ) : null}

      {sections.map(({ title, empty, list }) => (
        <section key={title} aria-label={title} className="flex flex-col gap-3">
          <h2 className="font-heading text-xl font-extrabold">
            {title} {list.length ? <span className="text-muted-foreground">({list.length})</span> : null}
          </h2>
          {list.length === 0 ? <p className="text-muted-foreground">{empty}</p> : null}
          {list.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </section>
      ))}
    </>
  );
}
