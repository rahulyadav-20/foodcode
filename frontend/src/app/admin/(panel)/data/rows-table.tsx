import Link from "next/link";

import { toBox, type Row } from "@/lib/data-screen";

const short = (text: string) => (text.length > 60 ? `${text.slice(0, 60)}…` : text);

/** Rows as they are stored. Scrolls sideways when the columns do not fit. */
export function RowsTable({ rows, columns, hrefFor }: { rows: Row[]; columns: string[]; hrefFor?: (row: Row) => string }) {
  return (
    <div className="relative max-h-[70dvh] overflow-auto rounded-xl border bg-card" tabIndex={0} role="region" aria-label="Rows">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-muted">
          <tr>
            {hrefFor ? <th className="p-2" aria-label="Open" /> : null}
            {columns.map((column) => (
              <th key={column} scope="col" className="p-2 font-bold whitespace-nowrap">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row, i) => (
            <tr key={i}>
              {hrefFor ? (
                <td className="p-1">
                  <Link href={hrefFor(row)} className="inline-flex min-h-11 items-center px-2 font-bold underline">
                    Open
                  </Link>
                </td>
              ) : null}
              {columns.map((column) => (
                <td key={column} className="max-w-80 p-2 whitespace-nowrap" title={toBox(row[column])}>
                  {row[column] === null ? <span className="text-muted-foreground">—</span> : short(toBox(row[column]))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
