import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { can, homePathFor } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/session";
import { formatPaise } from "@/lib/money";
import { BUSINESS_DETAILS } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Overview" };

function describe(action: string, details: unknown): string {
  const d = (details ?? {}) as Record<string, unknown>;
  if (action === "price_changed") {
    return `changed the price of ${d.name} from ${formatPaise(Number(d.from_paise))} to ${formatPaise(Number(d.to_paise))}`;
  }
  if (action === "staff_created") return `created a staff account for ${d.name}`;
  if (action === "staff_updated") return `updated the staff account of ${d.name}`;
  if (action === "setting_changed") return "changed a setting";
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
  const [dishes, feasts, settings, activity] = await Promise.all([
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
  ]);
  if (dishes.error || feasts.error) throw new Error("The menu could not be read.");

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

      {missing.some(({ key }) => key === "upi_vpa") ? (
        <Alert variant="destructive">
          <AlertTitle>UPI payment is off</AlertTitle>
          <AlertDescription>
            No business UPI ID has been added, so customers cannot be asked to pay by UPI.
          </AlertDescription>
        </Alert>
      ) : null}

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
          Billing, orders and bookings are not built yet. They arrive in later phases.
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
              These are empty on purpose. A settings screen to fill them in is not built yet.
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
