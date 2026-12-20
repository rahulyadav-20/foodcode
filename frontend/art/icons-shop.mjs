/** Icons for the counter, the kitchen and the dining room. */
import {
  C, THREE, add, ball, cyl, dice, gloss, grainy, group, label, lathe, mat, metal, painted, polygon, rbox, rounded, slab, torus, tube, woodGrain,
} from "./studio.mjs";

const HALF = Math.PI / 2;

/** The shop front, with a striped awning and a lit window. */
function house() {
  const g = group();
  const wall = mat(C.cream, { roughness: 0.8 });
  const trim = gloss(C.ink);
  add(g, rbox(2.2, 1.5, 1.3, 0.05), wall, { at: [0, 0.75, 0] });
  add(g, rbox(2.4, 0.52, 1.45, 0.07), trim, { at: [0, 1.76, 0] });
  add(g, rbox(2.5, 0.1, 1.55, 0.04), mat(C.kraft), { at: [0, 0.04, 0] });
  const sign = label("FOOD CODE", { width: 2.2, height: 0.34, color: C.gold });
  sign.position.set(0, 1.82, 0.73);
  g.add(sign);
  for (let i = 0; i < 8; i++) {
    const colour = gloss(i % 2 ? C.white : C.chili);
    const x = -0.98 + i * 0.28;
    add(g, rbox(0.28, 0.05, 0.55, 0.02), colour, { at: [x, 1.25, 0.86], turn: [0.42, 0, 0] });
    add(g, cyl(0.14, 0.14, 0.05, 32), colour, { at: [x, 1.12, 1.1], turn: [HALF, 0, 0] });
  }
  add(g, rbox(0.56, 0.98, 0.08), mat(C.leather), { at: [0.55, 0.55, 0.66] });
  add(g, rbox(0.4, 0.5, 0.04), gloss("#9fd4f2"), { at: [0.55, 0.72, 0.7] });
  add(g, ball(0.035), metal(C.brass), { at: [0.36, 0.5, 0.73] });
  add(g, rbox(0.92, 0.68, 0.08), trim, { at: [-0.45, 0.68, 0.66] });
  add(g, rbox(0.8, 0.56, 0.04), gloss("#ffd977", { emissive: "#c98a10", emissiveIntensity: 0.4 }), { at: [-0.45, 0.68, 0.7] });
  add(g, rbox(0.03, 0.56, 0.03), trim, { at: [-0.45, 0.68, 0.73] });
  for (const x of [-1.05, 1.08]) {
    add(g, cyl(0.14, 0.1, 0.22), gloss("#b4532a"), { at: [x, 0.19, 0.86] });
    for (const [dx, dy, r] of [[0, 0.4, 0.15], [-0.08, 0.34, 0.1], [0.09, 0.35, 0.1]]) add(g, ball(r), mat(C.leaf, { roughness: 0.7 }), { at: [x + dx, dy, 0.86] });
  }
  return g;
}

/** A printed bill off the roll, curling at the top. */
function receipt() {
  const g = group();
  const paper = painted(512, 900, (draw, w, h) => {
    draw.fillStyle = "#fbf9f2";
    draw.fillRect(0, 0, w, h);
    draw.fillStyle = "#1c241a";
    draw.textAlign = "center";
    draw.font = "900 62px 'Arial Black', Arial";
    draw.fillText("FOOD CODE", w / 2, 130);
    draw.fillStyle = "#9aa096";
    for (let y = 200; y < 640; y += 62) {
      draw.fillRect(50, y, 200 + ((y * 7) % 90), 22);
      draw.fillRect(370, y, 92, 22);
    }
    draw.fillStyle = "#1c241a";
    draw.fillRect(50, 660, w - 100, 8);
    draw.font = "900 72px 'Arial Black', Arial";
    draw.fillText("TOTAL ₹", w / 2, 760);
    // The torn edge.
    draw.globalCompositeOperation = "destination-out";
    for (let x = 0; x < w; x += 40) {
      draw.beginPath();
      draw.moveTo(x, h);
      draw.lineTo(x + 20, h - 34);
      draw.lineTo(x + 40, h);
      draw.fill();
    }
  });
  const sheet = new THREE.PlaneGeometry(1.2, 2.1, 1, 80);
  const at = sheet.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const up = at.getY(i) / 2.1 + 0.5;
    at.setZ(i, Math.sin(up * 4) * 0.09 - Math.max(0, up - 0.8) ** 2 * 7);
  }
  sheet.computeVertexNormals();
  add(g, sheet, mat("#ffffff", { map: paper, roughness: 0.75, alphaTest: 0.5, side: THREE.DoubleSide }), { at: [0, 1.05, 0] });
  add(g, cyl(0.17, 0.17, 1.26), gloss("#e9e5da"), { at: [0, 2.0, -0.3], turn: [0, 0, HALF] });
  return g;
}

