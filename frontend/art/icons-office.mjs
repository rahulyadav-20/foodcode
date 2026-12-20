/** Icons for delivery, money, stock, people and settings. */
import {
  C, THREE, add, ball, cyl, glass, gloss, grainy, group, label, lathe, mat, metal, painted, polygon, rbox, rounded, slab, torus, tube,
} from "./studio.mjs";

const HALF = Math.PI / 2;

/** A delivery scooter with its box. It faces left. */
function scooter() {
  const g = group();
  const paint = gloss(C.chili);
  const dark = gloss("#262b31");
  const tyre = mat("#1b1d20", { roughness: 0.75 });
  for (const x of [-1.15, 1.05]) {
    add(g, torus(0.36, 0.15), tyre, { at: [x, 0.51, 0] });
    add(g, cyl(0.24, 0.24, 0.17), metal(), { at: [x, 0.51, 0], turn: [HALF, 0, 0] });
    add(g, cyl(0.08, 0.08, 0.34), dark, { at: [x, 0.51, 0], turn: [HALF, 0, 0] });
    add(g, torus(0.57, 0.085, Math.PI * 0.72), paint, { at: [x, 0.51, 0], turn: [0, 0, 0.45], size: [1, 1, 2.2] });
  }
  // The body over the back wheel, the floor and the front shield.
  add(g, slab(polygon([[0.12, 0.6], [0.3, 1.24], [1.55, 1.3], [1.7, 1.0], [1.5, 0.82], [1.28, 1.08], [0.82, 1.06], [0.62, 0.52]]), 0.5, 0.07), paint);
  add(g, rbox(1.15, 0.16, 0.56, 0.07), dark, { at: [-0.08, 0.52, 0] });
  add(g, slab(polygon([[-0.82, 0.5], [-0.56, 0.52], [-0.92, 1.62], [-1.14, 1.58]]), 0.52, 0.07), paint);
  add(g, rbox(1.0, 0.2, 0.46, 0.1), dark, { at: [0.72, 1.42, 0] });
  add(g, tube([[-1.15, 0.51, 0], [-1.04, 1.2, 0], [-1.0, 1.82, 0]], 0.065), metal());
  add(g, rbox(0.3, 0.26, 0.46, 0.11), paint, { at: [-1.02, 1.82, 0] });
  add(g, cyl(0.035, 0.035, 1.0), metal(), { at: [-0.98, 1.92, 0], turn: [HALF, 0, 0] });
  for (const z of [-0.5, 0.5]) add(g, cyl(0.065, 0.065, 0.24), dark, { at: [-0.98, 1.92, z], turn: [HALF, 0, 0] });
  add(g, ball(0.13), gloss("#fff4c2", { emissive: "#ffcf4a", emissiveIntensity: 0.55 }), { at: [-1.19, 1.8, 0], size: [0.7, 1, 1] });
  const box = group(g, { at: [1.3, 1.82, 0] });
  add(box, rbox(0.95, 0.84, 0.78, 0.09), gloss(C.leaf));
  add(box, rbox(0.99, 0.14, 0.82, 0.05), dark, { at: [0, 0.4, 0] });
  const logo = label("FOOD\nCODE", { width: 0.76, height: 0.54, color: "#ffffff" });
  logo.position.set(0, -0.05, 0.396);
  box.add(logo);
  return g;
}

