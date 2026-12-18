/*
 * Stock is kept in grams, millilitres or pieces. People buy in kg and litres
 * and cook in grams and millilitres.
 */

export type Unit = "kg" | "litre" | "piece";

export const UNITS: Record<Unit, { label: string; big: string; small: string; factor: number }> = {
  kg: { label: "Weight (kg)", big: "kg", small: "g", factor: 1000 },
  litre: { label: "Liquid (litres)", big: "L", small: "ml", factor: 1000 },
  piece: { label: "Pieces", big: "pcs", small: "pcs", factor: 1 },
};

const amount = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });

/** 1500 grams -> "1.5 kg". */
export const formatStock = (base: number, unit: Unit) => `${amount.format(base / UNITS[unit].factor)} ${UNITS[unit].big}`;

/** 200 -> "200 g". */
export const formatSmall = (base: number, unit: Unit) => `${amount.format(base)} ${UNITS[unit].small}`;

/** "1.5" with a factor of 1000 -> 1500. Null unless it is a plain number up to 3 decimals. */
export function parseQuantity(input: string, factor = 1): number | null {
  const text = input.trim();
  if (!/^\d{1,7}(\.\d{1,3})?$/.test(text)) return null;
  const value = Math.round(Number(text) * factor * 1000) / 1000;
  return value <= 100_000_000 ? value : null;
}

export const EXPENSE_CATEGORIES = [
  "Rent",
  "Salaries",
  "Electricity",
  "Gas",
  "Water",
  "Repairs",
  "Packaging",
  "Marketing",
  "Other",
] as const;

const WORDS: Record<string, string> = {
  stock_choice_required: "Say what happens to the ingredients.",
  empty_purchase: "Add at least one ingredient.",
  bad_quantity: "Enter a quantity above 0.",
  reason_required: "Give a reason.",
  not_allowed: "You do not have permission to do this.",
};

export const stockError = (code: string) => WORDS[code] ?? "It could not be saved. Try again.";