/** A card machine with a chip card in its slot. */
function card() {
  const g = group();
  const body = gloss("#27303a");
  add(g, rbox(1.25, 0.34, 2.0, 0.16), body, { at: [0, 0.2, 0] });
  add(g, rbox(1.02, 0.06, 0.74, 0.03), gloss("#0f1a14"), { at: [0, 0.39, -0.5] });
  const screen = label("₹ 250\nPAY", { width: 0.9, height: 0.6, color: "#9ff06a" });
  screen.rotation.x = -HALF;
  screen.position.set(0, 0.425, -0.5);
  g.add(screen);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      const colour = row === 3 ? [C.chili, C.gold, "#1fae4b"][col] : "#e8ebee";
      add(g, rbox(0.25, 0.09, 0.16, 0.035), gloss(colour), { at: [-0.32 + col * 0.32, 0.38, 0.09 + row * 0.23] });
    }
  }
  const chip = group(g, { at: [0, 0.3, -1.22], turn: [0.12, 0, 0] });
  add(chip, rbox(0.9, 0.05, 0.72, 0.024), gloss(C.blue));
  add(chip, rbox(0.2, 0.02, 0.15, 0.008), metal(C.brass), { at: [-0.24, 0.035, -0.1] });
  for (let i = 0; i < 4; i++) add(chip, rbox(0.12, 0.012, 0.045, 0.004), mat("#dfe9ff"), { at: [-0.27 + i * 0.17, 0.03, 0.1] });
  return g;
}

/** A flame made of nested drops. */
export function flame(parent, at, size = 1) {
  const drop = lathe([[0, 0], [0.09, 0.05], [0.11, 0.13], [0.07, 0.25], [0.025, 0.36], [0, 0.44]], 32);
  const hot = (color, glow) => mat("#000000", { emissive: color, emissiveIntensity: glow, roughness: 1, envMapIntensity: 0 });
  add(parent, drop, hot("#ff5a0a", 1), { at, size: [size, size, size], shadow: false });
  add(parent, drop, hot("#ffc21a", 1), { at: [at[0], at[1] + 0.01, at[2] + 0.07 * size], size: [size * 0.62, size * 0.66, size * 0.62], shadow: false });
}

/** A black wok with a wooden handle. */
export function wokBody(parent, enamel) {
  const iron = enamel ? gloss(enamel, { side: THREE.DoubleSide }) : metal("#3b4045", { roughness: 0.36, side: THREE.DoubleSide });
  add(parent, lathe([[0, 0], [0.34, 0.02], [0.66, 0.16], [0.9, 0.4], [1.02, 0.66], [1.08, 0.68], [1.04, 0.71], [0.98, 0.66], [0.86, 0.43], [0.62, 0.22], [0.32, 0.09], [0, 0.07]]), iron);
  add(parent, torus(1.045, 0.035), metal("#80878e"), { at: [0, 0.69, 0], turn: [HALF, 0, 0] });
  add(parent, cyl(0.075, 0.075, 0.34), metal("#70767d"), { at: [1.18, 0.7, 0], turn: [0, 0, HALF - 0.14] });
  add(parent, cyl(0.12, 0.095, 0.82), mat("#ffffff", { map: woodGrain(24, 34, 5, 2), roughness: 0.55, clearcoat: 0.4 }), {
    at: [1.7, 0.775, 0],
    turn: [0, 0, HALF - 0.14],
  });
}

