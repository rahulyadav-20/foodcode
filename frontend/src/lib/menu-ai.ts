import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

import { guessDiet, MAX_IMPORT, type ReviewRow } from "@/lib/menu-import";

/*
 * Reads a photo or PDF of a menu with Claude and returns the dishes for the
 * owner to check. Nothing is saved here: the owner sees the list first.
 * Needs ANTHROPIC_API_KEY on the server; ANTHROPIC_MENU_MODEL may name a
 * different model (a smaller one costs less).
 */

export const MENU_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export type MenuPhotoType = (typeof MENU_PHOTO_TYPES)[number];

const Reading = z.object({
  dishes: z.array(
    z.object({
      category: z.string(),
      name: z.string(),
      diet: z.enum(["veg", "non_veg", "unknown"]),
      half_price: z.number().nullable(),
      full_price: z.number().nullable(),
    }),
  ),
  notes: z.string(),
});

const PROMPT = `This is a restaurant menu from India, as a photo or PDF. List every dish on it.

- Copy each dish name exactly as printed, keeping its spelling. Do not translate or correct it.
- "category" is the heading the dish sits under, as printed.
- Prices are in rupees. When a dish has two prices (Half and Full, or Small and Large), put the smaller in half_price and the larger in full_price. When it has one price, put it in full_price and leave half_price null.
- "diet" is veg or non_veg when the menu shows it (a green or red mark, or a heading such as Veg Soup) or the dish plainly has chicken, egg, mutton, fish or prawn in it. Otherwise unknown.
- If a price cannot be read, use null. Never invent a dish or a price.
- In "notes", say in one or two short sentences anything you could not read or were unsure of. Use an empty string if there is nothing.`;

export type MenuReading = { ok: true; rows: ReviewRow[]; notes: string[] } | { ok: false; message: string };

/** The part of the SDK this file uses, so a test can stand in for it. */
export type MenuReader = Pick<Anthropic, "messages">;

export const menuReadingConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

/** Turns what Claude returned into rows the owner can check. */
export function rowsFromReading(reading: z.infer<typeof Reading>): { rows: ReviewRow[]; notes: string[] } {
  const rows = reading.dishes
    .map((dish): ReviewRow => {
      const category = dish.category.trim() || "Menu";
      const name = dish.name.trim();
      const full = dish.full_price && dish.full_price > 0 ? dish.full_price : null;
      const half = dish.half_price && dish.half_price > 0 && (full === null || dish.half_price < full) ? dish.half_price : null;
      return { category, name, diet: dish.diet === "unknown" ? guessDiet(name, category) : dish.diet, full, half };
    })
    .filter((row) => row.name)
    .slice(0, MAX_IMPORT);
  const notes = reading.notes.trim() ? [reading.notes.trim()] : [];
  const unpriced = rows.filter((row) => row.full === null).length;
  if (unpriced) notes.push(`${unpriced} ${unpriced === 1 ? "dish has" : "dishes have"} no price yet. Type it in, or leave the dish out.`);
  return { rows, notes };
}

export async function readMenuWithClaude(
  file: { bytes: Uint8Array; type: string },
  client?: MenuReader,
): Promise<MenuReading> {
  if (!client && !menuReadingConfigured()) {
    return { ok: false, message: "Reading a photo needs a Claude key. Add ANTHROPIC_API_KEY to the website's settings, or use a CSV file." };
  }
  const base64 = Buffer.from(file.bytes).toString("base64");
  const source =
    file.type === "application/pdf"
      ? ({ type: "document", source: { type: "base64", media_type: "application/pdf", data: base64 } } as const)
      : ({ type: "image", source: { type: "base64", media_type: file.type as MenuPhotoType, data: base64 } } as const);

  try {
    const claude = client ?? new Anthropic({ timeout: 55_000, maxRetries: 1 });
    const response = await claude.messages.parse({
      model: process.env.ANTHROPIC_MENU_MODEL || "claude-opus-5-5",
      max_tokens: 16000,
      messages: [{ role: "user", content: [source, { type: "text", text: PROMPT }] }],
      output_config: { format: zodOutputFormat(Reading) },
    });
    if (response.stop_reason === "refusal") return { ok: false, message: "Claude could not read this picture. Try a clearer photo of the menu." };
    if (response.stop_reason === "max_tokens") return { ok: false, message: "This menu is too long to read in one go. Send it a page at a time." };
    if (!response.parsed_output) return { ok: false, message: "The menu could not be read. Try a clearer photo." };
    const { rows, notes } = rowsFromReading(response.parsed_output);
    if (rows.length === 0) return { ok: false, message: "No dishes were found in this picture. Check that the whole menu is in the photo and sharp." };
    return { ok: true, rows, notes };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return { ok: false, message: "The Claude key was not accepted. Check ANTHROPIC_API_KEY in the website's settings." };
    if (error instanceof Anthropic.RateLimitError) return { ok: false, message: "Claude is busy or the account limit is reached. Try again in a minute." };
    if (error instanceof Anthropic.BadRequestError) return { ok: false, message: "Claude could not accept this file. Use a JPEG, PNG or PDF that is not too large." };
    if (error instanceof Anthropic.APIConnectionError) return { ok: false, message: "Claude could not be reached, or took too long. Try again, or use a smaller picture." };
    console.error("Menu reading failed", error instanceof Error ? error.message : error);
    return { ok: false, message: "The menu could not be read. Try again." };
  }
}
