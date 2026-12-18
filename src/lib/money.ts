/** Money is kept as whole paise. These helpers avoid floating point maths. */

/** "320" -> 32000, "320.5" -> 32050. Returns null for anything else. */
export function rupeesToPaise(input: string): number | null {
  const match = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  const [, rupees, paise = ""] = match;
  return Number(rupees) * 100 + Number(paise.padEnd(2, "0"));
}

/** The value shown in a price input: 32000 -> "320", 32050 -> "320.50". */
export function paiseToInput(paise: number): string {
  const rupees = Math.floor(paise / 100);
  const rest = paise % 100;
  return rest === 0 ? String(rupees) : `${rupees}.${String(rest).padStart(2, "0")}`;
}

/** 119000 -> "₹1,190". */
export function formatPaise(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);
}
