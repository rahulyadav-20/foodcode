"use client";

import { useEffect } from "react";

import { store } from "@/lib/site/store";
import type { Catalog } from "@/lib/site/types";

/** Gives the order list the menu the server has just read. */
export function SyncCatalog({ catalog }: { catalog: Catalog }) {
  useEffect(() => {
    store.setCatalog(catalog);
  }, [catalog]);
  return null;
}
