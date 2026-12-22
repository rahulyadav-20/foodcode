import { can } from "@/lib/auth/roles";
import { getCurrentStaff } from "@/lib/auth/session";
import { finish } from "@/lib/print/jobs";
import { createAdminClient } from "@/lib/supabase/admin";
import { idSchema } from "@/lib/validation";

/** Says the ticket came out of the printer. */
export async function POST(request: Request) {
  const staff = await getCurrentStaff();
  if (!staff || !can(staff.role, "usePrinter")) return new Response(null, { status: 403 });
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const id = idSchema.safeParse(body?.id);
  if (!id.success) return new Response(null, { status: 400 });
  return new Response(null, { status: (await finish(createAdminClient(), id.data)) ? 204 : 503 });
}