/** A smartphone showing a finished payment. */
function mobile() {
  const g = group();
  const phone = group(g, { at: [0, 1.15, 0], turn: [-0.08, -0.1, 0] });
  add(phone, slab(rounded(1.15, 2.3, 0.22), 0.14, 0.035), metal("#39414c", { roughness: 0.3 }));
  const screen = painted(512, 1040, (draw, w, h) => {
    const glow = draw.createLinearGradient(0, 0, w, h);
    glow.addColorStop(0, "#3d8bf0");
    glow.addColorStop(1, "#6a4ce2");
    draw.fillStyle = glow;
    draw.beginPath();
    draw.roundRect(0, 0, w, h, 70);
    draw.fill();
    draw.fillStyle = "#ffffff";
    draw.beginPath();
    draw.roundRect(56, 200, w - 112, 640, 48);
    draw.fill();
    draw.fillStyle = "#19b153";
    draw.beginPath();
    draw.arc(w / 2, 390, 115, 0, Math.PI * 2);
    draw.fill();
    draw.strokeStyle = "#fff";
    draw.lineWidth = 32;
    draw.lineCap = "round";
    draw.beginPath();
    draw.moveTo(w / 2 - 55, 392);
    draw.lineTo(w / 2 - 14, 432);
    draw.lineTo(w / 2 + 60, 348);
    draw.stroke();
    draw.fillStyle = "#1c241a";
    draw.textAlign = "center";
    draw.font = "900 92px 'Arial Black', Arial";
    draw.fillText("₹ 250", w / 2, 640);
    draw.fillStyle = "#cbd2dc";
    draw.fillRect(130, 710, w - 260, 30);
    draw.fillStyle = "#10151c";
    draw.beginPath();
    draw.roundRect(w / 2 - 100, 32, 200, 54, 27);
    draw.fill();
  });
  const face = add(phone, new THREE.PlaneGeometry(1.03, 2.14), mat("#ffffff", { map: screen, transparent: true, roughness: 0.12, clearcoat: 1, envMapIntensity: 0.4 }), { at: [0, 0, 0.11] });
  face.castShadow = false;
  return g;
}

/** A database: three round drives, one on another. */
function abacus() {
  const g = group();
  for (let i = 0; i < 3; i++) {
    const y = 0.28 + i * 0.6;
    add(g, lathe([[0, -0.23], [0.9, -0.23], [0.97, -0.16], [0.97, 0.16], [0.9, 0.23], [0, 0.23]]), metal("#c9d4e4", { roughness: 0.3 }), { at: [0, y, 0] });
    add(g, torus(0.972, 0.03), gloss(C.blue), { at: [0, y, 0], turn: [HALF, 0, 0] });
    for (const [dx, colour] of [[-0.14, "#35e07a"], [0.14, C.gold]]) add(g, ball(0.062), gloss(colour, { emissive: colour, emissiveIntensity: 0.5 }), { at: [dx, y - 0.1, 0.96] });
  }
  return g;
}

/** A tied cloth bag of money with coins beside it. */
function moneyBag() {
  const g = group();
  const cloth = mat("#ffffff", { map: grainy("#b98a4a", 45, 6), roughness: 0.9, sheen: 0.6, sheenColor: "#ffe2b0" });
  add(g, lathe([[0, 0], [0.55, 0.02], [0.86, 0.26], [0.92, 0.6], [0.76, 1.02], [0.44, 1.32], [0.24, 1.46], [0.23, 1.56], [0.34, 1.7], [0.46, 1.86], [0.38, 1.84], [0.2, 1.7], [0, 1.66]]), cloth);
  add(g, torus(0.26, 0.055), gloss(C.deepLeaf), { at: [0, 1.51, 0], turn: [HALF, 0, 0] });
  const rupee = label("₹", { width: 0.85, height: 0.85, color: "#5a3a12", font: "900 330px 'Arial Black', Arial" });
  rupee.position.set(0, 0.66, 0.945);
  g.add(rupee);
  stack(g, [0.98, 0, 0.52], 3, 0.32);
  stack(g, [-0.98, 0, 0.45], 2, 0.3);
  return g;
}

/** Gold coins one on another. */
function stack(parent, at, count, radius) {
  const gold = metal("#ffd36a", { roughness: 0.34, envMapIntensity: 1.7 });
  for (let i = 0; i < count; i++) {
    const y = at[1] + 0.06 + i * 0.125;
    add(parent, cyl(radius, radius, 0.11), gold, { at: [at[0] + (i % 2) * 0.03, y, at[2]] });
    add(parent, torus(radius * 0.76, 0.018), gold, { at: [at[0] + (i % 2) * 0.03, y + 0.058, at[2]], turn: [HALF, 0, 0] });
  }
}

