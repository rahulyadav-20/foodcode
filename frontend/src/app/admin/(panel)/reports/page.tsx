import { Check, Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ArtIcon } from "@/components/admin/art-icon";
import { JumpBar } from "@/components/admin/jump-bar";
import { SalesChart } from "@/components/admin/report-chart";
import { PeriodTabs } from "@/components/admin/sub-nav";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Art } from "@/lib/art";
import { requirePermission } from "@/lib/auth/session";
import { formatPaise } from "@/lib/money";
import { isApp } from "@/lib/orders/status";
import { CHANNEL_LABELS, CHANNELS, channelQuery, channelsFrom, toggleChannel, type Channel } from "@/lib/reports/channels";
import { loadReport } from "@/lib/reports/load";
import { growth, periodFor } from "@/lib/reports/periods";
import { buildSheets, expenseTotal, profitName, purchasesByItem, type Cell, type Column, type Report } from "@/lib/reports/report";
import { createClient } from "@/lib/supabase/server";
import { TONE, type Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports" };

const show = (cell: Cell, column: Column) =>
  cell === null ? "–" : column.type === "money" ? formatPaise(Number(cell)) : String(cell);

/** "2026-12-13" as "13 Dec", and 14 as "2 pm", for the charts. */
const dayLabel = (day: string) => new Date(day).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const hourLabel = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;

/** One headline figure, with how it compares with the period before. */
function Figure({
  label,
  value,
  now,
  before,
  tone,
  art,
  good = "up",
}: {
  label: string;
  value: string;
  now: number;
  before: number;
  tone: Tone;
  art: Art;
  good?: "up" | "down";
}) {
  const change = growth(now, before);
  const better = change !== null && change !== 0 && (change > 0) === (good === "up");
  return (
    <Card data-figure={label} className={cn(TONE[tone], "tone-wash border-t-4 border-tone")}>
      <CardContent className="@container">
        <p className="flex items-start justify-between gap-2 text-sm text-muted-foreground">
          {label}
          <ArtIcon art={art} size={36} className="-mt-1 -mr-1" />
        </p>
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

/** Inventory purchases day by day, and what the money went on. */
function Purchases({ report }: { report: Report }) {
  const items = purchasesByItem(report);
  const days = report.purchases_by_day.filter((row) => row.total_paise > 0);
  const bills = days.reduce((total, row) => total + row.bills, 0);
  const biggest = days.toSorted((a, b) => b.total_paise - a.total_paise)[0];
  const facts = [
    ["Bought for", formatPaise(report.purchases_paise), `${bills} ${bills === 1 ? "bill" : "bills"}`],
    ["On an average day", formatPaise(Math.round(report.purchases_paise / (report.purchases_by_day.length || 1))), `over ${report.purchases_by_day.length} ${report.purchases_by_day.length === 1 ? "day" : "days"}`],
    ["Most spent on", items[0]?.name ?? "–", items[0] ? formatPaise(items[0].cost_paise) : "Nothing bought"],
    ["Biggest day", biggest ? dayLabel(biggest.day) : "–", biggest ? formatPaise(biggest.total_paise) : "Nothing bought"],
  ];
  return (
    <section id="purchases" aria-label="Inventory purchases" className="scroll-mt-32">
      <Card className={cn(TONE.orange, "border-t-4 border-tone")}>
        <CardContent className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-heading font-extrabold">
              <ArtIcon art="packageBox" size={40} />
              Inventory purchases by day
            </h2>
            <Link href="/admin/inventory/purchases" className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
              Add a purchase
            </Link>
          </div>
          {bills === 0 ? (
            <p className="py-6 text-center text-muted-foreground">Nothing was bought in this period.</p>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                {facts.map(([label, value, note]) => (
                  <div key={label} className="rounded-xl border p-3">
                    <dt className="text-sm text-muted-foreground">{label}</dt>
                    <dd>
                      <p className="font-heading text-xl font-extrabold break-words">{value}</p>
                      <p className="text-sm text-muted-foreground">{note}</p>
                    </dd>
                  </div>
                ))}
              </dl>
              <SalesChart
                color="var(--hue-orange)"
                what="Bought"
                label="Chart of inventory purchases by day"
                data={report.purchases_by_day.map((row) => ({ name: dayLabel(row.day), paise: row.total_paise }))}
              />
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

/** Which orders the report is about. Each one is a link that turns it on or off. */
function ChannelTabs({ period, chosen }: { period: string; chosen: Channel[] }) {
  const tab = (key: string, label: string, on: boolean, channels: Channel[]) => (
    <Link
      key={key}
      href={`/admin/reports?period=${period}${channelQuery(channels)}`}
      aria-current={on ? "true" : undefined}
      className={cn(
        "flex min-h-11 items-center justify-center gap-1 rounded-full border bg-card px-4 text-sm font-semibold hover:bg-muted",
        on && "border-primary bg-primary text-primary-foreground hover:bg-primary",
      )}
    >
      {on ? <Check aria-hidden="true" className="size-4" /> : null}
      {label}
    </Link>
  );
  return (
    <nav aria-label="Order channels" className="flex flex-wrap gap-2">
      {tab("all", "All orders", chosen.length === 0, [])}
      {CHANNELS.map((channel) => tab(channel, CHANNEL_LABELS[channel], chosen.includes(channel), toggleChannel(chosen, channel)))}
    </nav>
  );
}

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  await requirePermission("viewReports");
  const query = await searchParams;
  const period = periodFor(query.period);
  const channels = channelsFrom(query.channels);
  const { current, previous } = await loadReport(await createClient(), period.days, channels);
  const sheets = buildSheets(current);
  const file = (format: string) => `/admin/reports/export?period=${period.key}${channelQuery(channels)}&format=${format}`;
  const fromApps = (report: typeof current) => report.sales.app_gst_paise + report.sales.app_fees_paise > 0;
  const unknown = current.channels.filter((row) => row.unknown > 0);
  const average = (report: typeof current) => (report.sales.orders ? Math.round(report.sales.total_paise / report.sales.orders) : 0);

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Reports</h1>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodTabs path="/admin/reports" current={period.key} keep={channelQuery(channels)} />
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
      <ChannelTabs period={period.key} chosen={channels} />
      <JumpBar
        label="Parts of the report"
        parts={[
          ["totals", "Totals"],
          ...(current.filtered ? [] : [["purchases", "Purchases"] as [string, string]]),
          ["charts", "Charts"],
          ["tables", "Tables"],
        ]}
      />
      <p className="text-sm text-muted-foreground">
        Sales count when payment is recorded. This is {period.words}, compared with the same stretch just before.
        {current.filtered
          ? ` Only ${channels.map((channel) => CHANNEL_LABELS[channel]).join(", ")} orders. Expenses, purchases, bookings and attendance are for the whole restaurant, so they are left out.`
          : ""}
      </p>
      {unknown.length ? (
        <p className="rounded-lg bg-accent/30 p-2 text-sm font-semibold">
          {unknown.map((row) => `${row.unknown} ${CHANNEL_LABELS[row.channel]}`).join(", ")} order(s) were saved without rates, so
          nothing is taken off them here. Set the rates in Settings for new orders.
        </p>
      ) : null}

      <section id="totals" aria-label="Totals" className="grid scroll-mt-32 grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure tone="good" art="coin" label="Sales" value={formatPaise(current.sales.total_paise)} now={current.sales.total_paise} before={previous.sales.total_paise} />
        <Figure tone="blue" art="receipt" label="Paid orders" value={String(current.sales.orders)} now={current.sales.orders} before={previous.sales.orders} />
        <Figure tone="violet" art="abacus" label="Average bill" value={formatPaise(average(current))} now={average(current)} before={average(previous)} />
        {fromApps(current) || fromApps(previous) || channels.some(isApp) ? (
          <Figure tone="good" art="scooter" label="After delivery apps" value={formatPaise(current.sales.received_paise)} now={current.sales.received_paise} before={previous.sales.received_paise} />
        ) : null}
        {current.filtered ? null : (
          <Figure tone="orange" art="packageBox" label="Inventory purchases" value={formatPaise(current.purchases_paise)} now={current.purchases_paise} before={previous.purchases_paise} good="down" />
        )}
        {current.filtered ? null : (
          <Figure tone="orange" art="moneyWings" label="Expenses" value={formatPaise(expenseTotal(current))} now={expenseTotal(current)} before={expenseTotal(previous)} good="down" />
        )}
        {current.profit && previous.profit ? (
          <Figure tone="aqua" art="chartUp" label={profitName(current)} value={formatPaise(current.profit.profit_paise)} now={current.profit.profit_paise} before={previous.profit.profit_paise} />
        ) : null}
        <Figure tone="magenta" art="people" label="Customers" value={String(current.customers.total)} now={current.customers.total} before={previous.customers.total} />
        <Figure tone="critical" art="cross" label="Cancelled orders" value={String(current.cancelled.orders)} now={current.cancelled.orders} before={previous.cancelled.orders} good="down" />
        {current.filtered ? null : (
          <Figure tone="warning" art="chair" label="Booking no-shows" value={String(current.bookings.no_show)} now={current.bookings.no_show} before={previous.bookings.no_show} good="down" />
        )}
      </section>

      {current.profit ? (
        <p className="text-sm text-muted-foreground">
          {profitName(current)} is sales, less GST, delivery app fees,{" "}
          {current.filtered ? "ingredients used, wasted stock" : "expenses"} and refunds.
          {current.filtered
            ? current.profit.cost_missing
              ? " Some ingredients used were never entered as bought, so their cost is not counted."
              : ""
            : " Expenses include inventory purchases, counted on the day you buy. A big shopping day can show a loss."}
        </p>
      ) : null}

      {current.filtered ? null : <Purchases report={current} />}

      <section id="charts" aria-label="Charts" className="grid scroll-mt-32 gap-4 lg:grid-cols-2">
        {current.channels.length > 1 ? (
          <Card className="lg:col-span-2">
            <CardContent className="min-w-0">
              <h2 className="font-heading font-extrabold">Sales by channel</h2>
              <SalesChart
                color="var(--hue-aqua)"
                label="Chart of sales by channel"
                data={current.channels.map((row) => ({ name: CHANNEL_LABELS[row.channel], paise: row.total_paise }))}
              />
            </CardContent>
          </Card>
        ) : null}
        <Card>
          <CardContent className="min-w-0">
            <h2 className="font-heading font-extrabold">Sales by day</h2>
            {current.by_day.some((row) => row.total_paise > 0) ? (
              <SalesChart color="var(--hue-blue)" label="Chart of sales by day" data={current.by_day.map((row) => ({ name: dayLabel(row.day), paise: row.total_paise }))} />
            ) : (
              <p className="py-10 text-center text-muted-foreground">No sales in this period.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="min-w-0">
            <h2 className="font-heading font-extrabold">Sales by hour</h2>
            {current.by_hour.length ? (
              <SalesChart color="var(--hue-violet)" label="Chart of sales by hour" data={current.by_hour.map((row) => ({ name: hourLabel(row.hour), paise: row.total_paise }))} />
            ) : (
              <p className="py-10 text-center text-muted-foreground">No sales in this period.</p>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Where "Tables" goes: just above the first of them. */}
      <div id="tables" className="-mb-4 scroll-mt-32 sm:-mb-6" />
      {sheets.map((sheet) => (
        <details key={sheet.name} className="rounded-xl border" open={["Summary", "Sales by channel", "Delivery apps", "Dishes", "Purchases by day", "Purchases by item"].includes(sheet.name)}>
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
