import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";

import { readMenuWithClaude, rowsFromReading, type MenuReader } from "@/lib/menu-ai";
import { CSV_EXAMPLE, guessDiet, guessPlate, importSchema, parseMenuCsv, planImport, readPrice, type ImportRow } from "@/lib/menu-import";

describe("reading a menu saved as CSV", () => {
  it("reads the example, including a dish with no Half price", () => {
    const { rows, problems } = parseMenuCsv(CSV_EXAMPLE);
    expect(problems).toEqual([]);
    expect(rows).toEqual([
      { category: "Veg Soup", name: "Veg Manchow Soup", diet: "veg", full: 90, half: 50 },
      { category: "Non-Veg Starters", name: "Chicken Lollipop", diet: "non_veg", full: 190, half: 110 },
      { category: "Breads", name: "Butter Naan", diet: "veg", full: 40, half: null },
    ]);
  });

  it("accepts rupee marks, quoted names with commas, tabs, semicolons and other column names", () => {
    expect(readPrice("₹1,250/-")).toBe(1250);
    expect(readPrice("Rs. 90")).toBe(90);
    expect(readPrice("90.50")).toBe(90.5);
    expect(readPrice("")).toBeNull();
    expect(readPrice("free")).toBeNull();
    expect(readPrice("0")).toBeNull();

    const quoted = parseMenuCsv('Section,Dish,Price\n"Rice","Egg Rice, Special","₹150"\n');
    expect(quoted.rows).toEqual([{ category: "Rice", name: "Egg Rice, Special", diet: "non_veg", full: 150, half: null }]);
    expect(parseMenuCsv("Name\tFull\nDal Fry\t120").rows[0]).toMatchObject({ name: "Dal Fry", full: 120, category: "Menu" });
    expect(parseMenuCsv("Name;Full;Half\nDal Fry;120;70").rows[0]).toMatchObject({ full: 120, half: 70 });
    // A file saved by Excel starts with an invisible mark.
    expect(parseMenuCsv("\uFEFFName,Full\r\nDal,100\r\n").rows).toHaveLength(1);
  });

  it("names a line it cannot use instead of guessing", () => {
    const result = parseMenuCsv("Name,Full\nDal Fry,120\nMystery dish,\n");
    expect(result.rows.map((row) => row.name)).toEqual(["Dal Fry"]);
    expect(result.problems).toEqual(["Line 3: Mystery dish has no price, so it is left out."]);
    expect(parseMenuCsv("Dal Fry,120").problems[0]).toMatch(/first line must name the columns/);
    expect(parseMenuCsv("").rows).toEqual([]);
  });

  it("limits how many dishes one file can add", () => {
    const many = ["Name,Full", ...Array.from({ length: 305 }, (_, i) => `Dish ${i},10`)].join("\n");
    const result = parseMenuCsv(many);
    expect(result.rows).toHaveLength(300);
    expect(result.problems.at(-1)).toMatch(/first 300/);
  });
});

describe("guessing what a dish is", () => {
  it("is veg unless the name or section says otherwise", () => {
    expect(guessDiet("Paneer Chilly")).toBe("veg");
    expect(guessDiet("Chicken Fried Rice")).toBe("non_veg");
    expect(guessDiet("Fried Rice", "Non-Veg Rice")).toBe("non_veg");
    expect(guessDiet("Egg Curry")).toBe("non_veg");
    expect(guessDiet("Eggless Cake")).toBe("veg");
  });

  it("picks a drawing", () => {
    expect(guessPlate("Veg Hakka Noodles")).toBe("noodles");
    expect(guessPlate("Chicken Biryani")).toBe("rice");
    expect(guessPlate("Butter Naan")).toBe("bread");
    expect(guessPlate("Sweet Lassi")).toBe("glass");
    expect(guessPlate("Veg Manchow Soup")).toBe("bowl");
    expect(guessPlate("Chicken Lollipop")).toBe("skewer");
    expect(guessPlate("Veg Manchurian Dry")).toBe("dry");
  });
});

const row = (name: string, category = "Soup", extra: Partial<ImportRow> = {}): ImportRow => ({ category, name, diet: "veg", full: 100, half: null, ...extra });

describe("working out what is new", () => {
  it("leaves dishes already on the menu alone, however they are spelt", () => {
    const plan = planImport([row("Veg Manchow Soup"), row("veg  manchow-soup!"), row("Hot & Sour Soup"), row("Hot and sour soup ")], {
      categories: ["Soup"],
      dishes: ["Veg Manchow Soup"],
    });
    expect(plan.add.map((dish) => dish.name)).toEqual(["Hot & Sour Soup", "Hot and sour soup "]);
    expect(plan.skipped.map((dish) => dish.name)).toEqual(["Veg Manchow Soup", "veg  manchow-soup!"]);
  });

  it("names the new sections once, and keeps the spelling of one already on the menu", () => {
    const plan = planImport([row("A", "Breads"), row("B", "breads"), row("C", "SOUP"), row("D", "Desserts")], {
      categories: ["Soup"],
      dishes: [],
    });
    expect(plan.newCategories).toEqual(["Breads", "Desserts"]);
    expect(plan.add.map((dish) => dish.category)).toEqual(["Breads", "Breads", "Soup", "Desserts"]);
  });

  it("refuses an empty list, a dish with no price, and a list that is too long", () => {
    expect(importSchema.safeParse([]).success).toBe(false);
    expect(importSchema.safeParse([{ ...row("A"), full: null }]).success).toBe(false);
    expect(importSchema.safeParse([{ ...row("A"), full: 0 }]).success).toBe(false);
    expect(importSchema.safeParse([{ ...row("A"), half: -5 }]).success).toBe(false);
    expect(importSchema.safeParse([{ ...row(" "), full: 10 }]).success).toBe(false);
    expect(importSchema.safeParse([{ ...row("A"), diet: "maybe" }]).success).toBe(false);
    expect(importSchema.safeParse(Array.from({ length: 301 }, (_, i) => row(`Dish ${i}`))).success).toBe(false);
    expect(importSchema.safeParse([row("A"), row("B", "Soup", { half: 60 })]).success).toBe(true);
  });
});