/** A gold rupee coin standing on two stacks. */
function coin() {
  const g = group();
  const gold = metal("#ffd873", { roughness: 0.34, envMapIntensity: 1.8 });
  const face = group(g, { at: [0, 1.08, -0.1], turn: [0, -0.22, 0] });
  add(face, cyl(0.98, 0.98, 0.2), gold, { turn: [HALF, 0, 0] });
  add(face, torus(0.86, 0.055), gold, { at: [0, 0, 0.11] });
  const rupee = label("₹", { width: 1.3, height: 1.3, color: "#8a5a06", font: "900 340px 'Arial Black', Arial" });
  rupee.position.set(0, 0, 0.104);
  face.add(rupee);
  stack(g, [-0.85, 0, 0.45], 4, 0.4);
  stack(g, [0.9, 0, 0.5], 2, 0.4);
  return g;
}

/** A sealed cardboard carton. */
function packageBox() {
  const g = group();
  const card = mat("#ffffff", { map: grainy(C.kraft, 26, 11), roughness: 0.9 });
  const tape = gloss("#e8cf8f", { roughness: 0.2 });
  add(g, rbox(1.9, 1.35, 1.5, 0.05), card, { at: [0, 0.68, 0] });
  add(g, rbox(0.36, 0.03, 1.52, 0.012), tape, { at: [0, 1.36, 0] });
  add(g, rbox(0.36, 0.45, 0.03, 0.012), tape, { at: [0, 1.14, 0.752] });
  add(g, rbox(0.72, 0.48, 0.02, 0.008), mat(C.white), { at: [-0.45, 0.45, 0.752] });
  const words = label("STOCK\n|||||||", { width: 0.64, height: 0.42, color: "#1c241a" });
  words.position.set(-0.45, 0.45, 0.766);
  g.add(words);
  return g;
}

/** Glossy columns of different heights on a base. */
function bars(parent, heights, colours) {
  add(parent, rbox(2.3, 0.16, 0.85, 0.06), gloss("#e9edf2"), { at: [0, 0.08, 0] });
  heights.forEach((height, i) => add(parent, rbox(0.42, height, 0.46, 0.08), gloss(colours[i]), { at: [-0.75 + i * 0.5, 0.15 + height / 2, 0] }));
}

function barChart() {
  const g = group();
  bars(g, [0.75, 1.45, 1.05, 1.9], [C.blue, C.leaf, C.gold, C.chili]);
  return g;
}

function chartUp() {
  const g = group();
  bars(g, [0.45, 0.8, 1.15, 1.55], ["#8fd8c2", "#55c6a6", "#22b28c", "#099a74"]);
  const gold = metal("#f4b93a", { roughness: 0.3 });
  add(g, tube([[-0.98, 1.0, 0.3], [-0.3, 1.55, 0.3], [0.05, 1.45, 0.3], [0.74, 2.14, 0.3]], 0.085), gold);
  add(g, new THREE.ConeGeometry(0.23, 0.46, 40), gold, { at: [0.88, 2.28, 0.3], turn: [0, 0, -0.78] });
  return g;
}

/** A leather wallet with notes coming out: money spent. */
function moneyWings() {
  const g = group();
  const leather = mat("#ffffff", { map: grainy("#7a4522", 30, 14), roughness: 0.55, clearcoat: 0.35 });
  const note = (colour) =>
    painted(512, 256, (draw, w, h) => {
      draw.fillStyle = colour;
      draw.fillRect(0, 0, w, h);
      draw.strokeStyle = "rgb(255 255 255 / 0.75)";
      draw.lineWidth = 12;
      draw.strokeRect(18, 18, w - 36, h - 36);
      draw.beginPath();
      draw.arc(w / 2, h / 2, 66, 0, Math.PI * 2);
      draw.stroke();
      draw.fillStyle = "#fff";
      draw.font = "900 92px 'Arial Black', Arial";
      draw.textAlign = "center";
      draw.fillText("₹", w / 2, h / 2 + 32);
      draw.font = "900 54px Arial";
      draw.fillText("500", 92, 82);
    });
  [["#3f9d62", 0.12, 1.42], ["#8d6bd1", -0.14, 1.24], ["#4f8fd0", 0.02, 1.08]].forEach(([colour, turn, y], i) => {
    add(g, rbox(1.55, 0.8, 0.03, 0.012), mat("#ffffff", { map: note(colour) }), { at: [-0.05 + i * 0.05, y, -0.2 + i * 0.14], turn: [0, 0, turn] });
  });
  add(g, rbox(2.05, 1.25, 0.2, 0.09), leather, { at: [0, 0.62, -0.34] });
  add(g, rbox(2.05, 1.05, 0.3, 0.12), leather, { at: [0, 0.52, 0.22] });
  add(g, rbox(0.55, 0.36, 0.12, 0.055), leather, { at: [0.86, 0.66, 0.38] });
  add(g, ball(0.085), metal(C.brass), { at: [0.86, 0.66, 0.47] });
  return g;
}

