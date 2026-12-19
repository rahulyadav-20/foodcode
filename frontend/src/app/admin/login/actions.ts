"use server";

import { redirect } from "next/navigation";

import { fail, invalid, type ActionState } from "@/lib/action-state";
import { homePathFor } from "@/lib/auth/roles";
import { clearRateLimit, withinRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { loginSchema } from "@/lib/validation";

const WINDOW_SECONDS = 15 * 60;
const WRONG = "Wrong login or password.";

/**
 * The email behind a mobile number. The person is not signed in yet, so this
 * needs the service key; what it finds is never shown to them.
 */
async function emailForPhone(phone: string): Promise<string | null> {
  const { data, error } = await createAdminClient()
    .from("staff")
    .select("email")
    .eq("phone", phone)
    .maybeSingle();
  if (error) console.error("Mobile sign-in could not be checked:", error.message);
  return data?.email ?? null;
}

export async function signIn(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { login, password } = parsed.data;

  const ip = await clientIp();
  const TOO_MANY = "Too many attempts. Wait 15 minutes and try again.";
  if (!(await withinRateLimit(`login:ip:${ip}`, 30, WINDOW_SECONDS))) return fail(TOO_MANY);

  // Counted against the account, so using the number instead of the email gives
  // no extra guesses. A number nobody has is counted as itself.
  const email = login.email ?? (await emailForPhone(login.phone));
  const account = email ?? login.phone;
  const accountKey = `login:account:${account}:${ip}`;
  const allowed =
    (await withinRateLimit(accountKey, 5, WINDOW_SECONDS)) &&
    (await withinRateLimit(`login:email:${account}`, 30, WINDOW_SECONDS));
  if (!allowed) return fail(TOO_MANY);
  if (!email) return fail(WRONG);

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
