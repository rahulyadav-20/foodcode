/** One value of a CSV file. */
export function csvField(cell: unknown): string {
  if (cell === null || cell === undefined) return "";
  let text = typeof cell === "object" ? JSON.stringify(cell) : String(cell);
  // A spreadsheet must not run text that looks like a formula.
  if (typeof cell === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Rows with the same keys, as a file Excel reads. */
export function rowsToCsv(rows: Record<string, unknown>[]): string {
  const columns = Object.keys(rows[0] ?? {});
  const lines = [columns, ...rows.map((row) => columns.map((column) => row[column]))];
  // The first character tells Excel the file is UTF-8.
  return `\uFEFF${lines.map((line) => line.map(csvField).join(",")).join("\r\n")}`;
}
