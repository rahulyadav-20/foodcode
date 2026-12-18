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

/** "₹90", or "Half ₹50 · Full ₹90" when the dish has other sizes. */
export function priceLabel(
  fullPaise: number,
  options: { kind: string; name: string; price_paise: number }[],
): string {
  const sizes = options
    .filter((option) => option.kind === "size")
    .sort((a, b) => a.price_paise - b.price_paise);
  if (sizes.length === 0) return formatPaise(fullPaise);
  return [...sizes.map((size) => `${size.name} ${formatPaise(size.price_paise)}`), `Full ${formatPaise(fullPaise)}`].join(" · ");
}