/** A hand megaphone. */
function megaphone() {
  const g = group();
  const horn = group(g, { at: [0, 1.25, 0], turn: [0, -0.35, 0.2] });
  const shell = gloss(C.chili, { side: THREE.DoubleSide });
  add(horn, lathe([[0.24, -0.85], [0.3, -0.4], [0.46, 0.15], [0.86, 0.72], [0.82, 0.74], [0.43, 0.2]]), shell, { turn: [0, 0, HALF] });
  add(horn, torus(0.85, 0.075), gloss(C.white), { at: [-0.73, 0, 0], turn: [0, HALF, 0] });
  add(horn, cyl(0.33, 0.33, 0.5), gloss(C.white), { at: [1.05, 0, 0], turn: [0, 0, HALF] });
  add(horn, ball(0.33), gloss(C.ink), { at: [1.3, 0, 0], size: [0.6, 1, 1] });
  add(horn, rbox(0.28, 0.85, 0.24, 0.11), gloss(C.ink), { at: [0.55, -0.62, 0], turn: [0, 0, 0.18] });
  for (const [r, x] of [[0.42, -1.2], [0.66, -1.45]]) add(horn, torus(r, 0.05, Math.PI * 0.6), gloss(C.gold), { at: [x, 0, 0], turn: [0, 0, Math.PI * 0.7] });
  return g;
}

/** A desk globe on a brass stand. */
function globe() {
  const g = group();
  const map = painted(1024, 512, (draw, w, h) => {
    draw.fillStyle = "#2b83d9";
    draw.fillRect(0, 0, w, h);
    draw.fillStyle = "#5cae47";
    const lands = [
      [[120, 80], [260, 60], [330, 130], [270, 200], [230, 250], [180, 190], [110, 160]],
      [[260, 270], [340, 290], [330, 370], [290, 450], [260, 360]],
      [[500, 90], [600, 70], [640, 130], [560, 150], [510, 140]],
      [[500, 180], [610, 170], [650, 260], [590, 390], [540, 300], [490, 250]],
      [[650, 80], [880, 70], [930, 160], [830, 200], [790, 280], [730, 200], [660, 170]],
      [[850, 330], [940, 320], [950, 390], [870, 400]],
    ];
    for (const land of lands) {
      draw.beginPath();
      land.forEach(([x, y], i) => {
        const next = land[(i + 1) % land.length];
        if (!i) draw.moveTo(x, y);
        draw.quadraticCurveTo(x + 18, y - 14, next[0], next[1]);
      });
      draw.fill();
    }
  });
  add(g, ball(0.88, 72), gloss("#ffffff", { map }), { at: [0, 1.45, 0], turn: [0.1, -1.9, 0] });
  const brass = metal(C.brass);
  add(g, torus(1.02, 0.05, Math.PI * 1.08), brass, { at: [0, 1.45, 0], turn: [0, 0, -Math.PI * 0.62] });
  add(g, cyl(0.08, 0.11, 0.36), brass, { at: [0, 0.3, 0] });
  add(g, cyl(0.58, 0.68, 0.16), brass, { at: [0, 0.08, 0] });
  return g;
}

