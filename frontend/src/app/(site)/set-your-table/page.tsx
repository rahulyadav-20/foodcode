import type { Metadata } from "next";
import { Suspense } from "react";

import { MenuUnavailable, PageLoading } from "@/components/site/loading";
import { SyncCatalog } from "@/components/site/sync-catalog";
import { TableStudio } from "@/components/site/table-studio";
import { getCatalog } from "@/lib/site/data";

export const metadata: Metadata = {
  title: "Set your table",
  description: "Choose dishes, see them on a 3D table for four and check the total.",
};

async function Studio() {
  const catalog = await getCatalog();
  if (!catalog) return <MenuUnavailable />;
  return (
    <>
      <SyncCatalog catalog={catalog} />
      <TableStudio catalog={catalog} />
    </>
  );
}

export default function SetYourTablePage() {
  return (
    <div className="bg-cream text-ink">
      <div className="mx-auto max-w-7xl px-3 py-4 sm:px-4 sm:py-8">
        <h1 className="mb-3 text-center font-display text-3xl font-bold uppercase sm:mb-6 sm:text-7xl">
          Set your own <span className="text-[#3f7d12]">table.</span>
        </h1>
        <Suspense fallback={<PageLoading />}>
          <Studio />
        </Suspense>
      </div>
    </div>
  );
}
