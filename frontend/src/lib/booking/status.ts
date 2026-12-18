import type { Database } from "@/lib/supabase/database.types";

export type BookingStatus = Database["public"]["Enums"]["reservation_status"];

export const BOOKING_LABELS: Record<BookingStatus, string> = {
  pending: "Waiting for the restaurant",
  confirmed: "Confirmed",
  arrived: "At the table",
  completed: "Finished",
  cancelled: "Cancelled",
  no_show: "Did not come",
};

export type TableState = "free" | "booked" | "occupied" | "small";

/** One table on the floor plan. */
export type FloorTable = { id: string; name: string; seats: number; x: number; y: number; state: TableState };

export const OCCASIONS = ["Birthday", "Anniversary", "Family meal", "Friends", "Business", "Other"] as const;

/** Turns a refusal from the database into words for a person. */
export function bookingError(code: string): string {
  const messages: Record<string, string> = {
    table_taken: "That table has just been taken. Choose another table or time.",
    bad_table: "That table is not available. Choose another.",
    too_many_guests: "That table does not have enough seats.",
    past_time: "That time has passed. Choose a later one.",
    too_far: "We take bookings up to 60 days ahead.",
    outside_hours: "We are not open for a table at that time.",
    contact_required: "Enter your name and phone number.",
    invalid_status_change: "The booking has already moved on. Refresh the page.",
    too_early: "It is too early for that. Wait until nearer the booked time.",
    table_occupied: "Someone is still at that table. Free it first.",
    table_booked: "That table is booked now. Mark the booking as arrived instead.",
    not_allowed: "You do not have permission to do this.",
    not_found: "This can no longer be changed. Refresh the page.",
  };
  return messages[code] ?? "Something went wrong. Please try again.";
}
