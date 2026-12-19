import { describe, expect, it } from "vitest";

import { rowsToCsv } from "@/lib/csv";
import { changesFrom, deleteWarning, explainDataError, keyFrom, rowHref, type Column } from "@/lib/data-screen";

const column = (name: string, type: string, extra: Partial<Column> = {}): Column => ({
  name,
  type,
  nullable: false,
  key: false,
  fixed: false,
  ...extra,
});
const COLUMNS = [
  column("id", "uuid", { key: true, fixed: true }),
  column("note", "text"),
  column("name", "text", { nullable: true }),
  column("amount", "integer"),
  column("value", "jsonb"),
];

/** A form as the page sends it: what each box shows now, and what it showed. */
function form(boxes: Record<string, [now: string, was: string]>) {
  const data = new FormData();
  for (const [name, [now, was]] of Object.entries(boxes)) {
    data.set(`value:${name}`, now);
    data.set(`was:${name}`, was);
  }
  return data;
}

describe("an edited row", () => {
  it("sends only the boxes that changed", () => {
    const sent = form({
      note: ["a\r\nb", "a\nb"],
      name: ["", "Asha"],
      amount: [" 45 ", "12"],
      value: ['{"open":true}', '{"open":false}'],
      id: ["other", "same"],
    });
    expect(changesFrom(sent, COLUMNS)).toEqual({ values: { name: null, amount: "45", value: { open: true } } });
  });

  it("says which box is wrong", () => {
    expect(changesFrom(form({ amount: ["", "12"] }), COLUMNS)).toEqual({ problem: "amount cannot be empty." });
    expect(changesFrom(form({ value: ["{open", "{}"] }), COLUMNS)).toHaveProperty("problem");
    // Text may be empty, where it must have some value.
    expect(changesFrom(form({ note: ["", "x"] }), COLUMNS)).toEqual({ values: { note: "" } });
  });
});

describe("the database screen's words", () => {
  it("explains a refusal", () => {
    expect(explainDataError({ message: "view_only" })).toBe("This table can only be looked at.");
    expect(explainDataError({ code: "23503", message: "violates foreign key" })).toMatch(/tied to this row/);
    expect(explainDataError({ message: "something new" })).toBe("something new");
  });

  it("warns of what a delete takes with it", () => {
    const warning = deleteWarning([
      { table: "order_items", action: "delete", rows: 2 },
      { table: "invoices", action: "update", rows: 1 },
    ]);
    expect(warning).toContain("This also removes 2 rows of order_items. It changes 1 row of invoices.");
    expect(deleteWarning([])).toMatch(/^There is no undo button/);
  });

  it("addresses a row by its key, and reads it back", () => {
    const href = rowHref("expenses", COLUMNS, { id: "a b&c", note: "x" });
    expect(href).toBe("/admin/data/expenses/row?key=%7B%22id%22%3A%22a%20b%26c%22%7D");
    expect(keyFrom(new URL(href, "http://x").searchParams.get("key"))).toEqual({ id: "a b&c" });
    for (const bad of ["", "[1]", "null", "{"]) expect(keyFrom(bad)).toBeNull();
  });

  it("writes a file a spreadsheet will not run", () => {
    expect(rowsToCsv([{ name: '=cmd, "x"', n: -5, gone: null, list: ["a"] }])).toBe(
      '\uFEFFname,n,gone,list\r\n"\'=cmd, ""x""",-5,,"[""a""]"',
    );
  });
});
