import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can, homePathFor } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/session";
import { formatPaise } from "@/lib/money";
import { startOfDayIST } from "@/lib/orders/time";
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
  if (action === "setting_changed") return "changed a setting";
  const order = `order #${d.order_no}`;
  if (action === "discount_given") return `gave ${formatPaise(Number(d.discount_paise))} off ${order}`;
  if (action === "payment_received") return `recorded ${formatPaise(Number(d.total_paise))} for ${order}`;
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
  const day = startOfDayIST();
  const nextDay = new Date(Date.parse(day) + 86_400_000).toISOString();
  const [dishes, feasts, settings, activity, orders, bookings, stock] = await Promise.all([
    supabase.from("menu_items").select("id, name, is_sold_out, is_active").order("name"),
    supabase.from("feasts").select("id, name, is_sold_out, is_active").order("name"),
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
      .select("status")
      .or(`status.in.(payment_pending,waiting,accepted,preparing,ready,out_for_delivery),updated_at.gte.${day}`),
    supabase
      .from("reservations")
      .select("status, starts_at")
      .in("status", ["pending", "confirmed", "arrived", "completed"])
      .gte("starts_at", day),
    can(staff.role, "manageInventory")
      ? supabase.from("ingredient_stock").select("name, stock, low_stock").eq("is_active", true).order("name")
      : null,
  ]);
  const low = stock?.data?.filter((row) => Number(row.stock) <= Number(row.low_stock)) ?? [];
  if (dishes.error || feasts.error) throw new Error("The menu could not be read.");
  if (orders.error || bookings.error) throw new Error("The orders and bookings could not be read.");
  const bookingCounts = [
    { label: "Bookings today", value: bookings.data.filter((booking) => booking.starts_at < nextDay).length },
    { label: "Bookings to confirm", value: bookings.data.filter((booking) => booking.status === "pending").length },
  ];
  const statuses = orders.data.map((order) => order.status);
  const orderCounts = [
    { label: "New orders", value: statuses.filter((s) => s === "waiting" || s === "payment_pending").length },
    { label: "In progress", value: statuses.filter((s) => ["accepted", "preparing", "ready", "out_for_delivery"].includes(s)).length },
    { label: "Completed today", value: statuses.filter((s) => s === "completed").length },
    { label: "Rejected or cancelled today", value: statuses.filter((s) => s === "rejected" || s === "cancelled").length },
  ];

  const soldOut = [...dishes.data, ...feasts.data].filter((entry) => entry.is_sold_out);
  const missing = settings?.data
    ? BUSINESS_DETAILS.filter(
        ({ key }) => (settings.data.find((row) => row.key === key)?.value ?? null) === null,
      )
    : [];
  const counts = [
    { label: "Dishes", value: dishes.data.length },
    { label: "Feasts", value: feasts.data.length },
    { label: "Sold out now", value: soldOut.length },
    { label: "Hidden dishes", value: dishes.data.filter((d) => !d.is_active).length },
  ];

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Overview</h1>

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

      {missing.some(({ key }) => key === "upi_vpa") ? (
        <Alert variant="destructive">
          <AlertTitle>UPI payment is off</AlertTitle>
          <AlertDescription>
            No business UPI ID has been added, so customers cannot be asked to pay by UPI.
          </AlertDescription>
        </Alert>
      ) : null}

      <Link href="/admin/orders" aria-label="Open orders" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {orderCounts.map(({ label, value }) => (
          <Card key={label}>
            <CardContent>
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="font-heading text-3xl font-extrabold">{value}</p>
            </CardContent>
          </Card>
        ))}
      </Link>

      <Link href="/admin/bookings" aria-label="Open bookings" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {bookingCounts.map(({ label, value }) => (
          <Card key={label}>
            <CardContent>
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="font-heading text-3xl font-extrabold">{value}</p>
            </CardContent>
          </Card>
        ))}
      </Link>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {counts.map(({ label, value }) => (
          <Card key={label}>
            <CardContent>
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="font-heading text-3xl font-extrabold">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {staff.role === "cashier" ? (
        <p className="text-muted-foreground">
          Take orders under Orders and POS, and seat guests under Bookings. Day closing arrives in a later phase.
        </p>
      ) : null}

      {can(staff.role, "viewReports") ? (
        <Link href="/admin/reports?period=1d" className="self-start font-semibold underline underline-offset-4">
          Today’s sales and reports
        </Link>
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
              These are empty on purpose. Fill in the address, phone, email, WhatsApp number and delivery under Website. The
              others are added with later phases.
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
