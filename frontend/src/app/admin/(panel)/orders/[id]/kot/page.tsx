import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PrintButton } from "@/components/admin/print-button";
import { requirePermission } from "@/lib/auth/session";
import { loadTicket } from "@/lib/print/ticket";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation";
import { SendToPrinter } from "./send-to-printer";

export const metadata: Metadata = { title: "KOT" };

const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

/** The kitchen order ticket, laid out for a 58 mm or 80 mm thermal printer. No prices. */
export default async function KotPage({ params }: PageProps<"/admin/orders/[id]/kot">) {
  await requirePermission("manageOrders");
  const id = idSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const loaded = await loadTicket(await createClient(), id.data);
  if (!loaded) notFound();
  const { ticket, noKot } = loaded;
  const millimetres = ticket.widthMm;
  const where = ticket.where;

  return (
    <>
      <style>{`@page { size: ${millimetres}mm auto; margin: 0 }
@media print { body * { visibility: hidden } #kot, #kot * { visibility: visible } #kot { position: absolute; left: 0; top: 0; border: 0 } }`}</style>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href="/admin/orders" className="underline underline-offset-4">
          ← Orders
        </Link>
        {noKot ? null : (
          <>
            <PrintButton>Print {millimetres} mm KOT</PrintButton>
            <SendToPrinter ticket={ticket} />
          </>
        )}
      </div>

      {noKot ? (
        <p className="rounded-xl border p-4 font-semibold print:hidden">
          Order #{ticket.number} was a bill only. It was not sent to the kitchen, so it has no KOT.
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
            <p className="text-3xl font-extrabold">KOT #{ticket.number}</p>
            <p className="text-lg font-bold">{where}</p>
            <p className="text-xs">{when.format(new Date(ticket.at))}</p>
          </header>
          <ul className="flex flex-col gap-1 border-y border-dashed border-black py-2">
            {ticket.items.map((item, i) => (
              <li key={i} className="text-base font-bold">
                {item.qty} x {item.name}
                {item.options.length ? <span className="block pl-4 text-sm font-semibold">{item.options.join(", ")}</span> : null}
              </li>
            ))}
          </ul>
          {ticket.allergy ? <p className="border-2 border-black p-1 font-bold uppercase">Allergy: {ticket.allergy}</p> : null}
          {ticket.note ? <p className="border border-black p-1 font-bold">Note: {ticket.note}</p> : null}
          {ticket.cookMinutes ? <p className="text-center text-xs">Cooking time {ticket.cookMinutes} min</p> : null}
        </article>
      )}
    </>
  );
}
