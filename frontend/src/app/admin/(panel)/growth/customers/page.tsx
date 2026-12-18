import type { Metadata } from "next";

import { ConfirmAction } from "@/components/admin/confirm-action";
import { GROWTH_LINKS, SubNav } from "@/components/admin/sub-nav";
import { Badge } from "@/components/ui/badge";
import { requirePermission } from "@/lib/auth/session";
import { formatPaise } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { stopOffers } from "../actions";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage() {
  await requirePermission("manageGrowth");
  const supabase = await createClient();
  const customers = await supabase
    .from("customers")
    .select("id, name, phone, marketing_ok, stopped_at, loyalty_transactions(points)")
    .order("updated_at", { ascending: false })
    .limit(200);
  if (customers.error) throw new Error("Customers could not be read.");
  const orders = await supabase
    .from("orders")
    .select("customer_phone, total_paise")
    .in("customer_phone", customers.data.map((row) => row.phone))
    .eq("payment_status", "paid")
    .not("status", "in", "(rejected,cancelled)")
    .limit(1000);
  if (orders.error) throw new Error("Orders could not be read.");

  const spent = new Map<string, { orders: number; paise: number }>();
  for (const order of orders.data) {
    const so = spent.get(order.customer_phone!) ?? { orders: 0, paise: 0 };
    spent.set(order.customer_phone!, { orders: so.orders + 1, paise: so.paise + order.total_paise });
  }

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Customers</h1>
      <SubNav label="Growth" links={GROWTH_LINKS} current="/admin/growth/customers" />
      <p className="text-sm text-muted-foreground">
        The newest 200, by mobile number. Numbers are as typed by customers and are not checked.
      </p>
      {customers.data.length === 0 ? <p className="text-muted-foreground">No customers yet.</p> : null}
      <ul className="divide-y rounded-xl border empty:hidden">
        {customers.data.map((customer) => {
          const so = spent.get(customer.phone) ?? { orders: 0, paise: 0 };
          const points = customer.loyalty_transactions.reduce((sum, row) => sum + row.points, 0);
          const offers = customer.marketing_ok && !customer.stopped_at;
          return (
            <li key={customer.id} data-customer={customer.phone} className="flex flex-wrap items-center gap-3 p-3">
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{customer.name ?? "No name"}</span> {customer.phone}
                <span className="block text-sm text-muted-foreground">
                  {so.orders} paid {so.orders === 1 ? "order" : "orders"} · {formatPaise(so.paise)}
                  {points ? ` · ${points} points` : ""}
                </span>
              </span>
              <Badge variant={offers ? "default" : "outline"}>{offers ? "Wants offers" : "No offers"}</Badge>
              {offers ? (
                <ConfirmAction
                  action={stopOffers}
                  fields={{ id: customer.id }}
                  label="Stop offers"
                  title="Stop offers to this person?"
                  description="Do this when they ask. They can agree again when they next order."
                  triggerVariant="ghost"
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
