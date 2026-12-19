import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ShopSwitches } from "@/components/admin/shop-switches";
import { StatTile } from "@/components/admin/tone";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can, homePathFor } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/session";
import { formatPaise } from "@/lib/money";
import { startOfBusinessDay } from "@/lib/orders/time";
import { loadReport } from "@/lib/reports/load";
import { growth } from "@/lib/reports/periods";
import { BUSINESS_DETAILS } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Overview" };

function describe(action: string, details: unknown): string {
  const d = (details ?? {}) as Record<string, unknown>;
  if (action === "price_changed") {
    return `changed the price of ${d.name} from ${formatPaise(Number(d.from_paise))} to ${formatPaise(Number(d.to_paise))}`;
  }
  if (action === "coupon_added") return `added the coupon ${d.code}`;
  if (action === "coupon_changed") return `changed the coupon ${d.code}`;
  if (action === "expense_added") return `added an expense of ${formatPaise(Number(d.amount_paise))} for ${d.category}`;
  if (action === "expense_removed") return `removed an expense of ${formatPaise(Number(d.amount_paise))} for ${d.category}`;
  if (action === "attendance_fixed") return `corrected the times of ${d.name}`;
  if (action === "staff_created") return `created a staff account for ${d.name}`;
  if (action === "staff_updated") return `updated the staff account of ${d.name}`;
  if (action === "customer_updated") return `updated the notes of ${d.name}`;
  if (action === "data_changed") return `edited a row of ${d.table} on the Database screen`;
  if (action === "data_deleted") return `deleted a row of ${d.table} on the Database screen`;
  if (action === "setting_changed") return "changed a setting";
  if (action === "day_closed" || action === "day_reclosed") {
    return `closed ${d.day}${action === "day_reclosed" ? " again" : ""}: counted ${formatPaise(Number(d.counted_paise))} of ${formatPaise(Number(d.expected_paise))}`;
  }
  const order = `order #${d.order_no}`;
  if (action === "discount_given") return `gave ${formatPaise(Number(d.discount_paise))} off ${order}`;
  if (action === "payment_received") return `recorded ${formatPaise(Number(d.total_paise))} for ${order}`;
  if (action === "refund_recorded") return `refunded ${formatPaise(Number(d.amount_paise))} for ${order}: ${d.reason}`;
  if (action === "order_rejected") return `rejected ${order}: ${d.reason}`;
  if (action === "order_cancelled") return `cancelled ${order}: ${d.reason}`;
  if (action === "booking_cancelled") {
    return `cancelled booking #${d.booking_no}${d.reason ? `: ${d.reason}` : ""}`;
  }
  if (action === "booking_no_show") return `marked booking #${d.booking_no} as a no-show`;
  if (action === "offer_added") return `added the offer ${d.title}`;
  if (action === "offer_changed") return `changed the offer ${d.title}`;
  if (action === "offer_removed") return `removed the offer ${d.title}`;
  return action;
}

const when = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});

