import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PrintButton } from "@/components/admin/print-button";
import { requirePermission } from "@/lib/auth/session";
import { APP_LABELS, isApp, TYPE_LABELS } from "@/lib/orders/status";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation";

export const metadata: Metadata = { title: "KOT" };

const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

/** The kitchen order ticket, laid out for a 58 mm or 80 mm thermal printer. No prices. */
export default async function KotPage({ params }: PageProps<"/admin/orders/[id]/kot">) {
  await requirePermission("manageOrders");
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const supabase = await createClient();
  const [order, width] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "order_no, type, status, table_name, app, app_ref, note, customer_name, customer_phone, no_kot, created_at, cook_minutes, order_items(name, options, quantity, sort_order)",
      )
      .eq("id", id.data)
      .order("sort_order", { referencedTable: "order_items" })
      .maybeSingle(),
    supabase.from("settings").select("value").eq("key", "printer_width_mm").maybeSingle(),
  ]);
  if (order.error) throw new Error("The order could not be read.");
  if (!order.data) notFound();

  const data = order.data;
  const millimetres = Number(width.data?.value) === 58 ? 58 : 80;
  const allergy = data.customer_phone
    ? (await supabase.from("customers").select("allergies").eq("phone", data.customer_phone).maybeSingle()).data?.allergies
    : null;
  const where = data.app && isApp(data.app) ? `${APP_LABELS[data.app]} · ${data.app_ref}` : (data.table_name ?? TYPE_LABELS[data.type]);

  return (
    <>
      <style>{`@page { size: ${millimetres}mm auto; margin: 0 }
@media print { body * { visibility: hidden } #kot, #kot * { visibility: visible } #kot { position: absolute; left: 0; top: 0; border: 0 } }`}</style>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href="/admin/orders" className="underline underline-offset-4">
          ← Orders
        </Link>
        {data.no_kot ? null : <PrintButton>Print {millimetres} mm KOT</PrintButton>}
      </div>

      {data.no_kot ? (
        <p className="rounded-xl border p-4 font-semibold print:hidden">
          Order #{data.order_no} was a bill only. It was not sent to the kitchen, so it has no KOT.
        </p>
      ) : (
        <article
          id="kot"
          data-testid="kot"
          style={{ width: `${millimetres}mm` }}
          className="mx-auto flex flex-col gap-1 border bg-white p-[3mm] font-mono text-sm text-black"
        >
          <header className="text-center">
            <p className="text-xs font-bold uppercase">Kitchen order ticket</p>
            <p className="text-3xl font-extrabold">KOT #{data.order_no}</p>
            <p className="text-lg font-bold">{where}</p>
            <p className="text-xs">{when.format(new Date(data.created_at))}</p>
          </header>
          <ul className="flex flex-col gap-1 border-y border-dashed border-black py-2">
            {data.order_items.map((item, i) => (
              <li key={i} className="text-base font-bold">
                {item.quantity} x {item.name}
                {item.options.length ? <span className="block pl-4 text-sm font-semibold">{item.options.join(", ")}</span> : null}
              </li>
            ))}
          </ul>
          {allergy ? <p className="border-2 border-black p-1 font-bold uppercase">Allergy: {allergy}</p> : null}
          {data.note ? <p className="border border-black p-1 font-bold">Note: {data.note}</p> : null}
          <p className="text-center text-xs">Cooking time {data.cook_minutes} min</p>
        </article>
      )}
    </>
  );
}
