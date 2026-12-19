"use server";

import { revalidatePath } from "next/cache";

import { fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { sniffImage } from "@/lib/images";
import { orderError } from "@/lib/orders/status";
import { withinRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { feedbackSchema, utrSchema } from "@/lib/validation";

const PROOF_BYTES = 2 * 1024 * 1024;

/**
 * The customer's UTR number, and a screenshot if they like. It marks nothing as
 * paid: staff check the money in their UPI app first.
 */
export async function submitPayment(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = utrSchema.safeParse({ token: formData.get("token"), utr: formData.get("utr") });
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { token, utr } = parsed.data;
  const allowed =
    (await withinRateLimit(`utr:ip:${await clientIp()}`, 10, 600)) && (await withinRateLimit(`utr:order:${token}`, 5, 600));
  if (!allowed) return fail("Too many tries. Please wait a few minutes.");

  const db = createAdminClient();
  const order = await db.from("orders").select("id").eq("tracking_token", token).maybeSingle();
  if (!order.data) return fail("This order can no longer be changed.");

  let path: string | undefined;
  const file = formData.get("proof");
  if (file instanceof File && file.size > 0) {
    if (file.size > PROOF_BYTES) return fail("The screenshot must be 2 MB or smaller.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniffImage(bytes);
    if (!type) return fail("Use a JPEG, PNG or WebP screenshot.");
    path = `${order.data.id}/${crypto.randomUUID()}.${type.extension}`;
    const upload = await db.storage.from("payment-proofs").upload(path, bytes, { contentType: type.mime });
    if (upload.error) {
      console.error("Screenshot upload failed:", upload.error.message);
      return fail("The screenshot could not be uploaded. Send the number without it.");
    }
  }

  const { error } = await db.rpc("submit_utr", { p_token: token, p_utr: utr, p_proof: path });
  if (error) {
    if (path) await db.storage.from("payment-proofs").remove([path]);
    if (error.code !== "P0001") console.error("The UTR number could not be saved:", error.message);
    return fail(error.message === "cannot_take_payment" ? "This order is not waiting for payment." : orderError(error.message));
  }
  revalidatePath(`/order/${token}`);
  return ok("Thank you. We will check the payment and confirm your order.");
}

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
