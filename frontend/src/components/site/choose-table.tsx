"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { store, type Table } from "@/lib/site/store";

/** Remembers the scanned table, then opens the menu. */
export function ChooseTable({ table }: { table: Table }) {
  const router = useRouter();
  useEffect(() => {
    store.setTable(table);
    router.replace("/menu");
  }, [router, table]);
  return (
    <p role="status" className="grid min-h-[60vh] place-items-center text-lg font-bold">
      {table.name} selected. Opening the menu…
    </p>
  );
}
