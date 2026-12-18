import "server-only";

import { connection } from "next/server";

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
      "id, order_no, type, status, payment_method, payment_status, table_name, total_paise, discount_paise, coupon_code, reason, created_at, order_items(id, name, options, quantity, line_paise, sort_order)",
    )
    .eq("tracking_token", token)
    .order("sort_order", { referencedTable: "order_items" })
    .maybeSingle();
  if (error) throw new Error("The order could not be read.");
  if (!data) return null;
  const { id, ...order } = data;
  const rated = await createAdminClient().from("feedback").select("rating").eq("order_id", id).maybeSingle();
  return { ...order, rating: rated.data?.rating ?? null };
}
