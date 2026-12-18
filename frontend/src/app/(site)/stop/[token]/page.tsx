import type { Metadata } from "next";
import { Suspense } from "react";

import { PageLoading } from "@/components/site/loading";
import { StopForm } from "./stop-form";

export const metadata: Metadata = {
  title: "Stop offers",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function Stop({ params }: { params: Promise<{ token: string }> }) {
  return <StopForm token={(await params).token} />;
}

export default function StopPage({ params }: PageProps<"/stop/[token]">) {
  return (
    <div className="min-h-[60vh] bg-cream px-4 py-16 text-center text-ink">
      <h1 className="font-display text-4xl font-bold uppercase">Stop offers</h1>
      <p className="mx-auto mt-3 mb-6 max-w-md">Press the button and FOOD CODE will not send you offers again.</p>
      <Suspense fallback={<PageLoading />}>
        <Stop params={params} />
      </Suspense>
    </div>
  );
}
