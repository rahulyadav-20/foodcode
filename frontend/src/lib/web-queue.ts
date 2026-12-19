import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/*
 * How many website orders and bookings may wait for staff at once. Request limits
 * can be dodged with made-up addresses and numbers; these cannot, so a bot fills
 * at most this many places. Only recent ones count, so forgotten ones do not shut
 * the website for good.
 */
export const ORDER_QUEUE = { perPhone: 3, total: 25, hours: 3 };
export const BOOKING_QUEUE = { perPhone: 3, total: 15, hours: 24 };

const since = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

/** Why another order cannot be taken just now, or null. */
export async function orderQueueFull(phone: string, key: string): Promise<string | null> {
  const waiting = () =>
    createAdminClient()
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("source", "web")
      .in("status", ["payment_pending", "waiting"])
      .gt("created_at", since(ORDER_QUEUE.hours))
      // The same order sent again is not another one.
      .neq("idempotency_key", key);
  const [own, all] = await Promise.all([waiting().eq("customer_phone", phone), waiting()]);
  if (own.error || all.error) return "Your order could not be checked. Please try again.";
  if ((own.count ?? 0) >= ORDER_QUEUE.perPhone) {
    return `You already have ${ORDER_QUEUE.perPhone} orders waiting. Please call us to add more.`;
  }
  if ((all.count ?? 0) >= ORDER_QUEUE.total) return "We have too many orders waiting just now. Please call us.";
  return null;
}

/** Why another booking cannot be taken just now, or null. */
export async function bookingQueueFull(phone: string, key: string): Promise<string | null> {
  const waiting = () =>
    createAdminClient()
      .from("reservations")
      .select("id", { count: "exact", head: true })
      .eq("source", "web")
      .eq("status", "pending")
      .gt("ends_at", new Date().toISOString())
      .gt("created_at", since(BOOKING_QUEUE.hours))
      .neq("idempotency_key", key);
  const [own, all] = await Promise.all([waiting().eq("customer_phone", phone), waiting()]);
  if (own.error || all.error) return "Your booking could not be checked. Please try again.";
  if ((own.count ?? 0) >= BOOKING_QUEUE.perPhone) {
    return `You already have ${BOOKING_QUEUE.perPhone} bookings waiting. Please call us to add more.`;
  }
  if ((all.count ?? 0) >= BOOKING_QUEUE.total) return "We have too many bookings waiting just now. Please call us.";
  return null;
}
