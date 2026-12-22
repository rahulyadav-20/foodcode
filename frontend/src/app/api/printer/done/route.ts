import { agentRefusal } from "@/lib/print/agent-auth";
import { finish } from "@/lib/print/jobs";
import { createAdminClient } from "@/lib/supabase/admin";
import { idSchema } from "@/lib/validation";

/** The helper program says the ticket came out of the printer. */
export async function POST(request: Request) {
  const refused = await agentRefusal(request);
  if (refused) return refused;
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const id = idSchema.safeParse(body?.id);
  if (!id.success) return new Response(null, { status: 400 });
  return new Response(null, { status: (await finish(createAdminClient(), id.data)) ? 204 : 503 });
}
