import "server-only";

import { connection } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";

/** A booking for whoever holds its private link. No name or number is returned. */
export async function bookingByToken(token: string) {
  await connection();
  const { data, error } = await createAdminClient()
    .from("reservations")
    .select("booking_no, status, table_name, starts_at, guests, occasion, reason")
    .eq("token", token)
    .maybeSingle();
  if (error) throw new Error("The booking could not be read.");
  return data;
}
