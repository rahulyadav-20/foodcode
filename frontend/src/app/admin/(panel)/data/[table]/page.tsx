import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DATA_LINKS, SubNav } from "@/components/admin/sub-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/session";
import { rowHref, type Row, type TableInfo } from "@/lib/data-screen";
import { createClient } from "@/lib/supabase/server";
import { RowsTable } from "../rows-table";

export const metadata: Metadata = { title: "Table" };

const PAGE = 50;
const LINK = "inline-flex min-h-11 items-center rounded-lg border bg-card px-4 text-sm font-semibold hover:bg-muted";

export default async function TablePage({ params, searchParams }: PageProps<"/admin/data/[table]">) {
  await requirePermission("manageData");
  const [{ table }, asked] = await Promise.all([params, searchParams]);
  const search = typeof asked.search === "string" ? asked.search.slice(0, 60).trim() : "";
  const page = Math.max(1, Math.min(10_000, Math.trunc(Number(asked.page)) || 1));

  const supabase = await createClient();
  const tables = await supabase.rpc("owner_tables");
  if (tables.error) throw new Error(`The tables could not be read: ${tables.error.message}`);
  const info = (tables.data as unknown as TableInfo[]).find((t) => t.name === table);
  if (!info) notFound();

  const { data, error } = await supabase.rpc("owner_rows", {
    p_table: info.name,
    p_search: search,
    p_offset: (page - 1) * PAGE,
  });
  if (error) throw new Error(`The rows could not be read: ${error.message}`);
  const { total, rows } = data as unknown as { total: number; rows: Row[] };
  // Long id codes say little, so they go last.
  const columns = info.columns.toSorted((a, b) => Number(a.type === "uuid") - Number(b.type === "uuid")).map((c) => c.name);
  const address = (to: number) => `/admin/data/${info.name}?page=${to}${search ? `&search=${encodeURIComponent(search)}` : ""}`;

  return (
    <>
      <h1 className="font-heading text-2xl font-extrabold break-words">{info.name}</h1>
      <SubNav label="Database" links={DATA_LINKS} current="/admin/data" />
      <p className="text-sm text-muted-foreground">
        {info.viewOnly ? "This table can only be looked at. " : "Open a row to edit or delete it. "}
        Money is stored in paise: 19000 means ₹190.
      </p>

      <form className="flex flex-wrap items-end gap-2" action={`/admin/data/${info.name}`}>
        <Input
          name="search"
          defaultValue={search}
          key={search}
          maxLength={60}
          aria-label="Search this table"
          placeholder="Search"
          className="w-64 max-w-full"
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>

      <p className="text-sm font-semibold">
        {total} {total === 1 ? "row" : "rows"}
        {total > PAGE ? `, page ${page} of ${Math.ceil(total / PAGE)}` : ""}
      </p>
      {rows.length ? (
        <RowsTable rows={rows} columns={columns} hrefFor={(row) => rowHref(info.name, info.columns, row)} />
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center font-semibold">
          {search ? "Nothing matches." : "This table is empty."}
        </p>
      )}
      {total > PAGE ? (
        <div className="flex gap-2">
          {page > 1 ? (
            <Link href={address(page - 1)} className={LINK}>
              Previous
            </Link>
          ) : null}
          {page * PAGE < total ? (
            <Link href={address(page + 1)} className={LINK}>
              Next
            </Link>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
