import type { SupabaseClient } from "@supabase/supabase-js";

import type { Watch } from "@/lib/auth/roles";
import type { Database } from "@/lib/supabase/database.types";

/** What an open screen is told of: ids to ring for, and the latest change. */
export type News = { orders: string[]; bookings: string[]; ping: number };

type Db = SupabaseClient<Database>;

async function orders(supabase: Db, watch: Watch): Promise<string[] | null> {
  if (watch === "rider") {
    const { data } = await supabase.rpc("rider_orders");
    const mine = (data as unknown as { orders: { id: string; status: string; mine: boolean }[] } | null)?.orders;
    // Keyed by why it rings, so a delivery given to them rings again when it is ready.
    return mine
      ? mine.flatMap((o) => [
          ...(o.status === "ready" ? [`ready ${o.id}`] : []),
          ...(o.mine && o.status !== "ready" && o.status !== "out_for_delivery" ? [`mine ${o.id}`] : []),
        ])
      : null;
  }
  if (watch === "counter") {
    // One waiting for its UPI payment is new too: someone has to check the money.
    const { data } = await supabase.from("orders").select("id").in("status", ["waiting", "payment_pending"]);
    return data?.map((order) => order.id) ?? null;
  }
  const { data } = await supabase.rpc("kitchen_orders");
  if (!data) return null;
  const cooking = data as { id: string; status: string; cook_minutes: number; cooking_since: string | null }[];
  // It rings for a new order, and again when one runs out of cooking time.
  return cooking.flatMap((o) => {
    if (o.status === "accepted") return [o.id];
    const late = o.status === "preparing" && o.cooking_since && Date.parse(o.cooking_since) + o.cook_minutes * 60_000 <= Date.now();
    return late ? [`late ${o.id}`] : [];
  });
}

async function bookings(supabase: Db, watch: Watch): Promise<string[] | null> {
  if (watch !== "counter") return [];
  const { data } = await supabase
    .from("reservations")
    .select("id")
    .eq("status", "pending")
    .gt("ends_at", new Date().toISOString());
  return data?.map((booking) => booking.id) ?? null;
}

/** Null when it could not be read, which is not the same as nothing new. */
export async function whatIsNew(supabase: Db, watch: Watch): Promise<News | null> {
  const [waiting, requests, ping] = await Promise.all([
    orders(supabase, watch),
    bookings(supabase, watch),
    supabase.from("order_pings").select("id").order("id", { ascending: false }).limit(1).maybeSingle(),
  ]);
  return waiting && requests ? { orders: waiting, bookings: requests, ping: ping.data?.id ?? 0 } : null;
}
