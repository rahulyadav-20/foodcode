"use server";

import { revalidatePath } from "next/cache";

import { fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { withinRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { feedbackSchema } from "@/lib/validation";

/** A rating from whoever holds the order's private link, once. */
export async function sendFeedback(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = feedbackSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  if (!(await withinRateLimit(`feedback:ip:${await clientIp()}`, 10, 600))) return fail("Please try again later.");

  const db = createAdminClient();
  const order = await db.from("orders").select("id, status").eq("tracking_token", parsed.data.token).maybeSingle();
  if (order.data?.status !== "completed") return fail("This order cannot be rated.");
  const { error } = await db
    .from("feedback")
    .insert({ order_id: order.data.id, rating: parsed.data.rating, comment: parsed.data.comment });
  // 23505: already rated, by an earlier tap.
  if (error && error.code !== "23505") {
    console.error("Feedback could not be saved:", error.message);
    return fail("It could not be saved. Please try again.");
  }
  revalidatePath(`/order/${parsed.data.token}`);
  return ok("Thank you for telling us.");
}
