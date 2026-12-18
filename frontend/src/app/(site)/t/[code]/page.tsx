import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { ChooseTable } from "@/components/site/choose-table";
import { PageLoading } from "@/components/site/loading";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Your table", robots: { index: false } };

async function TableLink({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  await connection();
  const { data } = await createAdminClient()
    .from("restaurant_tables")
    .select("id, name")
    .eq("code", code)
    .eq("is_active", true)
    .maybeSingle();
  if (!data) {
    return (
      <div className="grid min-h-[60vh] place-content-center gap-4 px-4 text-center">
        <p>This table code is no longer in use. Please ask our staff.</p>
        <Link href="/menu" className="font-bold text-leaf underline">
          See the menu
        </Link>
      </div>
    );
  }
  return <ChooseTable table={data} />;
}

export default function TablePage({ params }: PageProps<"/t/[code]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <TableLink params={params} />
    </Suspense>
  );
}
