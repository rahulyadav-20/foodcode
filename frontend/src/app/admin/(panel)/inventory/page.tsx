import type { Metadata } from "next";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { CheckboxField, SelectField, TextField } from "@/components/admin/fields";
import { INVENTORY_LINKS, SubNav } from "@/components/admin/sub-nav";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { formatStock, UNITS } from "@/lib/inventory";
import { createClient } from "@/lib/supabase/server";
import { saveIngredient, setAutoSoldOut } from "./actions";

export const metadata: Metadata = { title: "Inventory" };

export default async function InventoryPage() {
  const staff = await requirePermission("manageInventory");
  const supabase = await createClient();
  const [stock, auto] = await Promise.all([
    supabase.from("ingredient_stock").select("*").order("name"),
    supabase.from("settings").select("value").eq("key", "auto_sold_out").maybeSingle(),
  ]);
  if (stock.error) throw new Error("The stock could not be read.");

  const rows = stock.data.map((row) => ({
    id: row.id!,
    name: row.name!,
    unit: row.unit!,
    stock: Number(row.stock),
    lowAt: Number(row.low_stock),
    active: row.is_active!,
  }));
  const low = rows.filter((row) => row.active && row.stock <= row.lowAt);
  const autoOn = auto.data?.value === true;

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Inventory</h1>
      <SubNav label="Inventory" links={INVENTORY_LINKS} current="/admin/inventory" />

      {low.length ? (
        <div role="status" className="rounded-xl border-2 border-destructive p-3">
          <p className="font-bold text-destructive">Running low ({low.length})</p>
          <p>{low.map((row) => `${row.name}: ${formatStock(row.stock, row.unit)}`).join(" · ")}</p>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          No ingredients yet. Add the first one below, then record what you buy and what each dish needs.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {rows.map((row) => (
            <li key={row.id} data-ingredient={row.name} className="flex flex-col gap-2 p-3">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="min-w-0 flex-1 font-semibold">{row.name}</span>
                <span className="text-lg font-bold tabular-nums">{formatStock(row.stock, row.unit)}</span>
                {row.active ? null : <Badge variant="outline">Not in use</Badge>}
                {row.active && row.stock <= row.lowAt ? <Badge variant="destructive">Low</Badge> : null}
              </p>
              <details>
                <summary className="min-h-10 cursor-pointer text-sm underline">Edit {row.name}</summary>
                <ActionForm action={saveIngredient} className="mt-2 grid gap-3 sm:grid-cols-[2fr_1fr_auto_auto] sm:items-end">
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="unit" value={row.unit} />
                  <TextField label="Name" name="name" maxLength={60} defaultValue={row.name} required />
                  <TextField
                    label={`Warn at (${UNITS[row.unit].big})`}
                    name="lowStock"
                    inputMode="decimal"
                    defaultValue={String(row.lowAt / UNITS[row.unit].factor)}
                  />
                  <CheckboxField label="In use" name="isActive" defaultChecked={row.active} />
                  <SubmitButton size="sm">Save</SubmitButton>
                  <FormMessage className="sm:col-span-4" />
                </ActionForm>
              </details>
            </li>
          ))}
        </ul>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Add ingredient</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={saveIngredient} resetOnSuccess className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
            <TextField label="Ingredient name" name="name" maxLength={60} required />
            <SelectField label="Measured in" name="unit">
              {Object.entries(UNITS).map(([value, unit]) => (
                <option key={value} value={value}>
                  {unit.label}
                </option>
              ))}
            </SelectField>
            <TextField label="Warn when down to" name="lowStock" inputMode="decimal" hint="In kg, litres or pieces." />
            <input type="hidden" name="isActive" value="on" />
            <SubmitButton>Add ingredient</SubmitButton>
            <FormMessage className="sm:col-span-4" />
          </ActionForm>
        </CardContent>
      </Card>

      {can(staff.role, "manageWebsite") ? (
        <Card>
          <CardHeader>
            <CardTitle>Sell out by itself</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm action={setAutoSoldOut} className="flex flex-col items-start gap-2">
              <p className="text-sm text-muted-foreground">
                {autoOn
                  ? "On. A dish is marked sold out when there is not enough stock for one plate, and comes back when there is."
                  : "Off. Turn it on to mark a dish sold out when there is not enough stock for one plate."}
              </p>
              <input type="hidden" name="on" value={String(!autoOn)} />
              <SubmitButton variant={autoOn ? "outline" : "default"} size="sm">
                {autoOn ? "Turn off" : "Turn on"}
              </SubmitButton>
              <FormMessage />
            </ActionForm>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
