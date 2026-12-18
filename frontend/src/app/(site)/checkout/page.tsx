import type { Metadata } from "next";
import { Suspense } from "react";

import { CheckoutForm } from "@/components/site/checkout-form";
import { PageLoading } from "@/components/site/loading";
import { SyncCatalog } from "@/components/site/sync-catalog";
import { getCatalog, getOrdering } from "@/lib/site/data";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

async function Checkout() {
  const [catalog, ordering] = await Promise.all([getCatalog(), getOrdering()]);
  return (
    <>
      {catalog ? <SyncCatalog catalog={catalog} /> : null}
      <CheckoutForm ordering={ordering} />
    </>
  );
}

export default function CheckoutPage() {
  return (
    <div className="min-h-[70vh] bg-cream text-ink">
      <div className="mx-auto max-w-5xl px-3 py-6 sm:px-4">
        <h1 className="mb-4 font-display text-4xl font-bold uppercase sm:text-6xl">
          Check <span className="text-[#3f7d12]">out.</span>
        </h1>
        <Suspense fallback={<PageLoading />}>
          <Checkout />
        </Suspense>
      </div>
    </div>
  );
}
