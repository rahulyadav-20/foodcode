/** The kinds of plate drawing taken from the original page. */
export const PLATE_KINDS = ["bowl", "rice", "bread", "skewer", "roll", "sweet", "glass"] as const;
export type PlateKind = (typeof PLATE_KINDS)[number];

export type PlateArtSpec = { kind: PlateKind; a: string; b: string };

/** Colours used when a dish gets a new kind of drawing. */
export const PLATE_DEFAULTS: Record<PlateKind, { a: string; b: string }> = {
  bowl: { a: "#e0772b", b: "#3f8f3a" },
  rice: { a: "#e08a2a", b: "#b5451b" },
  bread: { a: "#f5d496", b: "#c2410c" },
  skewer: { a: "#c8471f", b: "#a8361a" },
  roll: { a: "#c8471f", b: "#5e9e3c" },
  sweet: { a: "#7a2e12", b: "#e2a24f" },
  glass: { a: "#ffb52e", b: "#f08c00" },
};

export const PLATE_LABELS: Record<PlateKind, string> = {
  bowl: "Bowl",
  rice: "Rice pot",
  bread: "Bread",
  skewer: "Skewer",
  roll: "Roll or dosa",
  sweet: "Sweet",
  glass: "Glass",
};

const HEX = /^#[0-9a-f]{6}$/i;

/** Checks a value from the database before it is drawn. */
export function parsePlateArt(value: unknown): PlateArtSpec | null {
  if (typeof value !== "object" || value === null) return null;
  const { kind, a, b } = value as Record<string, unknown>;
  if (!PLATE_KINDS.includes(kind as PlateKind)) return null;
  const fallback = PLATE_DEFAULTS[kind as PlateKind];
  return {
    kind: kind as PlateKind,
    a: typeof a === "string" && HEX.test(a) ? a : fallback.a,
    b: typeof b === "string" && HEX.test(b) ? b : fallback.b,
  };
}
