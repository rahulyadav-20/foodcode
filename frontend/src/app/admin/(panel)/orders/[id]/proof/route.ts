import { authorize } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { idSchema } from "@/lib/validation";

/** The customer's payment screenshot, for counter staff alone. It is never public. */
export async function GET(_: Request, { params }: RouteContext<"/admin/orders/[id]/proof">) {
  const ctx = await authorize("manageOrders");
  if (!ctx) return new Response("You do not have permission to do this.", { status: 403 });
  const id = idSchema.safeParse((await params).id);
  if (!id.success) return new Response("Not found.", { status: 404 });

  const order = await ctx.supabase.from("orders").select("proof_path").eq("id", id.data).maybeSingle();
  if (!order.data?.proof_path) return new Response("Not found.", { status: 404 });
  const file = await createAdminClient().storage.from("payment-proofs").download(order.data.proof_path);
  if (!file.data) return new Response("Not found.", { status: 404 });

  return new Response(file.data, {
    headers: {
      "Content-Type": file.data.type,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
