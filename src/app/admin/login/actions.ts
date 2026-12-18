"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { fail, invalid, type ActionState } from "@/lib/action-state";
import { homePathFor } from "@/lib/auth/roles";
import { clearRateLimit, withinRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { loginSchema } from "@/lib/validation";

const WINDOW_SECONDS = 15 * 60;
const WRONG = "Wrong email or password.";

export async function signIn(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { email, password } = parsed.data;

  const requestHeaders = await headers();
  const ip =
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    requestHeaders.get("x-real-ip") ||
    "unknown";

  const accountKey = `login:account:${email}:${ip}`;
  const allowed =
    (await withinRateLimit(`login:ip:${ip}`, 30, WINDOW_SECONDS)) &&
    (await withinRateLimit(accountKey, 5, WINDOW_SECONDS)) &&
    (await withinRateLimit(`login:email:${email}`, 30, WINDOW_SECONDS));
  if (!allowed) return fail("Too many attempts. Wait 15 minutes and try again.");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return fail(WRONG);

  const { data: staff } = await supabase
    .from("staff")
    .select("role, is_active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!staff?.is_active) {
    await supabase.auth.signOut({ scope: "local" });
    return fail(WRONG);
  }

  await clearRateLimit(accountKey);
  redirect(homePathFor(staff.role));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/admin/login");
}
