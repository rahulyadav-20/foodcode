import type { Metadata } from "next";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { TextField } from "@/components/admin/fields";
import { Button } from "@/components/ui/button";
import { StatTile } from "@/components/admin/tone";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { formatPaise, paiseToInput } from "@/lib/money";
import { businessDate } from "@/lib/orders/time";
import { createClient } from "@/lib/supabase/server";
import { closeDay } from "./actions";

export const metadata: Metadata = { title: "Day closing" };

type Totals = { cash_paise: number; upi_paise: number; cash_refund_paise: number; upi_refund_paise: number; payments: number };

/** "Short by ₹20", "₹5 extra", or "Matches". */
const difference = (counted: number, expected: number) =>
  counted === expected
    ? "Matches"
    : counted < expected
      ? `Short by ${formatPaise(expected - counted)}`
      : `${formatPaise(counted - expected)} extra`;

export default async function ClosingPage({ searchParams }: PageProps<"/admin/closing">) {
  await requirePermission("manageOrders");
  const today = businessDate();
  const asked = String((await searchParams).day ?? "");
  const day = /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today ? asked : today;

  const supabase = await createClient();
  const [totals, closings] = await Promise.all([
    supabase.rpc("day_totals", { p_day: day }),
    supabase.from("cash_closings").select("*").order("day", { ascending: false }).limit(30),
  ]);
  if (totals.error || closings.error) throw new Error("The day's money could not be read.");
  const money = totals.data as unknown as Totals;
  const cash = money.cash_paise - money.cash_refund_paise;
  const upi = money.upi_paise - money.upi_refund_paise;
  const closed = closings.data.find((row) => row.day === day);

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Day closing</h1>
      <p className="text-sm text-muted-foreground">A day runs until 3 in the morning.</p>
      <form className="flex flex-wrap items-end gap-2" action="/admin/closing">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Day
          <Input type="date" name="day" max={today} defaultValue={day} key={day} />
        </label>
        <Button type="submit" variant="outline">
          Show
        </Button>
      </form>

      <section aria-label="Money for the day" className="grid gap-3 sm:grid-cols-2">
        {[
          { label: "Cash that should be in the drawer", tone: "good" as const, art: "moneyBag" as const, value: cash, note: `${formatPaise(money.cash_paise)} taken, ${formatPaise(money.cash_refund_paise)} given back` },
          { label: "UPI to match with your bank", tone: "violet" as const, art: "mobile" as const, value: upi, note: `${formatPaise(money.upi_paise)} received, ${formatPaise(money.upi_refund_paise)} given back` },
        ].map((figure) => (
          <StatTile key={figure.label} {...figure} figure={figure.label} value={formatPaise(figure.value)} />
        ))}
      </section>

      <Card>
        <CardHeader>
          <CardTitle>{closed ? "Close this day again" : "Close this day"}</CardTitle>
        </CardHeader>
        <CardContent>
          {closed ? (
            <p className="mb-3 font-semibold">
              Closed by {closed.closed_by_name}: counted {formatPaise(closed.counted_cash_paise)}.{" "}
              {difference(closed.counted_cash_paise, closed.expected_cash_paise)}.
            </p>
          ) : null}
          <ActionForm action={closeDay} aria-label="Close the day" className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
            <input type="hidden" name="day" value={day} />
            <TextField
              key={`${day}:${closed?.closed_at}`}
              label="Cash counted in ₹"
              name="counted"
              inputMode="decimal"
              defaultValue={closed ? paiseToInput(closed.counted_cash_paise) : ""}
              hint="Leave out money you put in the drawer before opening."
              required
            />
            <TextField label="Note" name="note" maxLength={200} />
            <SubmitButton>Close day</SubmitButton>
            <FormMessage className="sm:col-span-3" />
          </ActionForm>
        </CardContent>
      </Card>

      <section aria-label="Closed days" className="flex flex-col gap-2">
        <h2 className="font-heading text-xl font-extrabold">Closed days</h2>
        {closings.data.length === 0 ? <p className="text-muted-foreground">No day has been closed yet.</p> : null}
        {closings.data.length ? (
          <ul className="divide-y rounded-xl border">
            {closings.data.map((row) => (
              <li key={row.day} className="flex flex-wrap justify-between gap-x-4 p-3" data-day={row.day}>
                <span className="font-semibold">{row.day}</span>
                <span>
                  Cash {formatPaise(row.counted_cash_paise)} of {formatPaise(row.expected_cash_paise)} ·{" "}
                  {difference(row.counted_cash_paise, row.expected_cash_paise)} · UPI {formatPaise(row.upi_paise)}
                </span>
                <span className="w-full text-sm text-muted-foreground">
                  {[row.closed_by_name, row.note].filter(Boolean).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </>
  );
}
