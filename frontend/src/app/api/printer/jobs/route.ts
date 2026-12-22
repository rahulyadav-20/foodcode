import { agentRefusal } from "@/lib/print/agent-auth";
import { readyIds } from "@/lib/print/jobs";
import { createAdminClient } from "@/lib/supabase/admin";

/** The helper program for a network printer asks which orders need a ticket. */
export async function GET(request: Request) {
  const refused = await agentRefusal(request);
  if (refused) return refused;
  const ids = await readyIds(createAdminClient());
  return ids ? Response.json({ ids }, { headers: { "Cache-Control": "no-store" } }) : new Response(null, { status: 503 });
}
