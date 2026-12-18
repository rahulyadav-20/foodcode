import type { Metadata } from "next";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { SelectField, TextField } from "@/components/admin/fields";
import { INVENTORY_LINKS, SubNav } from "@/components/admin/sub-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { formatStock, UNITS } from "@/lib/inventory";
import { createClient } from "@/lib/supabase/server";
import { recordCount, recordWastage } from "../actions";

export const metadata: Metadata = { title: "Count and wastage" };

const KINDS = {
  purchase: "Bought",
  order: "Used in an order",
  order_return: "Returned from a cancelled order",
  wastage: "Wasted",
  count: "Stock count",
} as const;

const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default async function CountPage() {
  await requirePermission("manageInventory");
  const supabase = await createClient();
  const [stock, moves] = await Promise.all([
    supabase.from("ingredient_stock").select("id, name, unit, stock").eq("is_active", true).order("name"),
    supabase
      .from("stock_movements")
      .select("id, quantity, kind, note, staff_name, created_at, ingredients(name, unit)")
      .order("id", { ascending: false })
      .limit(30),
  ]);
  if (stock.error || moves.error) throw new Error("The stock could not be read.");
  // A new key after every saved movement, so the same entry can be made again on purpose.
  const version = moves.data[0]?.id ?? 0;

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Count and wastage</h1>
      <SubNav label="Inventory" links={INVENTORY_LINKS} current="/admin/inventory/count" />

      <Card>
        <CardHeader>
          <CardTitle>Record wastage</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={recordWastage} resetOnSuccess className="grid gap-3 sm:grid-cols-[2fr_1fr_2fr_auto] sm:items-end">
            <input key={version} type="hidden" name="key" defaultValue={crypto.randomUUID()} />
            <SelectField label="Ingredient" name="ingredientId">
              {stock.data.map((row) => (
                <option key={row.id} value={row.id!}>
                  {row.name} (in {UNITS[row.unit!].small})
                </option>
              ))}
            </SelectField>
            <TextField label="How much" name="quantity" inputMode="decimal" hint="In g, ml or pieces." required />
            <TextField label="Why" name="reason" maxLength={200} required />
            <SubmitButton variant="outline">Record wastage</SubmitButton>
            <FormMessage className="sm:col-span-4" />
          </ActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Stock count</CardTitle>
        </CardHeader>
        <CardContent>
          {stock.data.length === 0 ? (
            <p className="text-muted-foreground">Add your ingredients under Stock first.</p>
          ) : (
            <ActionForm action={recordCount} resetOnSuccess aria-label="Stock count" className="flex flex-col gap-3">
              <input key={version} type="hidden" name="key" defaultValue={crypto.randomUUID()} />
              <p className="text-sm text-muted-foreground">
                Type what you actually have, in kg, litres or pieces. Empty boxes are left as they are.
              </p>
              <ul className="divide-y">
                {stock.data.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center gap-3 py-2">
                    <span className="min-w-40 flex-1 font-semibold">{row.name}</span>
                    <span className="text-sm text-muted-foreground">Now {formatStock(Number(row.stock), row.unit!)}</span>
                    <Input
                      name={`counted_${row.id}`}
                      inputMode="decimal"
                      className="w-28"
                      aria-label={`Counted ${row.name} in ${UNITS[row.unit!].big}`}
                      placeholder={UNITS[row.unit!].big}
                    />
                  </li>
                ))}
              </ul>
              <TextField label="Note" name="note" maxLength={200} />
              <FormMessage />
              <SubmitButton className="self-start">Save count</SubmitButton>
            </ActionForm>
          )}
        </CardContent>
      </Card>

      <section aria-label="Stock history" className="flex flex-col gap-2">
        <h2 className="font-heading text-lg font-extrabold">Stock history</h2>
        {moves.data.length === 0 ? <p className="text-muted-foreground">Nothing has moved yet.</p> : null}
        <ul className="divide-y rounded-xl border">
          {moves.data.map((move) => (
            <li key={move.id} className="flex flex-wrap justify-between gap-2 p-2 text-sm">
              <span>
                <span className="font-semibold">{move.ingredients!.name}</span> · {KINDS[move.kind]}
                {move.note && move.note !== KINDS[move.kind] ? `: ${move.note}` : ""}
                <span className="block text-muted-foreground">
                  {when.format(new Date(move.created_at))}
                  {move.staff_name ? ` · ${move.staff_name}` : ""}
                </span>
              </span>
              <span className="font-bold tabular-nums">
                {Number(move.quantity) > 0 ? "+" : ""}
                {formatStock(Number(move.quantity), move.ingredients!.unit)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
