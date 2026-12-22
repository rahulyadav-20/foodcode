import type { SupabaseClient } from "@supabase/supabase-js";

import { APP_LABELS, isApp, TYPE_LABELS } from "@/lib/orders/status";
import type { Database } from "@/lib/supabase/database.types";

/** What the kitchen needs to cook an order. No prices. */
export type Ticket = {
  /** The order's number, or a temporary one such as "OFF-3" for an order taken without internet. */
  number: string;
  /** Table, Takeaway, or the delivery app and its reference. */
  where: string;
  /** When it was taken, as an ISO time. */
  at: string;
  items: { qty: number; name: string; options: string[] }[];
  allergy: string | null;
  note: string | null;
  cookMinutes: number | null;
  /** The width of the paper roll. */
  widthMm: 58 | 80;
};

export type LoadedTicket = { ticket: Ticket; noKot: boolean; status: string };

export function paperWidth(value: unknown): 58 | 80 {
  return Number(value) === 58 ? 58 : 80;
}

/** Reads one order for printing. Null when there is no such order. */
export async function loadTicket(db: SupabaseClient<Database>, id: string): Promise<LoadedTicket | null> {
  const [order, width] = await Promise.all([
    db
      .from("orders")
      .select(
        "order_no, type, status, table_name, app, app_ref, note, customer_phone, no_kot, created_at, cook_minutes, order_items(name, options, quantity, sort_order)",
      )
      .eq("id", id)
      .order("sort_order", { referencedTable: "order_items" })
      .maybeSingle(),
    db.from("settings").select("value").eq("key", "printer_width_mm").maybeSingle(),
  ]);
  if (order.error) throw new Error("The order could not be read.");
  const data = order.data;
  if (!data) return null;
  const allergy = data.customer_phone
    ? (await db.from("customers").select("allergies").eq("phone", data.customer_phone).maybeSingle()).data?.allergies
    : null;
  return {
    noKot: data.no_kot,
    status: data.status,
    ticket: {
      number: String(data.order_no),
      where: data.app && isApp(data.app) ? `${APP_LABELS[data.app]} · ${data.app_ref}` : (data.table_name ?? TYPE_LABELS[data.type]),
      at: data.created_at,
      items: data.order_items.map((item) => ({ qty: item.quantity, name: item.name, options: item.options })),
      allergy: allergy || null,
      note: data.note || null,
      cookMinutes: data.cook_minutes,
      widthMm: paperWidth(width.data?.value),
    },
  };
}
