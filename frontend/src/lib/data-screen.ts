/** Shared by the owner's Database screen: reading values out of and into forms. */

export type Column = { name: string; type: string; nullable: boolean; key: boolean; fixed: boolean };
export type TableInfo = { name: string; rows: number; viewOnly: boolean; columns: Column[] };
export type Row = Record<string, unknown>;

/** A value as it is typed in a box. An empty box stands for "nothing". */
export const toBox = (value: unknown): string =>
  value === null || value === undefined ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);

const isText = (type: string) => type === "text" || type.startsWith("character");
const isJson = (type: string) => type === "jsonb" || type === "json" || type.endsWith("[]");

/**
 * What the boxes of an edit form changed. Only boxes that differ from what the
 * page showed are sent, so a value someone else changed meanwhile is not undone.
 */
export function changesFrom(
  form: FormData,
  columns: Column[],
): { values: Row } | { problem: string } {
  const values: Row = {};
  // Browsers send line breaks as two characters.
  const read = (name: string) => String(form.get(name) ?? "").replaceAll("\r\n", "\n");
  for (const column of columns) {
    if (column.fixed || !form.has(`value:${column.name}`)) continue;
    const typed = read(`value:${column.name}`);
    if (typed === read(`was:${column.name}`)) continue;

    if (typed === "" && column.nullable) values[column.name] = null;
    else if (isText(column.type)) values[column.name] = typed;
    else if (typed.trim() === "") return { problem: `${column.name} cannot be empty.` };
    else if (isJson(column.type)) {
      try {
        values[column.name] = JSON.parse(typed);
      } catch {
        return { problem: `${column.name} is not written correctly. It needs JSON, such as ["a", "b"].` };
      }
    } else values[column.name] = typed.trim();
  }
  return { values };
}

const REASONS: Record<string, string> = {
  order_is_fixed: "An order's amounts and type cannot be changed, and a paid order stays paid.",
  invalid_status_change: "An order cannot go from its status to that one.",
  not_paid: "That status needs the order to be paid.",
  reason_required: "Write why in the reason column too.",
  stock_choice_required: "Cancel this order on the Orders screen, which asks about its ingredients.",
  invoice_is_fixed: "A bill cannot be changed or deleted.",
  app_bill: "A delivery app order has no bill here.",
  app_refund: "A delivery app order has no refund here.",
  view_only: "This table can only be looked at.",
  not_found: "This row is no longer there.",
  bad_request: "That could not be understood.",
};

/** A database refusal in plain words. */
export function explainDataError(error: { code?: string; message: string }): string {
  if (REASONS[error.message]) return REASONS[error.message];
  if (error.code === "23503") return "Other records are tied to this row, so the database refused.";
  if (error.code === "23505") return "Another row already has that value.";
  if (error.code === "23502") return "A column that must have a value was left empty.";
  if (error.code === "23514") return "The database does not allow that value in this column.";
  return error.message;
}

/** "This also removes 1 row of payments." */
export function deleteWarning(also: { table: string; action: string; rows: number }[]): string {
  const say = (action: string) =>
    also
      .filter((entry) => entry.action === action)
      .map((entry) => `${entry.rows} ${entry.rows === 1 ? "row" : "rows"} of ${entry.table}`)
      .join(", ");
  const removed = say("delete");
  const changed = say("update");
  return [
    removed ? `This also removes ${removed}.` : "",
    changed ? `It changes ${changed}.` : "",
    "There is no undo button. The old values are kept in History.",
  ]
    .filter(Boolean)
    .join(" ");
}

/** The address of one row's page. */
export const rowHref = (table: string, columns: Column[], row: Row) =>
  `/admin/data/${table}/row?key=${encodeURIComponent(
    JSON.stringify(Object.fromEntries(columns.filter((c) => c.key).map((c) => [c.name, row[c.name]]))),
  )}`;

/** The key from an address or a hidden box. */
export function keyFrom(text: unknown): Row | null {
  try {
    const key: unknown = JSON.parse(String(text));
    return key && typeof key === "object" && !Array.isArray(key) ? (key as Row) : null;
  } catch {
    return null;
  }
}

export const tableName = /^[a-z_]{1,63}$/;
