import type { Metadata } from "next";

import { ratesFrom } from "@/lib/app-payout";
import { requirePermission } from "@/lib/auth/session";
import { hasActiveCoupons } from "@/lib/coupons";
import { paperWidth } from "@/lib/print/ticket";
import { getCatalog } from "@/lib/site/data";
import { createClient } from "@/lib/supabase/server";
import { PosForm } from "./pos-form";

export const metadata: Metadata = { title: "Counter order" };

export default async function PosPage() {
  await requirePermission("manageOrders");
  const supabase = await createClient();
  const [catalog, tables, loyalty, coupons, rates, width] = await Promise.all([
    getCatalog(),
    supabase.from("restaurant_tables").select("id, name").eq("is_active", true).order("name"),
    supabase.from("settings").select("value").eq("key", "loyalty").maybeSingle(),
    hasActiveCoupons(supabase),
    supabase.from("settings").select("value").eq("key", "app_rates").maybeSingle(),
    supabase.from("settings").select("value").eq("key", "printer_width_mm").maybeSingle(),
  ]);
  if (!catalog || tables.error || rates.error) throw new Error("The menu could not be read.");

  const points = loyalty.data?.value as { enabled?: boolean; paise_per_point?: number; min_points?: number } | null;

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Counter order</h1>
      <PosForm
        catalog={catalog}
        tables={tables.data}
        coupons={coupons}
        rates={ratesFrom(rates.data?.value)}
        paperWidthMm={paperWidth(width.data?.value)}
        loyalty={points?.enabled ? { paisePerPoint: points.paise_per_point ?? 0, minPoints: points.min_points ?? 1 } : null}
      />
    </>
  );
}
