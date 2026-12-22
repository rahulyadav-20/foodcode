import "server-only";

import { addressFrom } from "@/lib/client-address";
import { withinRateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { keyMatches } from "./agent-key";

/** Null when the helper program may go on, or the answer to send back. Wrong keys are counted. */
export async function agentRefusal(request: Request): Promise<Response | null> {
  const db = createAdminClient();
  if (await keyMatches(db, request.headers.get("authorization"))) return null;
  const allowed = await withinRateLimit(`printer-key:${addressFrom(request.headers)}`, 30, 600);
  return new Response(null, { status: allowed ? 401 : 429, headers: { "Cache-Control": "no-store" } });
}
