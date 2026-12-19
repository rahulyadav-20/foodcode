/**
 * The admin colours by name. Put the class on an element, then use bg-tone,
 * border-tone and text-tone inside it. Spelt out so the styles are generated.
 */
export const TONE = {
  blue: "tone-blue",
  orange: "tone-orange",
  aqua: "tone-aqua",
  violet: "tone-violet",
  magenta: "tone-magenta",
  good: "tone-good",
  warning: "tone-warning",
  critical: "tone-critical",
  quiet: "tone-quiet",
} as const;

export type Tone = keyof typeof TONE;
