import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionForm, FormMessage, SubmitButton } from "@/components/admin/action-form";
import { TextAreaField, TextField } from "@/components/admin/fields";
import { requirePermission } from "@/lib/auth/session";
import { BOOKING_LABELS } from "@/lib/booking/status";
import { formatPaise } from "@/lib/money";
import { STATUS_LABELS, TYPE_LABELS } from "@/lib/orders/status";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation";
import { saveCustomer } from "../actions";

export const metadata: Metadata = { title: "Customer" };

const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default async function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  await requirePermission("manageCustomers");
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const supabase = await createClient();
  const { data: customer } = await supabase.from("customers").select("phone, updated_at").eq("id", id.data).maybeSingle();
  if (!customer) notFound();

  const [profile, orders, bookings] = await Promise.all([
    supabase.rpc("customer_list", { p_phone: customer.phone }),
    supabase
      .from("orders")
      .select("id, order_no, created_at, type, status, payment_status, total_paise")
      .eq("customer_phone", customer.phone)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("reservations")
      .select("id, booking_no, starts_at, guests, status, table_name")
      .eq("customer_phone", customer.phone)
      .order("starts_at", { ascending: false })
      .limit(20),
  ]);
  const person = profile.data?.[0];
  if (!person || orders.error || bookings.error) throw new Error("The customer could not be read.");

  return (
    <>
      <Link href="/admin/customers" className="font-semibold underline underline-offset-4">
        ← All customers
      </Link>
      <h1 className="font-heading text-2xl font-extrabold break-words">{person.name ?? "No name"}</h1>
      <p>
        <a className="inline-flex min-h-11 items-center font-semibold underline" href={`tel:${person.phone}`}>
          {person.phone}
        </a>
      </p>
      <dl className="grid grid-cols-3 gap-3">
        {[
          ["Spent", formatPaise(person.spend_paise)],
          ["Paid orders", person.orders],
          ["Bookings", person.bookings],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border p-3">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-xl font-extrabold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <ActionForm action={saveCustomer} aria-label="Allergies and notes" className="flex flex-col gap-3 rounded-xl border p-3">
        <input type="hidden" name="id" value={id.data} />
        <div key={customer.updated_at} className="flex flex-col gap-3">
          <TextField
            label="Allergies"
            name="allergies"
            maxLength={200}
            defaultValue={person.allergies}
            hint="Shown to the kitchen and counter on every order from this number."
          />
          <TextAreaField label="Notes" name="notes" maxLength={500} defaultValue={person.notes} hint="Not shown in the kitchen." />
        </div>
        <FormMessage />
        <SubmitButton className="self-start">Save</SubmitButton>
      </ActionForm>

      <section aria-label="Orders" className="flex flex-col gap-2">
        <h2 className="font-heading text-lg font-extrabold">Orders</h2>
        {orders.data.length ? (
          <ul className="divide-y rounded-xl border">
            {orders.data.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center gap-x-4 p-3">
                <Link href={`/admin/orders?order=${order.order_no}`} className="inline-flex min-h-11 items-center font-bold underline">
                  #{order.order_no}
                </Link>
                <span className="min-w-0 flex-1 text-sm">
                  {when.format(new Date(order.created_at))} · {TYPE_LABELS[order.type]} · {STATUS_LABELS[order.status]}
                  {order.payment_status === "paid" ? "" : " · not paid"}
                </span>
                <span className="font-bold tabular-nums">{formatPaise(order.total_paise)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">No orders.</p>
        )}
      </section>

      <section aria-label="Bookings" className="flex flex-col gap-2">
        <h2 className="font-heading text-lg font-extrabold">Bookings</h2>
        {bookings.data.length ? (
          <ul className="divide-y rounded-xl border">
            {bookings.data.map((booking) => (
              <li key={booking.id} className="p-3 text-sm">
                <span className="font-bold">#{booking.booking_no}</span> · {when.format(new Date(booking.starts_at))} ·{" "}
                {booking.guests} {booking.guests === 1 ? "guest" : "guests"} · {booking.table_name} ·{" "}
                {BOOKING_LABELS[booking.status]}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">No bookings.</p>
        )}
      </section>
    </>
  );
}
