import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { formatPaise } from "@/lib/money";
import { businessDate } from "@/lib/orders/time";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  await requirePermission("manageCustomers");
  const asked = (await searchParams).search;
  const search = typeof asked === "string" ? asked.slice(0, 60).trim() : "";
  const supabase = await createClient();
  const { data: found, error } = await supabase.rpc("customer_list", { p_search: search });
  if (error) throw new Error("The customers could not be read.");

  // The list is by phone number; the link to each one is by its id.
  const ids = found.length
    ? await supabase.from("customers").select("id, phone").in("phone", found.map((row) => row.phone))
    : null;
  if (ids?.error) throw new Error("The customers could not be read.");
  const idOf = new Map(ids?.data?.map((row) => [row.phone, row.id]));

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Customers</h1>
      <p className="text-sm text-muted-foreground">
        Everyone who has ordered or booked with a mobile number. Spend is money received, less refunds.
      </p>

      {/* A plain form: the search goes into the address. */}
      <form className="flex flex-wrap items-end gap-2" action="/admin/customers">
        <Input
          name="search"
          defaultValue={search}
          key={search}
          maxLength={60}
          aria-label="Search by name or number"
          placeholder="Name or number"
          className="w-64 max-w-full"
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>

      {found.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center font-semibold">
          {search ? "No customer matches." : "No customers yet. They appear with their first order or booking."}
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {found.map((customer) => (
            <li key={customer.phone}>
              <Link
                href={`/admin/customers/${idOf.get(customer.phone)}`}
                className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 p-3 hover:bg-muted/50"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-bold break-words">{customer.name ?? "No name"}</span>
                  <span className="block text-sm text-muted-foreground">
                    {customer.phone.slice(3)}
                    {customer.last_seen ? ` · last ${businessDate(customer.last_seen)}` : ""}
                  </span>
                  {customer.allergies ? (
                    <span className="block text-sm font-bold text-destructive">Allergy: {customer.allergies}</span>
                  ) : null}
                </span>
                <span className="text-right">
                  <span className="block font-bold tabular-nums">{formatPaise(customer.spend_paise)}</span>
                  <span className="block text-sm text-muted-foreground">
                    {customer.orders} {customer.orders === 1 ? "order" : "orders"}
                    {customer.bookings ? ` · ${customer.bookings} ${customer.bookings === 1 ? "booking" : "bookings"}` : ""}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {found.length === 100 ? <p className="text-sm text-muted-foreground">The latest 100. Search to find others.</p> : null}
    </>
  );
}
