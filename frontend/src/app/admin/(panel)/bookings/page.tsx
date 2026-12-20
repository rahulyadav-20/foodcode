import type { Metadata } from "next";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { BookingCard, type AdminBooking } from "@/components/admin/booking-card";
import { SelectField, TextField } from "@/components/admin/fields";
import { LiveFloor, type Session } from "@/components/admin/live-floor";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/session";
import { addDays, dateIST, slotTimes, type Hours } from "@/lib/booking/slots";
import { OCCASIONS } from "@/lib/booking/status";
import { startOfBusinessDay } from "@/lib/orders/time";
import { formatTime } from "@/lib/site/hours";
import { createClient } from "@/lib/supabase/server";
import { addBooking } from "./actions";

export const metadata: Metadata = { title: "Bookings" };

const FIELDS =
  "id, booking_no, source, status, table_id, table_name, starts_at, ends_at, guests, customer_name, customer_phone, occasion, requests, reason";

export default async function BookingsPage() {
  await requirePermission("manageBookings");
  const supabase = await createClient();
  const [tables, sessions, live, done, hoursRow] = await Promise.all([
    supabase.from("restaurant_tables").select("id, name, seats, floor_x, floor_y").eq("is_active", true).order("name"),
    supabase.from("table_sessions").select("id, table_id, guests, opened_at, billing_at").is("closed_at", null),
    supabase.from("reservations").select(FIELDS).in("status", ["pending", "confirmed", "arrived"]).order("starts_at"),
    supabase
      .from("reservations")
      .select(FIELDS)
      .in("status", ["completed", "cancelled", "no_show"])
      .gte("updated_at", startOfBusinessDay())
      .order("updated_at", { ascending: false })
      .limit(30),
    supabase.from("settings").select("value").eq("key", "opening_hours").maybeSingle(),
  ]);
  if (tables.error || sessions.error || live.error || done.error) throw new Error("The bookings could not be read.");

  const current = new Date();
  const now = current.getTime();
  const bookings = live.data as AdminBooking[];
  const past = (booking: AdminBooking) => Date.parse(booking.ends_at) <= now;
  const sections = [
    {
      title: "To confirm",
      empty: "No requests are waiting.",
      list: bookings.filter((b) => b.status === "pending" && !past(b)),
    },
    { title: "At the table", empty: null, list: bookings.filter((b) => b.status === "arrived") },
    { title: "Not marked", empty: null, list: bookings.filter((b) => b.status !== "arrived" && past(b)) },
    { title: "Coming up", empty: "No bookings are coming up.", list: bookings.filter((b) => b.status === "confirmed" && !past(b)) },
    { title: "Finished today", empty: null, list: done.data as AdminBooking[] },
  ];
  const today = dateIST(current);
  const times = slotTimes((hoursRow.data?.value as Hours) ?? null);
  const floor = tables.data.map((table) => ({ ...table, x: table.floor_x, y: table.floor_y }));
  const show = ({ title, empty, list }: (typeof sections)[number]) =>
    list.length || empty ? (
      <section key={title} aria-label={title} className="flex flex-col gap-3">
        <h2 className="font-heading text-xl font-extrabold">
          {title} {list.length ? <span className="text-muted-foreground">({list.length})</span> : null}
        </h2>
        {list.length === 0 ? <p className="text-muted-foreground">{empty}</p> : null}
        {list.map((booking) => (
          <BookingCard key={booking.id} booking={booking} now={now} />
        ))}
      </section>
    ) : null;
  // Requests waiting for a yes come before the tables, while there are any.
  const [toConfirm, ...rest] = sections;

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Bookings</h1>

      {toConfirm.list.length ? show(toConfirm) : null}

      <section aria-label="Floor now" className="flex flex-col gap-3">
        <h2 className="font-heading text-xl font-extrabold">Floor now</h2>
        <LiveFloor tables={floor} sessions={sessions.data as Session[]} bookings={bookings} now={now} />
      </section>

      {toConfirm.list.length ? null : show(toConfirm)}
      {rest.map(show)}

      <Card>
        <CardHeader>
          <CardTitle>Take a booking</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionForm action={addBooking} resetOnSuccess aria-label="Take a booking" className="grid gap-3 sm:grid-cols-4 sm:items-end">
            {/* One key for one booking, so a double press cannot make two. */}
            <input type="hidden" name="key" value={crypto.randomUUID()} />
            <TextField label="Date" name="date" type="date" min={today} max={addDays(today, 59)} defaultValue={today} required />
            <SelectField label="Time" name="time" defaultValue="">
              <option value="" disabled>
                Choose
              </option>
              {times.map((time) => (
                <option key={time} value={time}>
                  {formatTime(time)}
                </option>
              ))}
            </SelectField>
            <SelectField label="Table" name="tableId">
              {tables.data.map((table) => (
                <option key={table.id} value={table.id}>
                  {table.name} ({table.seats} seats)
                </option>
              ))}
            </SelectField>
            <TextField label="Guests" name="guests" type="number" min={1} max={20} defaultValue={2} required />
            <TextField label="Guest name" name="name" maxLength={60} required className="sm:col-span-2" />
            <TextField label="Guest mobile" name="phone" type="tel" maxLength={20} required className="sm:col-span-2" />
            <SelectField label="Occasion" name="occasion" className="sm:col-span-1" defaultValue="">
              <option value="">None</option>
              {OCCASIONS.map((occasion) => (
                <option key={occasion}>{occasion}</option>
              ))}
            </SelectField>
            <TextField label="Requests" name="requests" maxLength={300} className="sm:col-span-3" />
            <SubmitButton pendingText="Booking…" className="sm:justify-self-start">
              Add booking
            </SubmitButton>
            <FormMessage className="sm:col-span-4" />
          </ActionForm>
        </CardContent>
      </Card>
    </>
  );
}
