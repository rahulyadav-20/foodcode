import "server-only";

import type { createClient } from "@/lib/supabase/server";
import type { Channel } from "./channels";
import { periodRange } from "./periods";
import type { Report } from "./report";

/**
 * This period and the one before it, read as the signed-in staff member. The
 * database leaves profit out for anyone but the owner. No channels means all.
 */
export async function loadReport(supabase: Awaited<ReturnType<typeof createClient>>, days: number, channels: Channel[] = []) {
  const range = periodRange(days);
  const only = channels.length ? { p_channels: channels } : {};
  const [now, before] = await Promise.all([
    supabase.rpc("report", { p_from: range.from, p_to: range.to, ...only }),
    supabase.rpc("report", { p_from: range.previousFrom, p_to: range.previousTo, ...only }),
  ]);
  if (now.error || before.error) throw new Error("The report could not be read.");
  return { current: now.data as unknown as Report, previous: before.data as unknown as Report, range };
}
