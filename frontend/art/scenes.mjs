/** The larger pictures on the home page: a laid table, and the wok on its flame. */
import { dish, tableTop } from "./food.mjs";
import { chair, flame, tossed, wokBody } from "./icons-shop.mjs";
import { add, cyl, woodGrain, glass, gloss, group, mat, metal, place, rbox, torus } from "./studio.mjs";

const HALF = Math.PI / 2;

export function table() {
  const g = group();
  const top = tableTop();
  add(g, rbox(4.3, 0.18, 4.3, 0.08), top, { at: [0, 1.7, 0] });
  add(g, rbox(3.7, 0.22, 3.7, 0.05), mat("#4a2a14"), { at: [0, 1.52, 0] });
  for (const x of [-1.75, 1.75]) for (const z of [-1.75, 1.75]) add(g, cyl(0.14, 0.09, 1.6, 24), mat("#4a2a14", { roughness: 0.4 }), { at: [x, 0.8, z] });
  [0, HALF, Math.PI, -HALF].forEach((turn) => {
    const side = group(g, { turn: [0, turn, 0] });
    place(side, chair(), { at: [0, 0, 2.55], turn: [0, Math.PI, 0], size: 1.12 });
  });
  const served = [
    ["noodles", "#d99a3b", "#8a3f1b", 0, 1.35],
    ["dry", "#b53a1e", "#3f8f3a", 1.35, 0],
    ["rice", "#5e9e3c", "#c8471f", 0, -1.35],
    ["bowl", "#8a5524", "#3f8f3a", -1.35, 0],
  ];
  for (const [kind, a, b, x, z] of served) place(g, dish(kind, a, b), { at: [x, 1.79, z], size: 0.72 });
  const water = gloss("#bfe4f6", { transparent: true, opacity: 0.75 });
  for (const [x, z] of [[0.95, 1.1], [1.1, -0.95], [-0.95, -1.1], [-1.1, 0.95]]) {
    add(g, cyl(0.15, 0.12, 0.3, 32), water, { at: [x, 1.96, z] });
    add(g, cyl(0.18, 0.13, 0.5, 32), glass("#eefaff", 0.3), { at: [x, 2.05, z] });
  }
  add(g, cyl(0.3, 0.34, 0.1), metal("#d8a03c"), { at: [0, 1.85, 0] });
  add(g, cyl(0.14, 0.14, 0.3), mat("#fdf3df"), { at: [0, 2.04, 0] });
  flame(g, [0, 2.2, 0], 0.55);
  return g;
}

/** The burner, its flames and the wok. The handle points right. */
export function wok() {
  const g = group();
  const iron = metal("#2c3034", { roughness: 0.5 });
  add(g, cyl(0.95, 1.05, 0.16), iron, { at: [0, 0.08, 0] });
  add(g, torus(0.62, 0.05), metal("#565d64"), { at: [0, 0.2, 0], turn: [HALF, 0, 0] });
  for (let i = 0; i < 4; i++) {
    const arm = group(g, { turn: [0, (i * Math.PI) / 2 + 0.78, 0] });
    add(arm, rbox(0.11, 0.62, 0.11, 0.03), iron, { at: [0.98, 0.5, 0] });
    add(arm, rbox(0.4, 0.11, 0.11, 0.03), iron, { at: [0.82, 0.82, 0] });
  }
  for (let i = 0; i < 11; i++) {
    const angle = (i / 11) * Math.PI * 2;
    flame(g, [Math.cos(angle) * 0.62, 0.22, Math.sin(angle) * 0.62], 1.15 + (i % 3) * 0.3);
  }
  wokBody(group(g, { at: [0, 0.84, 0] }));
  return g;
}

export function wokToss() {
  const g = group();
  tossed(group(g, { at: [0, 0.84, 0] }), 5, 0.18);
  return g;
}

/** The round wooden board the home page's dishes turn on, seen from above. */
export function turntable() {
  const g = group();
  const brass = metal("#e2ad45", { roughness: 0.3 });
  add(g, cyl(3, 2.9, 0.3, 128), mat("#3a200f", { roughness: 0.4, clearcoat: 0.6 }), { at: [0, 0.15, 0] });
  const boards = mat("#ffffff", { map: woodGrain(22, 27, 29, 8), roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  add(g, cyl(2.9, 2.9, 0.04, 128), boards, { at: [0, 0.31, 0] });
  for (const [radius, thick] of [[2.93, 0.055], [1.22, 0.022], [0.66, 0.035]]) add(g, torus(radius, thick), brass, { at: [0, 0.335, 0], turn: [HALF, 0, 0] });
  return g;
}
