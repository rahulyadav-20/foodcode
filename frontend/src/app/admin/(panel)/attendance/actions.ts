"use server";

import { revalidatePath } from "next/cache";

import { denied, fail, invalid, ok, type ActionState } from "@/lib/action-state";
import { authorize, getCurrentStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation";

const WORDS: Record<string, string> = {
  already_in: "You are already checked in.",
  not_in: "You are not checked in.",
  bad_times: "Check the times: a shift ends after it starts, lasts at most 24 hours and is not in the future.",
};

export async function checkInOrOut(_: ActionState, formData: FormData): Promise<ActionState> {
  // Any signed-in staff member, for themselves only: the database decides who.
  if (!(await getCurrentStaff())) return denied();
  const leaving = formData.get("do") === "out";
  const supabase = await createClient();
  const { error } = await supabase.rpc(leaving ? "check_out" : "check_in");
  if (error) return fail(WORDS[error.message] ?? "It could not be saved. Try again.");
  revalidatePath("/admin/attendance");
  return ok(leaving ? "Checked out." : "Checked in.");
}

/** Times are typed as Indian time. */
export async function fixAttendance(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await authorize("manageGrowth");
  if (!ctx) return denied();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return invalid(id.error);
  const times = [formData.get("in"), formData.get("out")].map((value) =>
    Date.parse(`${String(value)}:00+05:30`),
  );
  if (times.some(Number.isNaN)) return fail("Give both times.");

  const { error } = await ctx.supabase.rpc("fix_attendance", {
    p_id: id.data,
    p_in: new Date(times[0]).toISOString(),
    p_out: new Date(times[1]).toISOString(),
  });
  if (error) return fail(WORDS[error.message] ?? "It could not be saved. Try again.");
  revalidatePath("/admin/attendance");
  return ok("Times saved.");
}
