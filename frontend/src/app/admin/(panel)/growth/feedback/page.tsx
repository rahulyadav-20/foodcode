import { Star } from "lucide-react";
import type { Metadata } from "next";

import { GROWTH_LINKS, SubNav } from "@/components/admin/sub-nav";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Feedback" };

const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" });

export default async function FeedbackPage() {
  await requirePermission("manageGrowth");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("feedback")
    .select("id, rating, comment, created_at, orders(order_no)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Feedback could not be read.");
  const average = data.length ? Math.round((data.reduce((sum, row) => sum + row.rating, 0) / data.length) * 10) / 10 : 0;

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Feedback</h1>
      <SubNav label="Growth" links={GROWTH_LINKS} current="/admin/growth/feedback" />
      <p className="text-sm text-muted-foreground">
        {data.length
          ? `${average} out of 5, from the newest ${data.length}.`
          : "Nothing yet. Customers can rate an order on its tracking page once it is completed."}
      </p>
      <ul className="divide-y rounded-xl border empty:hidden">
        {data.map((row) => (
          <li key={row.id} className="p-3">
            <p className="flex items-center gap-2 font-semibold">
              <Star aria-hidden="true" className="size-4 fill-current" />
              {row.rating} out of 5
              <span className="ml-auto text-sm font-normal text-muted-foreground">
                Order #{row.orders?.order_no} · {when.format(new Date(row.created_at))}
              </span>
            </p>
            {row.comment ? <p className="mt-1">{row.comment}</p> : null}
          </li>
        ))}
      </ul>
    </>
  );
}
