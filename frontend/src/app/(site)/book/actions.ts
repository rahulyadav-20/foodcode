"use server";

import { bookingError, type FloorTable } from "@/lib/booking/status";
import { sendWaitingMessages } from "@/lib/notify/send";
import { startsAt } from "@/lib/booking/slots";
import { withinRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { getFloor } from "@/lib/site/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { slotSchema, webBookingSchema } from "@/lib/validation";
import { bookingQueueFull } from "@/lib/web-queue";

export type BookResult =
  | { ok: true; token: string }
  | { ok: false; message: string; fieldErrors?: Record<string, string[] | undefined>; taken?: boolean };

const TOO_MANY = "Too many tries. Please wait a few minutes, or call us.";

export async function checkTables(input: unknown): Promise<FloorTable[] | null> {
  const parsed = slotSchema.safeParse(input);
  if (!parsed.success) return null;
  if (!(await withinRateLimit(`floor:ip:${await clientIp()}`, 200, 600))) return null;
  const { date, time, guests } = parsed.data;
  return getFloor(startsAt(date, time), guests);
}

export async function bookTable(input: unknown): Promise<BookResult> {
  const parsed = webBookingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Please check the form.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  const booking = parsed.data;
  const allowed =
    (await withinRateLimit(`booking:ip:${await clientIp()}`, 10, 600)) &&
    (await withinRateLimit(`booking:phone:${booking.phone}`, 5, 600));
  if (!allowed) return { ok: false, message: TOO_MANY };
  const full = await bookingQueueFull(booking.phone, booking.key);
  if (full) return { ok: false, message: full };

  // The database checks the time, the seats and that the table is still free.
  const { data, error } = await createAdminClient().rpc("place_reservation", {
    p_booking: {
      idempotency_key: booking.key,
      table_id: booking.tableId,
      starts_at: startsAt(booking.date, booking.time),
      guests: booking.guests,
      name: booking.name,
      phone: booking.phone,
      occasion: booking.occasion,
      requests: booking.requests,
      marketing_ok: booking.marketing,
    },
  });
  if (error) return { ok: false, message: bookingError(error.message), taken: error.message === "table_taken" };
  sendWaitingMessages();

  return { ok: true, token: (data as { token: string }).token };
}
