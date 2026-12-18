import type { Metadata } from "next";

import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Kitchen" };

export default async function KitchenPage() {
  await requirePermission("viewKitchen");
  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Kitchen</h1>
      <div className="rounded-xl border border-dashed p-8 text-center">
        <p className="font-semibold">No orders to show.</p>
        <p className="text-sm text-muted-foreground">
          Ordering is not built yet. The kitchen screen arrives with orders in Phase 3.
        </p>
      </div>
    </>
  );
}
