"use server";

import { z } from "zod";

import { fail, ok, type ActionState } from "@/lib/action-state";
import { withinRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";

/** A button, not just opening the link, so a link preview cannot unsubscribe anyone. */
export async function stopByToken(_: ActionState, formData: FormData): Promise<ActionState> {
  const token = z.uuid().safeParse(formData.get("token"));
  if (!token.success) return fail("This link is not valid.");
  if (!(await withinRateLimit(`stop:ip:${await clientIp()}`, 20, 600))) return fail("Please try again later.");

  const { data, error } = await createAdminClient()
    .from("customers")
    .update({ marketing_ok: false, stopped_at: new Date().toISOString() })
    .eq("unsubscribe_token", token.data)
    .select("id");
  if (error) return fail("It could not be saved. Please try again.");
  return data.length ? ok("Done. We will not send you offers.") : fail("This link is not valid.");
}
