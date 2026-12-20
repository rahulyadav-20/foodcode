import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { SelectField, TextField } from "@/components/admin/fields";
import { PeriodTabs } from "@/components/admin/sub-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { EXPENSE_CATEGORIES } from "@/lib/inventory";
import { formatPaise } from "@/lib/money";
import { businessDate } from "@/lib/orders/time";
import { periodFor, periodRange } from "@/lib/reports/periods";
import { createClient } from "@/lib/supabase/server";
import { addExpense, removeExpense } from "./actions";

export const metadata: Metadata = { title: "Expenses" };

export default async function ExpensesPage({ searchParams }: PageProps<"/admin/expenses">) {
  await requirePermission("manageExpenses");
  const period = periodFor((await searchParams).period);
  const supabase = await createClient();
  const today = businessDate();
  const first = businessDate(periodRange(period.days).from);
  const [{ data, error }, purchases] = await Promise.all([
    supabase
      .from("expenses")
      .select("id, spent_on, category, amount_paise, note, created_at")
      .gte("spent_on", first)
      .lte("spent_on", today)
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("purchases").select("total_paise").gte("bought_on", first).lte("bought_on", today),
  ]);
  if (error || purchases.error) throw new Error("Expenses could not be read.");
  // What was bought for stock is an expense too, entered on its own screen.
  const bought = purchases.data.reduce((sum, row) => sum + row.total_paise, 0);
  const total = bought + data.reduce((sum, row) => sum + row.amount_paise, 0);
  const latest = data.map((row) => row.created_at).sort().at(-1) ?? "";

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Expenses</h1>
      <Card>
        <CardHeader>
          <CardTitle>Add expense</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={addExpense} resetOnSuccess className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_2fr_auto] sm:items-end">
            {/* A new key after each saved expense: a double tap adds it once. */}
            <input key={`${latest}:${data.length}`} type="hidden" name="key" defaultValue={crypto.randomUUID()} />
            <TextField label="Date" name="spentOn" type="date" defaultValue={today} max={today} required />
            <SelectField label="Category" name="category">
              {EXPENSE_CATEGORIES.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </SelectField>
            <TextField label="Amount in ₹" name="amount" inputMode="decimal" required />
            <TextField label="Note" name="note" maxLength={200} />
            <SubmitButton>Add expense</SubmitButton>
            <FormMessage className="sm:col-span-5" />
          </ActionForm>
          <p className="mt-2 text-sm text-muted-foreground">
            Ingredients you buy go under Inventory → Purchases, not here. They are added to your expenses by themselves.
          </p>
        </CardContent>
      </Card>

      <PeriodTabs path="/admin/expenses" current={period.key} />
      <p className="flex justify-between gap-3 text-lg font-bold">
        <span>Spent in {period.words}</span>
        <span data-testid="expense-total" className="tabular-nums">
          {formatPaise(total)}
        </span>
      </p>
      <p data-testid="purchase-total" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
        <span>
          <span className="font-semibold">Inventory purchases</span>
          <Link href="/admin/inventory/purchases" className="block text-sm underline underline-offset-4">
            {purchases.data.length ? "See what was bought" : "Add a purchase"}
          </Link>
        </span>
        <span className="font-bold tabular-nums">{formatPaise(bought)}</span>
      </p>
      {data.length === 0 ? <p className="text-muted-foreground">No other expenses in this period.</p> : null}
      <ul className="divide-y rounded-xl border empty:hidden">
        {data.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-3 p-3">
            <span className="min-w-0 flex-1">
              <span className="font-semibold">{row.category}</span>
              {row.note ? ` · ${row.note}` : ""}
              <span className="block text-sm text-muted-foreground">{row.spent_on}</span>
            </span>
            <span className="font-bold tabular-nums">{formatPaise(row.amount_paise)}</span>
            <ConfirmAction
              action={removeExpense}
              fields={{ id: row.id }}
              label="Remove"
              title="Remove this expense?"
              description={`${row.category}, ${formatPaise(row.amount_paise)} on ${row.spent_on}.`}
              triggerVariant="ghost"
            />
          </li>
        ))}
      </ul>
    </>
  );
}
