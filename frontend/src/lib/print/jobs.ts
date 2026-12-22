import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";
import { loadTicket, type Ticket } from "./ticket";

type Db = SupabaseClient<Database>;

/** Orders still waiting for a kitchen ticket. Asking changes nothing. */
export async function readyIds(db: Db): Promise<string[] | null> {
  const { data, error } = await db.rpc("kot_ready", { p_limit: 5 });
  return error ? null : data.map((row) => row.id);
}

export type Claimed = { ok: true; id: string; ticket: Ticket } | { ok: false; reason: "taken" | "missing" | "failed" };

/** Takes one order's ticket, so no other printer prints it too. */
export async function claim(db: Db, id: string): Promise<Claimed> {
  const taken = await db.rpc("claim_kot", { p_order_id: id });
  if (taken.error) return { ok: false, reason: "failed" };
  if (!taken.data) return { ok: false, reason: "taken" };
  const loaded = await loadTicket(db, id).catch(() => null);
  // Cannot be read: let it go, so a printer may try again in a minute.
  if (!loaded || loaded.noKot) return { ok: false, reason: loaded ? "taken" : "missing" };
  return { ok: true, id, ticket: loaded.ticket };
}

export async function finish(db: Db, id: string): Promise<boolean> {
  return !(await db.rpc("finish_kot", { p_order_id: id })).error;
}