/** Vegetables and noodles caught in the air above the wok. */
export function tossed(parent, seed = 5, lift = 0) {
  const roll = dice(seed);
  const noodle = gloss("#f2c04a");
  for (let i = 0; i < 16; i++) {
    const x = (roll() - 0.5) * 1.3;
    const z = (roll() - 0.5) * 0.7;
    const y = 0.78 + roll() * 0.55 + lift;
    add(parent, tube([[x - 0.3, y - 0.1, z], [x - 0.08, y + 0.2 * roll(), z + 0.1], [x + 0.12, y - 0.06, z - 0.08], [x + 0.32, y + 0.12 * roll(), z]], 0.022, 40), noodle);
  }
  const bits = ["#4f9a2c", "#d5321f", "#ff8b1f", "#8cc63f", "#fff0c4"];
  for (let i = 0; i < 26; i++) {
    add(parent, rbox(0.13, 0.1, 0.11, 0.035), gloss(bits[i % bits.length]), {
      at: [(roll() - 0.5) * 1.5, 0.7 + roll() * 0.85 + lift, (roll() - 0.5) * 0.8],
      turn: [roll() * 6, roll() * 6, roll() * 6],
    });
  }
}

function cooking() {
  const g = group();
  const body = group(g, { at: [0, 0.3, 0] });
  wokBody(body, C.chili);
  // A bed of noodles in the pan, with more in the air.
  add(body, ball(0.86), gloss("#f2b634"), { at: [0, 0.54, 0], size: [1, 0.3, 1] });
  tossed(group(body, { at: [0, -0.12, 0], size: 1 }), 5);
  for (const [x, z, s] of [[-0.45, 0.3, 0.9], [0, 0.5, 1.1], [0.45, 0.3, 0.9]]) flame(g, [x, 0, z], s);
  return g;
}

/** A desk calendar on two rings. */
function calendar() {
  const g = group();
  const page = painted(600, 560, (draw, w, h) => {
    draw.fillStyle = "#fdfcf8";
    draw.fillRect(0, 0, w, h);
    draw.fillStyle = C.chili;
    draw.fillRect(0, 0, w, 140);
    draw.fillStyle = "#fff";
    draw.font = "900 74px 'Arial Black', Arial";
    draw.textAlign = "center";
    draw.fillText("BOOKED", w / 2, 100);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 5; col++) {
        const chosen = row === 2 && col === 2;
        draw.fillStyle = chosen ? C.leaf : "#c9cfc6";
        draw.beginPath();
        draw.roundRect(40 + col * 108, 175 + row * 92, 82, 68, 16);
        draw.fill();
        if (chosen) {
          draw.strokeStyle = "#fff";
          draw.lineWidth = 12;
          draw.beginPath();
          draw.moveTo(40 + col * 108 + 20, 175 + row * 92 + 34);
          draw.lineTo(40 + col * 108 + 36, 175 + row * 92 + 50);
          draw.lineTo(40 + col * 108 + 64, 175 + row * 92 + 20);
          draw.stroke();
        }
      }
    }
  });
  const leaf = group(g, { at: [0, 0.95, 0], turn: [-0.14, 0, 0] });
  add(leaf, rbox(1.95, 1.82, 0.22, 0.08), gloss("#8d1f14"), { at: [0, 0, -0.1] });
  add(leaf, new THREE.PlaneGeometry(1.82, 1.7), mat("#ffffff", { map: page, roughness: 0.6 }), { at: [0, -0.01, 0.016] });
  for (const x of [-0.5, 0.5]) add(leaf, torus(0.15, 0.045), metal(), { at: [x, 0.93, -0.06], turn: [0, HALF, 0] });
  return g;
}

/** A plate laid with a fork and a knife. */
function plate() {
  const g = group();
  add(g, lathe([[0, 0.04], [0.6, 0.05], [0.68, 0.07], [0.92, 0.17], [0.95, 0.15], [0.9, 0.12], [0.66, 0], [0, 0]]), gloss(C.white));
  add(g, torus(0.8, 0.016), metal(C.brass), { at: [0, 0.125, 0], turn: [HALF, 0, 0] });
  const steel = metal();
  const fork = group(g, { at: [-1.22, 0.05, 0] });
  add(fork, rbox(0.11, 0.06, 1.15, 0.03), steel, { at: [0, 0, 0.4] });
  add(fork, rbox(0.27, 0.05, 0.22, 0.024), steel, { at: [0, 0, -0.26] });
  for (const x of [-0.105, -0.035, 0.035, 0.105]) add(fork, rbox(0.045, 0.045, 0.46, 0.02), steel, { at: [x, 0, -0.56] });
  const knife = group(g, { at: [1.22, 0.05, 0] });
  add(knife, rbox(0.14, 0.07, 0.8, 0.034), steel, { at: [0, 0, 0.58] });
  add(knife, slab(polygon([[-0.07, -0.2], [0.11, -0.2], [0.11, 0.62], [0.04, 0.84], [-0.07, 0.72]]), 0.025, 0.012), steel, { turn: [-HALF, 0, 0] });
  return g;
}

