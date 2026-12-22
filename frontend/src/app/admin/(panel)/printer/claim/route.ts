import { can } from "@/lib/auth/roles";
import { getCurrentStaff } from "@/lib/auth/session";
import { claim } from "@/lib/print/jobs";
import { createAdminClient } from "@/lib/supabase/admin";
import { idSchema } from "@/lib/validation";

const NO_STORE = { "Cache-Control": "no-store" };

/** Takes one order's ticket for this printer. 409 means another printer has it. */
export async function POST(request: Request) {
  const staff = await getCurrentStaff();
  if (!staff || !can(staff.role, "usePrinter")) return new Response(null, { status: 403 });
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const id = idSchema.safeParse(body?.id);
  if (!id.success) return new Response(null, { status: 400 });
  const claimed = await claim(createAdminClient(), id.data);
  if (claimed.ok) return Response.json({ ticket: claimed.ticket }, { headers: NO_STORE });
  return new Response(null, { status: claimed.reason === "failed" ? 503 : 409, headers: NO_STORE });
}
