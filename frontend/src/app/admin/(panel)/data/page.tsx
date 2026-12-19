import type { Metadata } from "next";
import Link from "next/link";

import { SubNav, DATA_LINKS } from "@/components/admin/sub-nav";
import { requirePermission } from "@/lib/auth/session";
import type { TableInfo } from "@/lib/data-screen";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Database" };

export default async function DataPage() {
  await requirePermission("manageData");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("owner_tables");
  if (error) throw new Error("The tables could not be read.");
  const tables = data as unknown as TableInfo[];

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold">Database</h1>
      <SubNav label="Database" links={DATA_LINKS} current="/admin/data" />
      <p className="text-sm text-muted-foreground">
        Everything that is stored, table by table. Editing or deleting here changes the real records, so use the normal
        screens when you can. Money is stored in paise: 19000 means ₹190.
      </p>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {tables.map((table) => (
          <li key={table.name}>
            <Link
              href={`/admin/data/${table.name}`}
              className="flex min-h-14 items-center justify-between gap-2 rounded-xl border bg-card p-3 hover:bg-muted/50"
            >
              <span className="min-w-0 font-bold break-words">{table.name}</span>
              <span className="shrink-0 text-right text-sm text-muted-foreground">
                {table.rows} {table.rows === 1 ? "row" : "rows"}
                {table.viewOnly ? <span className="block">look only</span> : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
