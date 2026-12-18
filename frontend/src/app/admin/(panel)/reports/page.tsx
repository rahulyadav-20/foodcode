import { Download } from "lucide-react";
import type { Metadata } from "next";

import { SalesChart } from "@/components/admin/report-chart";
import { PeriodTabs } from "@/components/admin/sub-nav";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { formatPaise } from "@/lib/money";
import { loadReport } from "@/lib/reports/load";
import { growth, periodFor } from "@/lib/reports/periods";
import { buildSheets, expenseTotal, type Cell, type Column } from "@/lib/reports/report";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Reports" };

const show = (cell: Cell, column: Column) =>
  cell === null ? "–" : column.type === "money" ? formatPaise(Number(cell)) : String(cell);

/** "2026-12-13" as "13 Dec", and 14 as "2 pm", for the charts. */
const dayLabel = (day: string) => new Date(day).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const hourLabel = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;

/** One headline figure, with how it compares with the period before. */
function Figure({ label, value, now, before, good = "up" }: { label: string; value: string; now: number; before: number; good?: "up" | "down" }) {
  const change = growth(now, before);
  const better = change !== null && change !== 0 && (change > 0) === (good === "up");
  return (
    <Card data-figure={label}>
      <CardContent className="@container">
        <p className="text-sm text-muted-foreground">{label}</p>
        {/* A long amount is written smaller, so it stays on one line in a narrow card. */}
        <p className="font-heading font-extrabold whitespace-nowrap" style={{ fontSize: `min(1.875rem, ${Math.floor(122 / value.length)}cqi)` }}>
          {value}
        </p>
        <p className={better ? "text-sm font-semibold text-[#1d7a34]" : "text-sm font-semibold text-muted-foreground"}>
          {change === null ? "Nothing before to compare" : change === 0 ? "No change" : `${change > 0 ? "▲ Up" : "▼ Down"} ${Math.abs(change)}%`}
        </p>
      </CardContent>
    </Card>
  );
}

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  await requirePermission("viewReports");
  const period = periodFor((await searchParams).period);
  const { current, previous } = await loadReport(await createClient(), period.days);
  const sheets = buildSheets(current);
  const file = (format: string) => `/admin/reports/export?period=${period.key}&format=${format}`;
  const average = (report: typeof current) => (report.sales.orders ? Math.round(report.sales.total_paise / report.sales.orders) : 0);

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Reports</h1>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodTabs path="/admin/reports" current={period.key} />
        <div className="flex gap-2">
          {/* Plain links: the browser saves the file. */}
          <a href={file("xlsx")} download className={buttonVariants()}>
            <Download aria-hidden="true" /> Excel
          </a>
          <a href={file("csv")} download className={buttonVariants({ variant: "outline" })}>
            <Download aria-hidden="true" /> CSV
          </a>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Sales count when payment is recorded. This is {period.words}, compared with the same stretch just before.
      </p>

      <section aria-label="Totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure label="Sales" value={formatPaise(current.sales.total_paise)} now={current.sales.total_paise} before={previous.sales.total_paise} />
        <Figure label="Paid orders" value={String(current.sales.orders)} now={current.sales.orders} before={previous.sales.orders} />
        <Figure label="Average bill" value={formatPaise(average(current))} now={average(current)} before={average(previous)} />
        <Figure label="Expenses" value={formatPaise(expenseTotal(current))} now={expenseTotal(current)} before={expenseTotal(previous)} good="down" />
        {current.profit && previous.profit ? (
          <Figure label="Profit" value={formatPaise(current.profit.profit_paise)} now={current.profit.profit_paise} before={previous.profit.profit_paise} />
        ) : null}
        <Figure label="Customers" value={String(current.customers.total)} now={current.customers.total} before={previous.customers.total} />
        <Figure label="Cancelled orders" value={String(current.cancelled.orders)} now={current.cancelled.orders} before={previous.cancelled.orders} good="down" />
        <Figure label="Booking no-shows" value={String(current.bookings.no_show)} now={current.bookings.no_show} before={previous.bookings.no_show} good="down" />
      </section>

      {current.profit ? (
        <p className="text-sm text-muted-foreground">
          Profit is sales, less GST, ingredients used, wasted stock and expenses.
          {current.profit.cost_missing ? " Some ingredients used were never entered as bought, so their cost is not counted." : ""}
        </p>
      ) : null}

      <section aria-label="Charts" className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="min-w-0">
            <h2 className="font-heading font-extrabold">Sales by day</h2>
            <SalesChart label="Chart of sales by day" data={current.by_day.map((row) => ({ name: dayLabel(row.day), paise: row.total_paise }))} />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="min-w-0">
            <h2 className="font-heading font-extrabold">Sales by hour</h2>
            {current.by_hour.length ? (
              <SalesChart label="Chart of sales by hour" data={current.by_hour.map((row) => ({ name: hourLabel(row.hour), paise: row.total_paise }))} />
            ) : (
              <p className="py-10 text-center text-muted-foreground">No sales in this period.</p>
            )}
          </CardContent>
        </Card>
      </section>

      {sheets.map((sheet) => (
        <details key={sheet.name} className="rounded-xl border" open={sheet.name === "Summary" || sheet.name === "Dishes"}>
          <summary className="min-h-11 cursor-pointer p-3 font-heading font-extrabold">{sheet.name}</summary>
          {sheet.rows.length === 0 ? (
            <p className="px-3 pb-3 text-muted-foreground">Nothing in this period.</p>
          ) : (
            <div className="max-h-96 overflow-auto px-3 pb-3">
              <table className="w-full text-sm">
                <caption className="sr-only">{sheet.name}</caption>
                <thead>
                  <tr className="border-b">
                    {sheet.columns.map((column, i) => (
                      <th key={column.header} scope="col" className={i === 0 ? "py-1 pr-2 text-left" : "px-2 py-1 text-right"}>
                        {column.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sheet.rows.map((row, r) => (
                    <tr key={r} className="border-b last:border-0">
                      {row.map((cell, i) =>
                        i === 0 ? (
                          <th key={i} scope="row" className="py-1 pr-2 text-left font-medium">
                            {show(cell, sheet.columns[i])}
                          </th>
                        ) : (
                          <td key={i} className="px-2 py-1 text-right tabular-nums">
                            {show(cell, sheet.columns[i])}
                          </td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </details>
      ))}
    </>
  );
}
