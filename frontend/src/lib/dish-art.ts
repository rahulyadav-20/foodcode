/*
 * The dish pictures, drawn by the code in frontend/art. A dish shows one of
 * these until the owner adds its photo.
 */
import type { StaticImageData } from "next/image";

import bowl_8a5524_3f8f3a from "@/assets/dishes/bowl-8a5524-3f8f3a.webp";
import bowl_b84a1c_3f8f3a from "@/assets/dishes/bowl-b84a1c-3f8f3a.webp";
import bowl_d9a84a_3f8f3a from "@/assets/dishes/bowl-d9a84a-3f8f3a.webp";
import bowl_e0772b_3f8f3a from "@/assets/dishes/bowl-e0772b-3f8f3a.webp";
import bread_f5d496_c2410c from "@/assets/dishes/bread-f5d496-c2410c.webp";
import dry_8a3f1b_3f8f3a from "@/assets/dishes/dry-8a3f1b-3f8f3a.webp";
import dry_b53a1e_3f8f3a from "@/assets/dishes/dry-b53a1e-3f8f3a.webp";
import dry_d9912b_3f8f3a from "@/assets/dishes/dry-d9912b-3f8f3a.webp";
import dry_efc98a_c0391b from "@/assets/dishes/dry-efc98a-c0391b.webp";
import glass_ffb52e_f08c00 from "@/assets/dishes/glass-ffb52e-f08c00.webp";
import noodles_d9702b_c0391b from "@/assets/dishes/noodles-d9702b-c0391b.webp";
import noodles_d99a3b_8a3f1b from "@/assets/dishes/noodles-d99a3b-8a3f1b.webp";
import noodles_e8b54a_5e9e3c from "@/assets/dishes/noodles-e8b54a-5e9e3c.webp";
import noodles_e8b54a_f6e3bd from "@/assets/dishes/noodles-e8b54a-f6e3bd.webp";
import noodles_eab044_ffd03b from "@/assets/dishes/noodles-eab044-ffd03b.webp";
import rice_5e9e3c_c8471f from "@/assets/dishes/rice-5e9e3c-c8471f.webp";
import rice_a8561f_8a3f1b from "@/assets/dishes/rice-a8561f-8a3f1b.webp";
import rice_c0391b_3f8f3a from "@/assets/dishes/rice-c0391b-3f8f3a.webp";
import rice_e08a2a_b5451b from "@/assets/dishes/rice-e08a2a-b5451b.webp";
import rice_f6e3bd_c8471f from "@/assets/dishes/rice-f6e3bd-c8471f.webp";
import rice_ffd03b_fff3d0 from "@/assets/dishes/rice-ffd03b-fff3d0.webp";
import roll_c8471f_5e9e3c from "@/assets/dishes/roll-c8471f-5e9e3c.webp";
import skewer_c8471f_a8361a from "@/assets/dishes/skewer-c8471f-a8361a.webp";
import sweet_7a2e12_e2a24f from "@/assets/dishes/sweet-7a2e12-e2a24f.webp";
import { PLATE_DEFAULTS, type PlateArtSpec } from "@/lib/plate-art";

/** Named by kind and the two colours. */
export const DISH_PICTURES: Record<string, StaticImageData> = {
  "bowl-8a5524-3f8f3a": bowl_8a5524_3f8f3a,
  "bowl-b84a1c-3f8f3a": bowl_b84a1c_3f8f3a,
  "bowl-d9a84a-3f8f3a": bowl_d9a84a_3f8f3a,
  "bowl-e0772b-3f8f3a": bowl_e0772b_3f8f3a,
  "bread-f5d496-c2410c": bread_f5d496_c2410c,
  "dry-8a3f1b-3f8f3a": dry_8a3f1b_3f8f3a,
  "dry-b53a1e-3f8f3a": dry_b53a1e_3f8f3a,
  "dry-d9912b-3f8f3a": dry_d9912b_3f8f3a,
  "dry-efc98a-c0391b": dry_efc98a_c0391b,
  "glass-ffb52e-f08c00": glass_ffb52e_f08c00,
  "noodles-d9702b-c0391b": noodles_d9702b_c0391b,
  "noodles-d99a3b-8a3f1b": noodles_d99a3b_8a3f1b,
  "noodles-e8b54a-5e9e3c": noodles_e8b54a_5e9e3c,
  "noodles-e8b54a-f6e3bd": noodles_e8b54a_f6e3bd,
  "noodles-eab044-ffd03b": noodles_eab044_ffd03b,
  "rice-5e9e3c-c8471f": rice_5e9e3c_c8471f,
  "rice-a8561f-8a3f1b": rice_a8561f_8a3f1b,
  "rice-c0391b-3f8f3a": rice_c0391b_3f8f3a,
  "rice-e08a2a-b5451b": rice_e08a2a_b5451b,
  "rice-f6e3bd-c8471f": rice_f6e3bd_c8471f,
  "rice-ffd03b-fff3d0": rice_ffd03b_fff3d0,
  "roll-c8471f-5e9e3c": roll_c8471f_5e9e3c,
  "skewer-c8471f-a8361a": skewer_c8471f_a8361a,
  "sweet-7a2e12-e2a24f": sweet_7a2e12_e2a24f,
};

export const pictureName = ({ kind, a, b }: PlateArtSpec) => `${kind}-${a.slice(1)}-${b.slice(1)}`.toLowerCase();

/** Colours without a picture of their own get the usual one of their kind. */
export function dishImage(art: PlateArtSpec): StaticImageData {
  return DISH_PICTURES[pictureName(art)] ?? DISH_PICTURES[pictureName({ kind: art.kind, ...PLATE_DEFAULTS[art.kind] })];
}