describe("what Claude returns", () => {
  const reading = {
    dishes: [
      { category: " Soup ", name: " Veg Manchow Soup ", diet: "veg" as const, half_price: 50, full_price: 90 },
      { category: "", name: "Chicken Lollipop", diet: "unknown" as const, half_price: null, full_price: 190 },
      // A Half price that is not below the Full price cannot be right.
      { category: "Rice", name: "Egg Rice", diet: "non_veg" as const, half_price: 200, full_price: 150 },
      { category: "Rice", name: "Mystery", diet: "unknown" as const, half_price: null, full_price: null },
      { category: "Rice", name: "   ", diet: "veg" as const, half_price: null, full_price: 10 },
    ],
    notes: "The last page was cut off.",
  };

  it("becomes rows to check, guessing a diet it was not told, and flagging a missing price", () => {
    const { rows, notes } = rowsFromReading(reading);
    expect(rows).toEqual([
      { category: "Soup", name: "Veg Manchow Soup", diet: "veg", full: 90, half: 50 },
      { category: "Menu", name: "Chicken Lollipop", diet: "non_veg", full: 190, half: null },
      { category: "Rice", name: "Egg Rice", diet: "non_veg", full: 150, half: null },
      { category: "Rice", name: "Mystery", diet: "veg", full: null, half: null },
    ]);
    expect(notes).toEqual(["The last page was cut off.", "1 dish has no price yet. Type it in, or leave the dish out."]);
  });

  /** A stand-in for the SDK, so no real request is made. */
  const reader = (answer: unknown): MenuReader & { sent: () => unknown } => {
    const parse = vi.fn<(body: unknown) => Promise<unknown>>(async () => answer);
    return { messages: { parse } as unknown as MenuReader["messages"], sent: () => parse.mock.calls[0]?.[0] };
  };
  const picture = { bytes: new Uint8Array([1, 2, 3]), type: "image/jpeg" };

  it("sends the picture, asks for the dishes, and returns what came back", async () => {
    const fake = reader({ stop_reason: "end_turn", parsed_output: reading });
    const result = await readMenuWithClaude(picture, fake);
    expect(result).toMatchObject({ ok: true, rows: expect.any(Array) });
    const sent = fake.sent() as { model: string; messages: { content: { type: string; source?: { media_type: string; data: string } }[] }[] };
    expect(sent.model).toBe("claude-opus-5-5");
    expect(sent.messages[0]!.content[0]).toEqual({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "AQID" } });
    expect(sent.messages[0]!.content[1]!.type).toBe("text");

    const pdf = reader({ stop_reason: "end_turn", parsed_output: reading });
    await readMenuWithClaude({ bytes: new Uint8Array([1]), type: "application/pdf" }, pdf);
    expect((pdf.sent() as typeof sent).messages[0]!.content[0]!.type).toBe("document");
  });

  it("says plainly when it cannot read the picture", async () => {
    expect(await readMenuWithClaude(picture, reader({ stop_reason: "refusal", parsed_output: null }))).toMatchObject({ ok: false, message: expect.stringContaining("could not read") });
    expect(await readMenuWithClaude(picture, reader({ stop_reason: "max_tokens", parsed_output: null }))).toMatchObject({ ok: false, message: expect.stringContaining("too long") });
    expect(await readMenuWithClaude(picture, reader({ stop_reason: "end_turn", parsed_output: null }))).toMatchObject({ ok: false });
    expect(await readMenuWithClaude(picture, reader({ stop_reason: "end_turn", parsed_output: { dishes: [], notes: "" } }))).toMatchObject({
      ok: false,
      message: expect.stringContaining("No dishes"),
    });
  });

  it("turns a failed request into a sentence the owner can act on", async () => {
    const failing = (status: number) => ({
      messages: {
        parse: async () => {
          throw Anthropic.APIError.generate(status, { error: { message: "x" } }, "x", new Headers());
        },
      } as unknown as MenuReader["messages"],
    });
    expect(await readMenuWithClaude(picture, failing(401))).toMatchObject({ ok: false, message: expect.stringContaining("key was not accepted") });
    expect(await readMenuWithClaude(picture, failing(429))).toMatchObject({ ok: false, message: expect.stringContaining("busy") });
    expect(await readMenuWithClaude(picture, failing(400))).toMatchObject({ ok: false, message: expect.stringContaining("could not accept") });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await readMenuWithClaude(picture, failing(500))).toMatchObject({ ok: false, message: "The menu could not be read. Try again." });
  });

  it("asks for a key rather than failing when none is set", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(await readMenuWithClaude(picture)).toMatchObject({ ok: false, message: expect.stringContaining("ANTHROPIC_API_KEY") });
    vi.unstubAllEnvs();
  });

  it("uses the model the owner names", async () => {
    vi.stubEnv("ANTHROPIC_MENU_MODEL", "claude-haiku-5-5");
    const fake = reader({ stop_reason: "end_turn", parsed_output: reading });
    await readMenuWithClaude(picture, fake);
    expect((fake.sent() as { model: string }).model).toBe("claude-haiku-5-5");
    vi.unstubAllEnvs();
  });
});
