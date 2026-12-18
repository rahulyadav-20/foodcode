import { Suspense, type ReactNode } from "react";

import { PlateDefs } from "@/components/plate-art";
import { CartBar } from "@/components/site/cart-bar";
import { Footer } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { MotionProvider } from "@/components/site/motion";
import { OrderPanel } from "@/components/site/order-panel";
import { SyncCatalog } from "@/components/site/sync-catalog";
import { TabBar } from "@/components/site/tab-bar";
import { getCatalog } from "@/lib/site/data";

/** So the order list can be priced on every page, including the policy pages. */
async function CatalogForOrderList() {
  const catalog = await getCatalog();
  return catalog ? <SyncCatalog catalog={catalog} /> : null;
}

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="site flex min-h-dvh flex-col bg-ink pb-[calc(4rem+env(safe-area-inset-bottom))] text-white md:pb-0">
      <PlateDefs />
      <MotionProvider>
        <a
          href="#content"
          className="sr-only z-50 rounded-full bg-gold px-4 py-2 font-bold text-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        <Header />
        <main id="content" className="flex-1">
          {children}
        </main>
        <Footer />
        <CartBar />
        <TabBar />
        <OrderPanel />
      </MotionProvider>
      <Suspense fallback={null}>
        <CatalogForOrderList />
      </Suspense>
    </div>
  );
}
