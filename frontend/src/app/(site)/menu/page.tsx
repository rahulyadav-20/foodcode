import type { Metadata } from "next";
import { Suspense } from "react";

import { MenuUnavailable, PageLoading } from "@/components/site/loading";
import { MenuBrowser } from "@/components/site/menu-browser";
import { SyncCatalog } from "@/components/site/sync-catalog";
import { TableBanner } from "@/components/site/table-banner";
import { getCatalog } from "@/lib/site/data";

export const metadata: Metadata = {
  title: "Menu",
  description: "Veg and non-veg soups, starters, rice and noodles, with half and full plate prices.",
};

async function Menu() {
  const catalog = await getCatalog();
  if (!catalog) return <MenuUnavailable />;
  if (catalog.categories.length === 0) {
    return <p className="py-10 text-center">The menu is being updated. Please check back soon.</p>;
  }
  return (
    <>
      <SyncCatalog catalog={catalog} />
      <MenuBrowser categories={catalog.categories} />
      {catalog.taxIncluded ? <p className="mt-6 text-center text-sm text-white/75">Prices are inclusive of taxes.</p> : null}
    </>
  );
}

export default function MenuPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="mb-6 font-display text-5xl font-bold uppercase sm:text-7xl">
        Our <span className="text-leaf">menu.</span>
      </h1>
      <TableBanner />
      <Suspense fallback={<PageLoading />}>
        <Menu />
      </Suspense>
    </div>
  );
}
