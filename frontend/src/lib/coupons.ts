import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

/** Whether any code could be used today. With none, no screen asks for one. */
export async function hasActiveCoupons(db: SupabaseClient<Database>): Promise<boolean> {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const { count, error } = await db
    .from("coupons")
    .select("id", { count: "exact", head: true })
    .eq("is_active", true)
    .or(`starts_on.is.null,starts_on.lte.${today}`)
    .or(`ends_on.is.null,ends_on.gte.${today}`);
  // If it cannot be told, the box stays: the database checks every code anyway.
  return error ? true : (count ?? 0) > 0;
}
