"use server";

import { revalidatePath } from "next/cache";

import { dbError, denied, fail, ok, type ActionState } from "@/lib/action-state";
import { authorize } from "@/lib/auth/session";
import { reviewLinkFrom } from "@/lib/google";

/** Saves the link guests use to rate the restaurant on Google. An empty box takes it away. */
export async function saveReviewLink(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageGrowth");
  if (!ctx) return denied();
  const input = String(formData.get("link") ?? "").trim();

  if (input === "") {
    const { error } = await ctx.supabase.from("settings").upsert({ key: "google_review_link", value: null, is_public: false }, { onConflict: "key" });
    if (error) return dbError(error, "review link");
    revalidatePath("/admin/google");
    return ok("The review link was removed.");
  }

  const link = reviewLinkFrom(input);
  if (!link.ok) return fail(link.message);
  const { error } = await ctx.supabase.from("settings").upsert({ key: "google_review_link", value: link.url, is_public: false }, { onConflict: "key" });
  if (error) return dbError(error, "review link");
  revalidatePath("/admin/google");
  return ok("Saved. The QR code and the message below now use this link.");
}
