"use server";

import { revalidatePath } from "next/cache";

import { denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { sendWaitingMessages } from "@/lib/notify/send";
import { orderError } from "@/lib/orders/status";
import { riderMoveSchema } from "@/lib/validation";

/** "Picked up" and "Delivered". The database checks whose delivery it is. */
export async function moveDelivery(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("viewDeliveries");
  if (!ctx) return denied();
  const parsed = riderMoveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { id, to } = parsed.data;

  const { error } = await ctx.supabase.rpc("rider_move", { p_order_id: id, p_to: to });
  if (error) {
    return fail(error.message === "not_paid" ? "This order is not paid yet. Ask the restaurant." : orderError(error.message));
  }

  sendWaitingMessages();
  revalidatePath("/admin", "layout");
  return ok(to === "completed" ? "Delivered." : "It is yours. Drive safely.");
}
