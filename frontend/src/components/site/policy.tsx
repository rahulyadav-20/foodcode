import type { ReactNode } from "react";

/** A policy page. All three are drafts until the owner has read them. */
export function Policy({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-2xl px-4 py-8 [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-leaf [&_h2]:uppercase [&_li]:ml-5 [&_li]:list-disc [&_p]:mt-3 [&_ul]:mt-3">
      <h1 className="font-display text-4xl font-bold uppercase sm:text-6xl">{title}</h1>
      <p className="rounded-2xl border-2 border-dashed border-gold p-4 font-semibold text-gold">
        Draft. The restaurant owner has not reviewed this page yet.
      </p>
      {children}
    </article>
  );
}
