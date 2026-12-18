import type { Metadata } from "next";

import { requirePermission } from "@/lib/auth/session";
import { getCatalog } from "@/lib/site/data";
import { createClient } from "@/lib/supabase/server";
import { PosForm } from "./pos-form";

export const metadata: Metadata = { title: "POS" };

export default async function PosPage() {
  await requirePermission("manageOrders");
  const supabase = await createClient();
  const [catalog, tables, loyalty] = await Promise.all([
    getCatalog(),
    supabase.from("restaurant_tables").select("id, name").eq("is_active", true).order("name"),
    supabase.from("settings").select("value").eq("key", "loyalty").maybeSingle(),
  ]);
  if (!catalog || tables.error) throw new Error("The menu could not be read.");

  const points = loyalty.data?.value as { enabled?: boolean; paise_per_point?: number; min_points?: number } | null;

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Counter order</h1>
      <PosForm
        catalog={catalog}
        tables={tables.data}
        loyalty={points?.enabled ? { paisePerPoint: points.paise_per_point ?? 0, minPoints: points.min_points ?? 1 } : null}
      />
    </>
  );
}