/** A steel pot with its lid tipped, and steam. */
function pot() {
  const g = group();
  const steel = metal("#cfd6dd", { side: THREE.DoubleSide, roughness: 0.2 });
  add(g, lathe([[0, 0], [0.82, 0], [0.9, 0.1], [0.9, 0.96], [0.97, 0.99], [0.95, 1.03], [0.85, 0.99], [0.84, 0.12], [0, 0.08]]), steel);
  add(g, torus(0.9, 0.03), metal(C.brass), { at: [0, 0.16, 0], turn: [HALF, 0, 0] });
  add(g, cyl(0.83, 0.83, 0.04), gloss("#c8481a"), { at: [0, 0.8, 0] });
  for (const side of [-1, 1]) add(g, torus(0.24, 0.065, Math.PI), gloss(C.ink), { at: [side * 0.92, 0.82, 0], turn: [HALF, 0, -side * HALF] });
  const lid = group(g, { at: [0.12, 1.32, -0.1], turn: [-0.1, 0, -0.3] });
  add(lid, lathe([[0, 0.3], [0.5, 0.22], [0.86, 0.08], [0.96, 0], [0, 0]]), steel);
  add(lid, ball(0.15), gloss(C.ink), { at: [0, 0.4, 0] });
  const steam = mat("#ffffff", { transparent: true, opacity: 0.55, roughness: 1, depthWrite: false });
  for (const [x, z] of [[-0.55, 0.3], [-0.2, 0.5]]) add(g, tube([[x, 1.05, z], [x - 0.14, 1.4, z], [x + 0.05, 1.75, z], [x - 0.1, 2.05, z]], 0.04), steam);
  return g;
}

/** A wooden chair with a padded seat. */
export function chair(upholstery = C.leaf) {
  const g = group();
  const wood = mat("#ffffff", { map: woodGrain(24, 36, 12, 2), roughness: 0.45, clearcoat: 0.5 });
  const pad = mat(upholstery, { roughness: 0.75, sheen: 1, sheenColor: "#e8ffc4", sheenRoughness: 0.5 });
  for (const x of [-0.5, 0.5]) {
    add(g, cyl(0.075, 0.055, 0.95, 24), wood, { at: [x, 0.47, 0.48] });
    add(g, rbox(0.13, 2.15, 0.13, 0.05), wood, { at: [x, 1.06, -0.52], turn: [-0.05, 0, 0] });
  }
  add(g, rbox(1.2, 0.14, 1.18, 0.05), wood, { at: [0, 0.94, 0] });
  add(g, rbox(1.1, 0.18, 1.04, 0.09), pad, { at: [0, 1.08, 0.04] });
  add(g, rbox(0.96, 0.62, 0.16, 0.09), pad, { at: [0, 1.72, -0.53], turn: [-0.05, 0, 0] });
  add(g, rbox(1.14, 0.12, 0.15, 0.05), wood, { at: [0, 2.12, -0.58] });
  return g;
}

/** A brass service bell. */
function bell() {
  const g = group();
  add(g, cyl(1.05, 1.1, 0.2), gloss(C.ink), { at: [0, 0.1, 0] });
  add(g, cyl(0.96, 0.96, 0.08), metal(C.brass), { at: [0, 0.23, 0] });
  add(g, lathe([[0.9, 0], [0.88, 0.14], [0.8, 0.4], [0.62, 0.64], [0.36, 0.8], [0, 0.86]]), metal("#eab648", { roughness: 0.16, side: THREE.DoubleSide }), { at: [0, 0.26, 0] });
  add(g, cyl(0.07, 0.07, 0.2), metal(), { at: [0, 1.2, 0] });
  add(g, ball(0.17), metal("#eab648"), { at: [0, 1.36, 0] });
  return g;
}

