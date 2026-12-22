import { can } from "@/lib/auth/roles";
import { getCurrentStaff } from "@/lib/auth/session";
import { readyIds } from "@/lib/print/jobs";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * What an open staff screen with a printer asks every few seconds: which orders still
 * need a kitchen ticket. Asking takes nothing: a ticket is taken only by "claim".
 */
export async function GET() {
  const staff = await getCurrentStaff();
  if (!staff || !can(staff.role, "usePrinter")) return new Response(null, { status: 403 });
  const ids = await readyIds(createAdminClient());
  return ids ? Response.json({ ids }, { headers: { "Cache-Control": "no-store" } }) : new Response(null, { status: 503 });
}
