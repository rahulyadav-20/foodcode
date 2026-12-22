import { agentRefusal } from "@/lib/print/agent-auth";
import { kotBytes } from "@/lib/print/escpos";
import { claim } from "@/lib/print/jobs";
import { createAdminClient } from "@/lib/supabase/admin";
import { idSchema } from "@/lib/validation";

/** Takes one ticket and returns it as the bytes to send to the printer, in base64. */
export async function POST(request: Request) {
  const refused = await agentRefusal(request);
  if (refused) return refused;
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const id = idSchema.safeParse(body?.id);
  if (!id.success) return new Response(null, { status: 400 });
  const claimed = await claim(createAdminClient(), id.data);
  if (!claimed.ok) return new Response(null, { status: claimed.reason === "failed" ? 503 : 409 });
  return Response.json(
    { id: claimed.id, number: claimed.ticket.number, data: Buffer.from(kotBytes(claimed.ticket)).toString("base64") },
    { headers: { "Cache-Control": "no-store" } },
  );
}