/** Two paper carry bags. */
function bags() {
  const g = group();
  const bag = (at, width, height, colour, sign, turn) => {
    const b = group(g, { at, turn: [0, turn, 0] });
    const paper = mat("#ffffff", { map: grainy(colour, 16), roughness: 0.85 });
    add(b, rbox(width, height, width * 0.55, 0.04), paper, { at: [0, height / 2, 0] });
    add(b, rbox(width * 1.02, 0.14, width * 0.57, 0.03), mat("#ffffff", { map: grainy(colour, 30, 2), color: "#e8ded2" }), { at: [0, height, 0] });
    for (const z of [-width * 0.2, width * 0.2]) add(b, torus(width * 0.2, 0.028, Math.PI), mat(C.leather), { at: [0, height + 0.05, z] });
    if (sign) {
      const stamp = label(sign, { width: width * 0.8, height: width * 0.5, color: C.deepLeaf });
      stamp.position.set(0, height * 0.46, width * 0.276 + 0.004);
      b.add(stamp);
    }
  };
  bag([0.5, 0, -0.35], 0.95, 1.55, C.gold, "", -0.25);
  bag([-0.25, 0, 0.2], 1.15, 1.35, C.kraft, "FOOD\nCODE", 0.2);
  return g;
}

/** A steel thali with small bowls: the set meal. */
function party() {
  const g = group();
  const steel = metal("#d5dbe1", { side: THREE.DoubleSide, roughness: 0.24 });
  add(g, lathe([[0, 0.03], [1.28, 0.03], [1.38, 0.16], [1.42, 0.15], [1.33, 0], [0, 0]]), steel);
  const cup = lathe([[0, 0.04], [0.22, 0.05], [0.3, 0.14], [0.33, 0.3], [0.36, 0.3], [0.32, 0.12], [0.24, 0], [0, 0]], 48);
  for (const [x, z, colour] of [[-0.72, -0.45, "#b8461c"], [0, -0.82, "#d9a12f"], [0.72, -0.45, "#4f8a28"]]) {
    add(g, cup, steel, { at: [x, 0.03, z] });
    add(g, cyl(0.3, 0.3, 0.02), gloss(colour), { at: [x, 0.27, z] });
  }
  add(g, ball(0.45), mat("#fdf7e6", { map: grainy("#fdf7e6", 40, 4), roughness: 0.85 }), { at: [-0.35, 0.06, 0.35], size: [1, 0.55, 0.9] });
  const roti = mat("#ffffff", { map: grainy("#e3b066", 80, 8), roughness: 0.8 });
  for (let i = 0; i < 2; i++) add(g, cyl(0.46, 0.46, 0.05), roti, { at: [0.55 - i * 0.05, 0.08 + i * 0.06, 0.4 + i * 0.03] });
  add(g, torus(0.14, 0.05, Math.PI * 1.3), gloss("#7dbb32"), { at: [0.02, 0.08, 0.95], turn: [HALF, 0, 0] });
  return g;
}

/** A printed menu card with coloured index tabs. */
function dividers() {
  const g = group();
  const book = group(g, { turn: [-0.1, -0.12, 0] });
  add(book, rbox(1.55, 2.0, 0.16, 0.06), mat(C.deepLeaf, { roughness: 0.6, clearcoat: 0.3 }), { at: [0, 1.0, 0.12] });
  add(book, rbox(1.46, 1.92, 0.22, 0.03), mat("#fbf6e6"), { at: [0.06, 1.0, -0.06] });
  add(book, rbox(1.55, 2.0, 0.08, 0.03), mat(C.deepLeaf), { at: [0, 1.0, -0.2] });
  [C.chili, C.gold, C.blue].forEach((colour, i) => add(book, rbox(0.3, 0.4, 0.06, 0.028), gloss(colour), { at: [0.86, 1.6 - i * 0.55, -0.05 - i * 0.02] }));
  add(book, slab(rounded(1.3, 1.74, 0.08), 0.01, 0.012), metal(C.brass), { at: [0, 1.0, 0.19] });
  add(book, slab(rounded(1.22, 1.66, 0.06), 0.02, 0.012), mat(C.deepLeaf, { roughness: 0.6 }), { at: [0, 1.0, 0.2] });
  const title = label("FOOD\nCODE\nMENU", { width: 1.05, height: 1.2, color: C.gold });
  title.position.set(0, 1.0, 0.235);
  book.add(title);
  return g;
}

export const SHOP_ICONS = { house, receipt, card, cooking, calendar, plate, pot, chair, bell, bags, party, dividers };
