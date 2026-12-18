import type { Metadata } from "next";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { TextField } from "@/components/admin/fields";
import { INVENTORY_LINKS, SubNav } from "@/components/admin/sub-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { dateIST } from "@/lib/booking/slots";
import { formatStock } from "@/lib/inventory";
import { formatPaise } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { saveSupplier } from "../actions";
import { PurchaseForm } from "./purchase-form";

export const metadata: Metadata = { title: "Purchases" };

export default async function PurchasesPage() {
  await requirePermission("manageInventory");
  const supabase = await createClient();
  const [ingredients, suppliers, purchases] = await Promise.all([
    supabase.from("ingredients").select("id, name, unit").eq("is_active", true).order("name"),
    supabase.from("suppliers").select("id, name, phone, note").eq("is_active", true).order("name"),
    supabase
      .from("purchases")
      .select("id, bought_on, total_paise, note, suppliers(name), purchase_items(id, quantity, cost_paise, ingredients(name, unit))")
      .order("bought_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  if (ingredients.error || suppliers.error || purchases.error) throw new Error("Purchases could not be read.");

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Purchases</h1>
      <SubNav label="Inventory" links={INVENTORY_LINKS} current="/admin/inventory/purchases" />

      {ingredients.data.length ? (
        <PurchaseForm ingredients={ingredients.data} suppliers={suppliers.data} today={dateIST(new Date())} />
      ) : (
        <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
          Add your ingredients under Stock first.
        </p>
      )}

      <section aria-label="Recent purchases" className="flex flex-col gap-2">
        <h2 className="font-heading text-lg font-extrabold">Recent purchases</h2>
        {purchases.data.length === 0 ? <p className="text-muted-foreground">Nothing bought yet.</p> : null}
        <ul className="flex flex-col gap-2">
          {purchases.data.map((purchase) => (
            <li key={purchase.id} className="rounded-xl border p-3">
              <p className="flex flex-wrap justify-between gap-2 font-semibold">
                <span>
                  {purchase.bought_on}
                  {purchase.suppliers ? ` · ${purchase.suppliers.name}` : ""}
                </span>
                <span className="tabular-nums">{formatPaise(purchase.total_paise)}</span>
              </p>
              <p className="text-sm text-muted-foreground">
                {purchase.purchase_items
                  .map((item) => `${item.ingredients!.name} ${formatStock(Number(item.quantity), item.ingredients!.unit)} (${formatPaise(item.cost_paise)})`)
                  .join(", ")}
              </p>
              {purchase.note ? <p className="text-sm">{purchase.note}</p> : null}
            </li>
          ))}
        </ul>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Suppliers</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {suppliers.data.length ? (
            <ul className="divide-y">
              {suppliers.data.map((supplier) => (
                <li key={supplier.id} className="py-2 text-sm">
                  <span className="font-semibold">{supplier.name}</span>
                  {supplier.phone ? (
                    <a className="ml-3 underline" href={`tel:${supplier.phone}`}>
                      {supplier.phone}
                    </a>
                  ) : null}
                  {supplier.note ? <span className="ml-3 text-muted-foreground">{supplier.note}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          <ActionForm action={saveSupplier} resetOnSuccess className="grid gap-3 sm:grid-cols-[2fr_1fr_2fr_auto] sm:items-end">
            <TextField label="Supplier name" name="name" maxLength={80} required />
            <TextField label="Supplier mobile" name="phone" type="tel" maxLength={20} />
            <TextField label="What they supply" name="note" maxLength={200} />
            <SubmitButton variant="outline">Add supplier</SubmitButton>
            <FormMessage className="sm:col-span-4" />
          </ActionForm>
        </CardContent>
      </Card>
    </>
  );
}
