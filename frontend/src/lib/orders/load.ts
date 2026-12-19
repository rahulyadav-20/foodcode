import "server-only";

import { connection } from "next/server";
import QRCode from "qrcode";

import { upiFrom, upiLink } from "@/lib/payments";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * An order for whoever holds its private link. No name or phone number is
 * returned, in case the link is passed on.
 */
export async function orderByToken(token: string) {
  await connection();
  const { data, error } = await createAdminClient()
    .from("orders")
    .select(
      "id, order_no, type, status, payment_method, payment_status, table_name, total_paise, discount_paise, delivery_paise, coupon_code, utr, via_whatsapp, reason, created_at, cook_minutes, cooking_started_at, order_items(id, name, options, quantity, line_paise, sort_order)",
    )
    .eq("tracking_token", token)
    .order("sort_order", { referencedTable: "order_items" })
    .maybeSingle();
  if (error) throw new Error("The order could not be read.");
  if (!data) return null;
  const { id, utr, ...order } = data;
  const db = createAdminClient();
  const [rated, paid] = await Promise.all([
    db.from("feedback").select("rating").eq("order_id", id).maybeSingle(),
    db.from("payments").select("amount_paise").eq("order_id", id),
  ]);
  const duePaise = order.total_paise - (paid.data ?? []).reduce((sum, row) => sum + row.amount_paise, 0);
  return {
    ...order,
    rating: rated.data?.rating ?? null,
    duePaise,
    // Only the last digits: enough to recognise, not enough to reuse.
    utrEnding: utr ? utr.slice(-4) : null,
  };
}

/** What a customer needs to pay one order by UPI. Null until the owner has set it up. */
export async function upiRequest(orderNo: number, paise: number) {
  const { data } = await createAdminClient().from("settings").select("key, value").in("key", ["upi_vpa", "upi_payee_name"]);
  const upi = upiFrom(data ?? []);
  if (!upi || paise <= 0) return null;
  const link = upiLink({ ...upi, paise, orderNo });
  return { ...upi, link, qr: await QRCode.toDataURL(link, { margin: 2, width: 480 }) };
}