/** Two meshing steel gears. */
function gear() {
  const g = group();
  const wheel = (teeth, outer, inner, depth) => {
    const points = [];
    for (let i = 0; i < teeth; i++) {
      const turn = (i / teeth) * Math.PI * 2;
      const step = (Math.PI * 2) / teeth;
      for (const [part, r] of [[0, inner], [0.18, outer], [0.48, outer], [0.66, inner]]) points.push([Math.cos(turn + part * step) * r, Math.sin(turn + part * step) * r]);
    }
    const shape = polygon(points);
    shape.holes.push(new THREE.Path().absarc(0, 0, inner * 0.38, 0, Math.PI * 2));
    return slab(shape, depth, 0.05);
  };
  add(g, wheel(10, 1.05, 0.82, 0.34), metal("#aab5c2", { roughness: 0.3 }), { at: [-0.25, 1.05, 0] });
  add(g, torus(0.33, 0.07), metal("#7c8896"), { at: [-0.25, 1.05, 0.2] });
  add(g, wheel(8, 0.62, 0.45, 0.3), metal(C.brass, { roughness: 0.3 }), { at: [0.98, 1.92, -0.05], turn: [0, 0, 0.22] });
  return g;
}

/** A wall clock. */
function clock() {
  const g = group();
  const dial = painted(512, 512, (draw, w) => {
    draw.fillStyle = "#fdfcf7";
    draw.fillRect(0, 0, w, w);
    draw.translate(w / 2, w / 2);
    for (let i = 0; i < 60; i++) {
      draw.save();
      draw.rotate((i / 60) * Math.PI * 2);
      draw.fillStyle = "#283024";
      draw.fillRect(-(i % 5 ? 2 : 7), -238, i % 5 ? 4 : 14, i % 5 ? 16 : 38);
      draw.restore();
    }
    draw.font = "900 58px 'Arial Black', Arial";
    draw.textAlign = "center";
    draw.textBaseline = "middle";
    for (const [n, x, y] of [["12", 0, -150], ["3", 160, 0], ["6", 0, 156], ["9", -160, 0]]) draw.fillText(n, x, y);
  });
  const face = group(g, { at: [0, 1.2, 0] });
  add(face, cyl(1.14, 1.14, 0.3), gloss(C.deepLeaf), { turn: [HALF, 0, 0] });
  add(face, torus(1.08, 0.1), metal(), { at: [0, 0, 0.15] });
  add(face, new THREE.CircleGeometry(1.02, 72), mat("#ffffff", { map: dial, roughness: 0.45 }), { at: [0, 0, 0.16] });
  const hand = (length, width, angle, z, material) => add(face, rbox(width, length, 0.035, 0.015), material, { at: [Math.sin(angle) * length * 0.4, Math.cos(angle) * length * 0.4, z], turn: [0, 0, -angle] });
  hand(0.62, 0.09, -1.05, 0.2, gloss(C.ink));
  hand(0.9, 0.065, 1.05, 0.24, gloss(C.ink));
  hand(0.95, 0.025, 2.9, 0.27, gloss(C.chili));
  add(face, ball(0.08), metal(C.brass), { at: [0, 0, 0.29] });
  return g;
}

/** Three people, as smooth figures. */
function people() {
  const g = group();
  const skin = ["#d99a6c", "#b9774a", "#e9b48a"];
  const person = (x, z, size, shirt, tone, hair) => {
    const p = group(g, { at: [x, 0, z], size });
    add(p, lathe([[0, 0], [0.58, 0], [0.6, 0.4], [0.5, 0.82], [0.3, 1.02], [0, 1.08]]), gloss(shirt, { roughness: 0.45 }), { size: [1, 1, 0.75] });
    add(p, ball(0.4), mat(skin[tone], { roughness: 0.55 }), { at: [0, 1.42, 0] });
    add(p, new THREE.SphereGeometry(0.43, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.46), mat(hair, { roughness: 0.6 }), { at: [0, 1.46, -0.03], turn: [-0.34, 0, 0] });
  };
  person(-0.82, -0.3, 0.86, C.blue, 1, "#1d140d");
  person(0.82, -0.3, 0.86, C.orange, 2, "#4a2a14");
  person(0, 0.25, 1.05, C.leaf, 0, "#24180f");
  return g;
}