export default async function OverviewPage() {
  const staff = await requireStaff();
  if (!can(staff.role, "viewOverview")) redirect(homePathFor(staff.role));

  const supabase = await createClient();
  const isOwner = staff.role === "owner";
  const day = startOfBusinessDay();
  const nextDay = new Date(Date.parse(day) + 86_400_000).toISOString();
  const dayAgo = new Date(new Date().getTime() - 86_400_000).toISOString();
  const [dishes, feasts, settings, activity, orders, bookings, stock, sales, problems] = await Promise.all([
    supabase.from("menu_items").select("id, name, is_sold_out").order("name"),
    supabase.from("feasts").select("id, name, is_sold_out").order("name"),
    isOwner ? supabase.from("settings").select("key, value") : null,
    isOwner
      ? supabase
          .from("activity_logs")
          .select("id, actor_name, action, details, created_at")
          .order("created_at", { ascending: false })
          .limit(8)
      : null,
    supabase
      .from("orders")
      .select("status, payment_method, payment_status")
      .or(`status.in.(payment_pending,waiting,accepted,preparing,ready,out_for_delivery),updated_at.gte.${day}`),
    supabase
      .from("reservations")
      .select("status, starts_at")
      .in("status", ["pending", "confirmed", "arrived", "completed"])
      .gte("starts_at", day),
    can(staff.role, "manageInventory")
      ? supabase.from("ingredient_stock").select("name, stock, low_stock").eq("is_active", true).order("name")
      : null,
    can(staff.role, "viewReports") ? loadReport(supabase, 1) : null,
    isOwner
      ? supabase
          .from("app_errors")
          .select("id, at, path, message", { count: "exact" })
          .gte("at", dayAgo)
          .order("at", { ascending: false })
          .limit(5)
      : null,
  ]);
  const low = stock?.data?.filter((row) => Number(row.stock) <= Number(row.low_stock)) ?? [];
  if (dishes.error || feasts.error) throw new Error("The menu could not be read.");
  if (orders.error || bookings.error) throw new Error("The orders and bookings could not be read.");
  const bookingCounts = [
    { label: "Bookings today", tone: "blue" as const, art: "calendar" as const, value: bookings.data.filter((booking) => booking.starts_at < nextDay).length },
    { label: "Bookings to confirm", tone: "warning" as const, art: "hourglass" as const, value: bookings.data.filter((booking) => booking.status === "pending").length },
  ];
  const statuses = orders.data.map((order) => order.status);
  const orderCounts = [
    { label: "New orders", tone: "critical" as const, art: "bell" as const, value: statuses.filter((s) => s === "waiting" || s === "payment_pending").length },
    {
      label: "Payments to check",
      tone: "warning" as const,
      art: "mobile" as const,
      value: orders.data.filter(
        (order) => order.payment_method === "upi" && order.payment_status === "unpaid" && !["rejected", "cancelled"].includes(order.status),
      ).length,
    },
    { label: "In progress", tone: "orange" as const, art: "pot" as const, value: statuses.filter((s) => ["accepted", "preparing", "ready", "out_for_delivery"].includes(s)).length },
    { label: "Completed today", tone: "good" as const, art: "check" as const, value: statuses.filter((s) => s === "completed").length },
    { label: "Rejected or cancelled today", tone: "quiet" as const, art: "cross" as const, value: statuses.filter((s) => s === "rejected" || s === "cancelled").length },
  ];

  const soldOut = [...dishes.data, ...feasts.data].filter((entry) => entry.is_sold_out);
  const missing = settings?.data
    ? BUSINESS_DETAILS.filter(
        ({ key }) => (settings.data.find((row) => row.key === key)?.value ?? null) === null,
      )
    : [];
  const change = sales ? growth(sales.current.sales.total_paise, sales.previous.sales.total_paise) : null;
  const compared =
    change === null
      ? "nothing yesterday to compare with"
      : change === 0
        ? "the same as yesterday by this time"
        : `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}% on yesterday by this time`;

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Overview</h1>

      <ShopSwitches canChange={can(staff.role, "manageWebsite")} />

      {low.length ? (
        <Alert variant="destructive">
          <AlertTitle>Running low</AlertTitle>
          <AlertDescription>
            {low.map((row) => row.name).join(", ")}.{" "}
            <Link href="/admin/inventory" className="underline">
              Open inventory
            </Link>
          </AlertDescription>
        </Alert>
      ) : null}

      {problems?.data?.length ? (
        <Alert variant="destructive">
          <AlertTitle>
            The website had {problems.count} {problems.count === 1 ? "error" : "errors"} in the last day
          </AlertTitle>
          <AlertDescription>
            <ul>
              {problems.data.map((problem) => (
                <li key={problem.id} className="break-words">
                  {when.format(new Date(problem.at))} · {problem.path} · {problem.message}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      {missing.some(({ key }) => key === "upi_vpa") ? (
        <Alert variant="destructive">
          <AlertTitle>UPI payment is off</AlertTitle>
          <AlertDescription>
            No business UPI ID has been added, so customers cannot be asked to pay by UPI. The owner adds it under Settings.
          </AlertDescription>
        </Alert>
      ) : null}

      {sales ? (
        <Link href="/admin/reports?period=1d">
          <StatTile
            tone="good"
            art="coin"
            figure="Today’s sales"
            label="Today’s sales"
            value={formatPaise(sales.current.sales.total_paise)}
            note={`${sales.current.sales.orders} paid ${sales.current.sales.orders === 1 ? "order" : "orders"} · ${compared}`}
            large
          />
        </Link>
      ) : null}

      <Link href="/admin/orders" aria-label="Open orders" className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
        {orderCounts.map((count) => (
          <StatTile key={count.label} {...count} lit={count.value > 0} />
        ))}
      </Link>

      <Link href="/admin/bookings" aria-label="Open bookings" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {bookingCounts.map((count) => (
          <StatTile key={count.label} {...count} lit={count.value > 0} />
        ))}
      </Link>

      {staff.role === "cashier" ? (
        <p className="text-muted-foreground">
          Take orders under Orders and POS, seat guests under Bookings, and count the drawer under Closing.
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Sold out</CardTitle>
        </CardHeader>
        <CardContent>
          {soldOut.length ? (
            <ul className="list-disc pl-5">
              {soldOut.map((entry) => (
                <li key={entry.id}>{entry.name}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Everything on the menu is available.</p>
          )}
        </CardContent>
      </Card>

      {missing.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Details still needed from the owner</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <ul className="list-disc pl-5">
              {missing.map(({ key, label }) => (
                <li key={key}>{label}</li>
              ))}
            </ul>
            <p className="text-sm text-muted-foreground">
              These are empty on purpose. Fill in the address, phone, email and WhatsApp number under{" "}
              <Link href="/admin/website" className="underline">
                Website
              </Link>
              , and the rest under{" "}
              <Link href="/admin/settings" className="underline">
                Settings
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      ) : null}

      {activity ? (
        <Card>
          <CardHeader>
            <CardTitle>Recent changes</CardTitle>
          </CardHeader>
          <CardContent>
            {activity.data?.length ? (
              <ul className="flex flex-col gap-2">
                {activity.data.map((entry) => (
                  <li key={entry.id} className="text-sm">
                    <span className="font-semibold">{entry.actor_name}</span>{" "}
                    {describe(entry.action, entry.details)}
                    <span className="block text-muted-foreground">
                      {when.format(new Date(entry.created_at))}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">No changes recorded yet.</p>
            )}
          </CardContent>
        </Card>
      ) : null}

      {isOwner ? (
        <Link href="/admin/menu" className="font-semibold underline underline-offset-4">
          Manage the menu
        </Link>
      ) : null}
    </>
  );
}
