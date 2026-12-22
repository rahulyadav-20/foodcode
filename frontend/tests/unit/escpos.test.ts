import { describe, expect, it } from "vitest";

import { ascii, chunks, columnsFor, kotBytes, kotHtml, testBytes, wrap } from "@/lib/print/escpos";
import type { Ticket } from "@/lib/print/ticket";

const ticket = (extra: Partial<Ticket> = {}): Ticket => ({
  number: "1129",
  where: "Table 4",
  at: "2026-12-22T13:48:00Z",
  items: [
    { qty: 2, name: "Chicken Fried Rice", options: ["Half"] },
    { qty: 1, name: "Veg Hakka Noodles", options: [] },
  ],
  allergy: null,
  note: null,
  cookMinutes: 10,
  widthMm: 80,
  ...extra,
});

/** The printable letters of a ticket, with every printer command skipped over. */
function letters(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0x1b) i += bytes[i + 1] === 0x40 ? 1 : 2; // ESC @ has no value after it, the others have one
    else if (b === 0x1d) i += 2; // GS, the command, one value
    else if (b === 0x0a) out += "\n";
    else if (b >= 0x20 && b <= 0x7e) out += String.fromCharCode(b);
  }
  return out;
}

describe("printer text", () => {
  it("turns signs a printer cannot print into letters", () => {
    expect(ascii("Paneer ₹120 – “hot” café")).toBe('Paneer Rs 120 - "hot" cafe');
    expect(ascii("चिकन")).toBe("????");
    expect(ascii("a\tb\nc")).toBe("a b c");
  });

  it("wraps at spaces, indents, and breaks a word that is too long", () => {
    expect(wrap("one two three four", 9)).toEqual(["one two", "three", "four"]);
    expect(wrap("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
    expect(wrap("hot sauce", 20, 4)).toEqual(["    hot sauce"]);
    expect(wrap("", 10)).toEqual([]);
  });

  it("knows how wide each paper is", () => {
    expect(columnsFor(58)).toBe(32);
    expect(columnsFor(80)).toBe(48);
  });

  it("splits bytes for a printer that takes a little at a time", () => {
    const parts = chunks(Uint8Array.from([1, 2, 3, 4, 5]), 2);
    expect(parts.map((p) => Array.from(p))).toEqual([[1, 2], [3, 4], [5]]);
  });
});

describe("the kitchen ticket", () => {
  it("starts by resetting the printer and ends with feed and a cut", () => {
    const bytes = kotBytes(ticket());
    expect(Array.from(bytes.slice(0, 2))).toEqual([0x1b, 0x40]);
    expect(Array.from(bytes.slice(-6))).toEqual([0x1b, 0x64, 4, 0x1d, 0x56, 1]);
  });

  it("has the number, the table, every dish with its size, and the cooking time, and no price", () => {
    const text = letters(kotBytes(ticket()));
    expect(text).toContain("KITCHEN ORDER TICKET");
    expect(text).toContain("KOT #1129");
    expect(text).toContain("Table 4");
    expect(text).toContain("2 x Chicken Fried Rice");
    expect(text).toContain("    Half");
    expect(text).toContain("1 x Veg Hakka Noodles");
    expect(text).toContain("Cooking time 10 min");
    expect(text).not.toMatch(/Rs|₹/);
  });

  it("shows the allergy in capitals and the note", () => {
    const text = letters(kotBytes(ticket({ allergy: "peanuts", note: "less spicy" })));
    expect(text).toContain("ALLERGY: PEANUTS");
    expect(text).toContain("NOTE: less spicy");
  });

  it("keeps every line within the paper, on both widths", () => {
    for (const widthMm of [58, 80] as const) {
      const long = ticket({ widthMm, items: [{ qty: 1, name: "Extra Large Special Chicken Schezwan Fried Rice With Egg", options: ["Full", "No onion", "Extra spicy"] }] });
      for (const line of letters(kotBytes(long)).split("\n")) expect(line.length).toBeLessThanOrEqual(columnsFor(widthMm));
    }
  });

  it("prints a temporary number for an order taken without internet", () => {
    expect(letters(kotBytes(ticket({ number: "OFF-3" })))).toContain("KOT #OFF-3");
  });

  it("a test slip names the paper width", () => {
    expect(letters(testBytes(58, "Kitchen"))).toContain("Paper 58 mm, 32 letters wide");
  });

  it("the window version has the same facts and cannot be broken by a dish name", () => {
    const html = kotHtml(ticket({ items: [{ qty: 1, name: "<b>Hot</b> & \"spicy\"", options: [] }] }));
    expect(html).toContain("KOT #1129");
    expect(html).toContain("@page{size:80mm auto");
    expect(html).toContain("&lt;b&gt;Hot&lt;/b&gt; &amp; &quot;spicy&quot;");
    expect(html).not.toContain("<b>Hot</b>");
  });
});
