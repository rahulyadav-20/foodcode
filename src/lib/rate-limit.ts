import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Counted in the database, so the limit holds across every server instance.
 * If the count cannot be read, the attempt is refused.
 */
export async function withinRateLimit(key: string, max: number, windowSeconds: number) {
  const { data, error } = await createAdminClient().rpc("consume_rate_limit", {
    p_key: key,
    p_max: max,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("Rate limit check failed:", error.message);
    return false;
  }
  return data === true;
}

export async function clearRateLimit(key: string) {
  await createAdminClient().from("rate_limits").delete().eq("key", key);
}
