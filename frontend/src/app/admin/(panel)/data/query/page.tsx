import type { Metadata } from "next";

import { DATA_LINKS, SubNav } from "@/components/admin/sub-nav";
import { requirePermission } from "@/lib/auth/session";
import type { TableInfo } from "@/lib/data-screen";
import { createClient } from "@/lib/supabase/server";
import { QueryBox } from "./query-box";

export const metadata: Metadata = { title: "Query" };

export default async function QueryPage() {
  await requirePermission("manageData");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("owner_tables");
  if (error) throw new Error("The tables could not be read.");
  const tables = data as unknown as TableInfo[];

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Query</h1>
      <SubNav label="Database" links={DATA_LINKS} current="/admin/data/query" />
      <p className="text-sm text-muted-foreground">
        Pick a ready question, or write your own in SQL. A query can only read: it cannot change or delete anything.
        Money is stored in paise, so divide by 100 for rupees.
      </p>
      <QueryBox />
      <details className="rounded-xl border p-3">
        <summary className="min-h-11 cursor-pointer content-center font-bold">Tables and their columns</summary>
        <ul className="flex flex-col gap-2 pt-2 text-sm">
          {tables.map((table) => (
            <li key={table.name} className="break-words">
              <span className="font-bold">{table.name}</span>: {table.columns.map((column) => column.name).join(", ")}
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}
