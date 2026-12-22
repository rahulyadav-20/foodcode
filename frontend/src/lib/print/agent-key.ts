import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

/*
 * The key for the helper program that prints to a network printer. Only a hash of it
 * is kept, so the key can be seen once, when it is made.
 */

export const KEY_SETTING = "printer_agent_key_hash";

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export function newKey() {
  return `fcp_${randomBytes(24).toString("hex")}`;
}

/** True when the header carries the key that is saved. */
export async function keyMatches(db: SupabaseClient<Database>, header: string | null): Promise<boolean> {
  const given = /^Bearer\s+(\S{20,200})$/.exec(header ?? "")?.[1];
  if (!given) return false;
  const saved = (await db.from("settings").select("value").eq("key", KEY_SETTING).maybeSingle()).data?.value;
  if (typeof saved !== "string" || saved.length !== 64) return false;
  const a = Buffer.from(hashKey(given));
  const b = Buffer.from(saved);
  return a.length === b.length && timingSafeEqual(a, b);
}
