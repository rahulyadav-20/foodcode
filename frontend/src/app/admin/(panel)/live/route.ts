import { watchFor } from "@/lib/auth/roles";
import { getCurrentStaff } from "@/lib/auth/session";
import { whatIsNew } from "@/lib/live";
import { createClient } from "@/lib/supabase/server";

/**
 * What an open staff screen asks for every few seconds. Answered here, so a
 * phone never has to reach the database itself.
 */
export async function GET() {
  const staff = await getCurrentStaff();
  const watch = staff && watchFor(staff.role);
  if (!watch) return new Response(null, { status: 403 });
  const news = await whatIsNew(await createClient(), watch);
  return news ? Response.json(news, { headers: { "Cache-Control": "no-store" } }) : new Response(null, { status: 503 });
}
