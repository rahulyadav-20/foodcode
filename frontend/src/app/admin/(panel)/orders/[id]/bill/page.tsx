import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PrintButton } from "@/components/admin/print-button";
import { requirePermission } from "@/lib/auth/session";
import { formatPaise } from "@/lib/money";
import { upiRequest } from "@/lib/orders/load";
import { TYPE_LABELS, type OrderType } from "@/lib/orders/status";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation";

export const metadata: Metadata = { title: "Bill" };

type Bill = {
  order_no: number;
  type: OrderType;
  table: string | null;
  customer: string | null;
  lines: { name: string; options: string[]; quantity: number; line_paise: number }[];
  subtotal_paise: number;
  discount_paise: number;
  delivery_paise: number;
  gst_rate: number;
  gst_included: boolean;
  gst_paise: number;
  total_paise: number;
  business: Record<string, string | null>;
};

const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <p className={strong ? "flex justify-between gap-2 text-sm font-bold" : "flex justify-between gap-2"}>
      <span>{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </p>
  );
}

/** The bill, laid out for a 58 mm or 80 mm thermal printer. */
export default async function BillPage({ params }: PageProps<"/admin/orders/[id]/bill">) {
  await requirePermission("manageOrders");
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const supabase = await createClient();
  const [invoice, order, width] = await Promise.all([
    supabase.from("invoices").select("number, data, issued_at, cancelled_at, cancel_reason").eq("order_id", id.data).maybeSingle(),
    supabase.from("orders").select("order_no, total_paise, payment_status, payments(amount_paise)").eq("id", id.data).maybeSingle(),
    supabase.from("settings").select("value").eq("key", "printer_width_mm").maybeSingle(),
  ]);
  if (invoice.error || order.error) throw new Error("The bill could not be read.");
  if (!invoice.data || !order.data) notFound();

  const bill = invoice.data.data as unknown as Bill;
  const millimetres = Number(width.data?.value) === 58 ? 58 : 80;
  const business = (key: string) => bill.business[key] || null;
  const due = order.data.total_paise - order.data.payments.reduce((sum, row) => sum + row.amount_paise, 0);
  const paid = order.data.payment_status === "paid";
  const cancelled = invoice.data.cancelled_at !== null;
  const upi = !paid && !cancelled ? await upiRequest(order.data.order_no, due) : null;
  // Half the tax is central and half the state's.
  const central = Math.floor(bill.gst_paise / 2);
  const half = `${Number(bill.gst_rate) / 2}%`;

  return (
    <>
      {/* Only the bill goes to the printer, on a roll as wide as the paper. */}
      <style>{`@page { size: ${millimetres}mm auto; margin: 0 }
@media print { body * { visibility: hidden } #bill, #bill * { visibility: visible } #bill { position: absolute; left: 0; top: 0; border: 0 } }`}</style>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href="/admin/orders" className="underline underline-offset-4">
          ← Orders
        </Link>
        <PrintButton>Print {millimetres} mm bill</PrintButton>
      </div>

      <article
        id="bill"
        data-testid="bill"
        style={{ width: `${millimetres}mm` }}
        className="mx-auto flex flex-col gap-1 border bg-white p-[3mm] font-mono text-xs text-black"
      >
        <header className="text-center">
          <p className="text-base font-bold">{business("restaurant_name") ?? "FOOD CODE"}</p>
          {business("address") ? <p>{business("address")}</p> : null}
          {business("phone") ? <p>Phone {business("phone")}</p> : null}
          {business("gstin") ? <p>GSTIN {business("gstin")}</p> : null}
          {business("fssai_number") ? <p>FSSAI {business("fssai_number")}</p> : null}
          <p className="mt-1 font-bold uppercase">{business("gstin") ? "Tax invoice" : "Bill"}</p>
        </header>
        {cancelled ? (
          <p className="border-2 border-black py-1 text-center font-bold uppercase">
            Cancelled: {invoice.data.cancel_reason}
          </p>
        ) : null}
        <div className="border-y border-dashed border-black py-1">
          <Row label="No." value={invoice.data.number} />
          <Row label="Date" value={when.format(new Date(invoice.data.issued_at))} />
          <Row label={`Order #${bill.order_no}`} value={[TYPE_LABELS[bill.type], bill.table].filter(Boolean).join(", ")} />
          {bill.customer ? <Row label="Customer" value={bill.customer} /> : null}
        </div>
        <ul>
          {bill.lines.map((line, i) => (
            <li key={i}>
              <Row label={`${line.quantity} x ${line.name}`} value={formatPaise(line.line_paise)} />
              {line.options.length ? <p className="pl-3">{line.options.join(", ")}</p> : null}
            </li>
          ))}
        </ul>
        <div className="border-t border-dashed border-black pt-1">
          <Row label="Food" value={formatPaise(bill.subtotal_paise)} />
          {bill.discount_paise ? <Row label="Discount" value={`-${formatPaise(bill.discount_paise)}`} /> : null}
          {bill.delivery_paise ? <Row label="Delivery" value={formatPaise(bill.delivery_paise)} /> : null}
          {bill.gst_paise ? (
            <>
              <Row label={`${bill.gst_included ? "Includes " : ""}CGST ${half}`} value={formatPaise(central)} />
              <Row label={`${bill.gst_included ? "Includes " : ""}SGST ${half}`} value={formatPaise(bill.gst_paise - central)} />
            </>
          ) : null}
          <Row label="Total" value={formatPaise(bill.total_paise)} strong />
          {cancelled ? null : <Row label={paid ? "Paid" : "To pay"} value={formatPaise(paid ? bill.total_paise : due)} />}
        </div>
        {upi ? (
          <div className="flex flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- made on the server, nothing to optimise */}
            <img src={upi.qr} alt={`UPI QR code to pay ${formatPaise(due)}`} width={160} height={160} />
            <p>Scan to pay {formatPaise(due)} by UPI</p>
          </div>
        ) : null}
        <p className="text-center">Thank you. Visit again.</p>
      </article>
    </>
  );
}
