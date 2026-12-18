"use client";

import { store, useStore } from "@/lib/site/store";

/** Says which table the order is for, after its code was scanned. */
export function TableBanner() {
  const { table } = useStore();
  if (!table) return null;
  return (
    <p className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-leaf px-4 py-2 font-bold text-ink">
      Ordering for {table.name}
      <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => store.setTable(null)}>
        Not at this table
      </button>
    </p>
  );
}
