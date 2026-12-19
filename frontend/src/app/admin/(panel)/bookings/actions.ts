"use server";

import { revalidatePath } from "next/cache";

import { denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { formatWhen, startsAt } from "@/lib/booking/slots";
import { BOOKING_LABELS, bookingError } from "@/lib/booking/status";
import { sendWaitingMessages } from "@/lib/notify/send";
import { createAdminClient } from "@/lib/supabase/admin";
import { bookingMoveSchema, idSchema, seatSchema, staffBookingSchema } from "@/lib/validation";

/** The database checks the role and the rules again. */
function done(error: { message: string } | null, message: string): ActionState {
  if (error) return fail(bookingError(error.message));
  sendWaitingMessages();
  revalidatePath("/admin", "layout");
  return ok(message);
}

export async function moveBooking(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageBookings");
  if (!ctx) return denied();
  const parsed = bookingMoveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { id, to, reason } = parsed.data;

  const { error } = await ctx.supabase.rpc("change_reservation", { p_id: id, p_to: to, p_reason: reason || undefined });
  return done(error, `Now: ${BOOKING_LABELS[to]}.`);
}

export async function seatWalkIn(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageBookings");
  if (!ctx) return denied();
  const parsed = seatSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { error } = await ctx.supabase.rpc("open_table", {
    p_table_id: parsed.data.tableId,
    p_guests: parsed.data.guests,
  });
  return done(error, "Seated.");
}

export async function freeTable(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageBookings");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);

  const { error } = await ctx.supabase.rpc("close_table", { p_session_id: id.data });
  return done(error, "The table is free.");
}

export async function toggleBilling(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageBookings");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);

  const { error } = await ctx.supabase.rpc("mark_billing", { p_session_id: id.data });
  return done(error, "Updated.");
}

/** A booking taken over the phone or at the counter. */
export async function addBooking(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageBookings");
  if (!ctx) return denied();
  const parsed = staffBookingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const booking = parsed.data;
  const at = startsAt(booking.date, booking.time);

  const { error } = await createAdminClient().rpc("place_reservation", {
    p_booking: {
      idempotency_key: booking.key,
      table_id: booking.tableId,
      starts_at: at,
      guests: booking.guests,
      name: booking.name,
      phone: booking.phone,
      occasion: booking.occasion,
      requests: booking.requests,
    },
    p_staff_id: ctx.staff.id,
  });
  return done(error, `Booked for ${formatWhen(at)}.`);
}