/** A round badge with a raised sign. */
function badge(colour, strokes) {
  const g = group();
  add(g, cyl(1.05, 1.05, 0.34), gloss(colour), { at: [0, 1.15, 0], turn: [HALF, 0, 0] });
  add(g, torus(1.0, 0.13), gloss(colour), { at: [0, 1.15, 0.08] });
  for (const points of strokes) {
    add(g, tube(points.map(([x, y]) => [x, y + 1.15, 0.27]), 0.14, 60), gloss(C.white));
    for (const [x, y] of [points[0], points.at(-1)]) add(g, ball(0.14), gloss(C.white), { at: [x, y + 1.15, 0.27] });
  }
  return g;
}

const check = () => badge("#16a548", [[[-0.52, 0.02], [-0.2, -0.32], [-0.14, -0.34], [-0.08, -0.3], [0.52, 0.36]]]);
const cross = () =>
  badge("#d8362c", [
    [[-0.38, 0.38], [0, 0], [0.38, -0.38]],
    [[0.38, 0.38], [0, 0], [-0.38, -0.38]],
  ]);

/** A sand timer. */
function hourglass() {
  const g = group();
  const wood = gloss("#6b3b1c");
  for (const y of [0.09, 2.31]) add(g, cyl(0.86, 0.86, 0.18), wood, { at: [0, y, 0] });
  for (const [x, z] of [[-0.72, 0.2], [0.72, 0.2], [0, -0.74]]) add(g, cyl(0.06, 0.06, 2.1), metal(C.brass), { at: [x, 1.2, z] });
  const bulb = lathe([[0.5, 0.18], [0.62, 0.45], [0.52, 0.8], [0.09, 1.2], [0.52, 1.6], [0.62, 1.95], [0.5, 2.22]]);
  const sand = mat("#f0a81e", { roughness: 0.85 });
  add(g, lathe([[0, 0.19], [0.5, 0.19], [0.56, 0.36], [0.3, 0.52], [0, 0.66]]), sand);
  add(g, lathe([[0, 1.21], [0.08, 1.24], [0.4, 1.52], [0.44, 1.64], [0, 1.6]]), sand);
  add(g, cyl(0.022, 0.022, 0.62), sand, { at: [0, 0.92, 0] });
  add(g, bulb, glass("#cfeaff", 0.3));
  return g;
}

/** A red map pin on a round base. */
function pin() {
  const g = group();
  const head = new THREE.Shape();
  head.moveTo(0, 0);
  head.bezierCurveTo(-0.2, 0.55, -0.86, 0.9, -0.86, 1.58);
  head.absarc(0, 1.58, 0.86, Math.PI, 0, true);
  head.bezierCurveTo(0.86, 0.9, 0.2, 0.55, 0, 0);
  add(g, slab(head, 0.3, 0.14), gloss(C.chili), { at: [0, 0.2, 0] });
  add(g, cyl(0.34, 0.34, 0.62), gloss(C.white), { at: [0, 1.79, 0], turn: [HALF, 0, 0] });
  add(g, cyl(0.62, 0.66, 0.08), mat("#cfd6dd"), { at: [0, 0.04, 0] });
  return g;
}

/** A sealed envelope. */
function mail() {
  const g = group();
  const paper = mat("#ffffff", { map: grainy("#f3efe4", 12, 21), roughness: 0.75 });
  const fold = mat("#ffffff", { map: grainy("#e4dccb", 12, 22), roughness: 0.75 });
  const e = group(g, { at: [0, 0.95, 0], turn: [-0.1, -0.15, 0] });
  add(e, slab(rounded(2.3, 1.55, 0.1), 0.14, 0.03), paper);
  add(e, slab(polygon([[-1.12, 0.74], [1.12, 0.74], [0, -0.08]]), 0.04, 0.012), fold, { at: [0, 0, 0.11] });
  add(e, cyl(0.19, 0.19, 0.08), gloss(C.chili), { at: [0, -0.04, 0.17], turn: [HALF, 0, 0] });
  add(e, torus(0.12, 0.022), gloss("#a81f10"), { at: [0, -0.04, 0.215] });
  return g;
}

export const OFFICE_ICONS = {
  mail,
  scooter, mobile, abacus, moneyBag, coin, packageBox, barChart, chartUp, moneyWings, megaphone, globe, gear, clock, people, check, cross, hourglass, pin,
};
