import type { Metadata } from "next";
import { Suspense } from "react";

import { DiscountBanner } from "@/components/site/discount-banner";
import { MenuUnavailable, PageLoading } from "@/components/site/loading";
import { MenuBrowser } from "@/components/site/menu-browser";
import { SyncCatalog } from "@/components/site/sync-catalog";
import { TableBanner } from "@/components/site/table-banner";
import { getCatalog, getOrdering } from "@/lib/site/data";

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
      <DiscountBanner discount={catalog.discount} className="mb-6 rounded-2xl" />
      <MenuBrowser categories={catalog.categories} />
      {catalog.taxIncluded ? <p className="mt-6 text-center text-sm text-white/75">Prices are inclusive of taxes.</p> : null}
    </>
  );
}

/** Said before anyone fills a list, not only at checkout. */
async function ClosedNotice() {
  const ordering = await getOrdering().catch(() => null);
  if (!ordering || (ordering.open && !ordering.paused)) return null;
  return (
    <p role="status" className="mb-6 rounded-2xl bg-white p-4 font-semibold text-chili">
      We are closed right now. You can see the menu, but we are not taking orders.
    </p>
  );
}

export default function MenuPage() {
  return (
    // A book page in mid-turn swings wider than a tablet, so clip the sides.
    <div className="overflow-x-clip">
      <div className="mx-auto max-w-5xl px-4 py-4 sm:py-8">
        <h1 className="mb-3 font-display text-4xl font-bold uppercase sm:mb-6 sm:text-7xl">
          Our <span className="text-leaf">menu.</span>
        </h1>
        <Suspense>
          <ClosedNotice />
        </Suspense>
        <TableBanner />
        <Suspense fallback={<PageLoading />}>
          <Menu />
        </Suspense>
      </div>
    </div>
  );
}
