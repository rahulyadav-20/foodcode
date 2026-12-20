/**
 * Dishes on the plate. A dish is stored as a kind and two colours; the colours
 * also say what goes on it (paneer, egg and so on).
 */
import {
  THREE, add, ball, cyl, dice, glass, gloss, group, lathe, mat, painted, rbox, slab, polygon, torus, tube, woodGrain,
} from "./studio.mjs";

const HALF = Math.PI / 2;
const TAU = Math.PI * 2;
const colour = (value) => new THREE.Color(value);

/* ------------------------------------------------------------- tableware */

export function plate(parent, radius = 1) {
  const g = group(parent, { size: radius });
  const china = gloss("#f7f4ee", { roughness: 0.2 });
  add(g, lathe([[0, 0.05], [0.66, 0.055], [0.74, 0.075], [0.96, 0.17], [1.0, 0.152], [0.95, 0.115], [0.7, 0], [0, 0]]), china);
  add(g, torus(0.885, 0.007), mat("#b88a2e", { metalness: 0.9, roughness: 0.3 }), { at: [0, 0.14, 0], turn: [HALF, 0, 0] });
  return g;
}

function bowl(parent, radius = 1, shade = "#f7f4ee") {
  const g = group(parent, { size: radius });
  const china = gloss(shade, { roughness: 0.2, side: THREE.DoubleSide });
  add(g, lathe([[0, 0.13], [0.45, 0.14], [0.7, 0.24], [0.84, 0.44], [0.9, 0.6], [0.93, 0.645], [0.98, 0.645], [1.0, 0.61], [0.94, 0.4], [0.78, 0.15], [0.56, 0], [0, 0]]), china);
  add(g, torus(0.956, 0.01), mat("#b88a2e", { metalness: 0.9, roughness: 0.3 }), { at: [0, 0.648, 0], turn: [HALF, 0, 0] });
  return g;
}

/* ------------------------------------------------------------ ingredients */

/** Uneven colour over a piece, as food has after the pan. */
function toast(geometry, base, dark, light, seed, amount = 1) {
  const at = geometry.getAttribute("position");
  const roll = dice(seed);
  const [p, q, r] = [roll() * 9, roll() * 9, roll() * 9];
  const colours = [];
  const shade = new THREE.Color();
  const point = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    point.fromBufferAttribute(at, i);
    const wave = Math.sin(point.x * 5.3 + p) * Math.sin(point.y * 6.1 + q) * Math.sin(point.z * 5.7 + r) + 0.5 * Math.sin((point.x + point.z) * 11 + q);
    shade.set(base);
    if (wave > 0.15) shade.lerp(colour(light), Math.min(1, (wave - 0.15) * amount));
    if (wave < -0.1) shade.lerp(colour(dark), Math.min(1, (-wave - 0.1) * 1.6 * amount));
    colours.push(shade.r, shade.g, shade.b);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  return geometry;
}

/** A knobbly fried piece. */
function lump(seed, base, dark, light, rough = 1) {
  const geometry = new THREE.SphereGeometry(1, 40, 28);
  const at = geometry.getAttribute("position");
  const roll = dice(seed);
  const [p, q, r] = [roll() * 9, roll() * 9, roll() * 9];
  const point = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    point.fromBufferAttribute(at, i);
    const bump =
      1 +
      rough * (0.13 * Math.sin(point.x * 3.2 + p) * Math.cos(point.z * 2.8 + q) + 0.08 * Math.sin(point.y * 5.5 + r) + 0.045 * Math.sin(point.x * 11 + q) * Math.sin(point.z * 10 + p) * Math.cos(point.y * 9));
    at.setXYZ(i, point.x * bump, point.y * bump, point.z * bump);
  }
  geometry.computeVertexNormals();
  return toast(geometry, base, dark, light, seed + 3);
}

const sauced = (roughness = 0.3) => gloss("#ffffff", { vertexColors: true, roughness, clearcoatRoughness: 0.2, envMapIntensity: 0.9 });

/** Cut spring onion, and other small rings. */
function rings(parent, count, radius, height, shade, seed, size = 0.045) {
  const roll = dice(seed);
  const material = gloss(shade, { roughness: 0.45 });
  const shape = torus(1, 0.38);
  for (let i = 0; i < count; i++) {
    const out = Math.sqrt(roll()) * radius;
    const angle = roll() * TAU;
    add(parent, shape, material, {
      at: [Math.cos(angle) * out, height(out) + 0.01, Math.sin(angle) * out],
      turn: [HALF + (roll() - 0.5) * 0.9, (roll() - 0.5) * 0.9, 0],
      size: size * (0.75 + roll() * 0.55),
    });
  }
}

/** Small cubes or balls of vegetables scattered over a dish. */
function scatter(parent, count, radius, height, shape, material, seed, size = 1) {
  const roll = dice(seed);
  for (let i = 0; i < count; i++) {
    const out = Math.sqrt((i + 0.5) / count) * radius;
    const angle = i * 2.4 + roll() * 0.7;
    add(parent, shape, material, {
      at: [Math.cos(angle) * out, height(out) + 0.015, Math.sin(angle) * out],
      turn: [(roll() - 0.5) * 1.4, roll() * TAU, (roll() - 0.5) * 1.4],
      size: size * (0.8 + roll() * 0.4),
    });
  }
}

/** A curved square of capsicum, or a petal of onion. */
function petals(parent, count, radius, height, shade, seed, size = 0.17) {
  const roll = dice(seed);
  const shape = new THREE.SphereGeometry(1, 16, 12, 0, 1.15, 1.05, 0.95);
  shape.center();
  const material = gloss(shade, { side: THREE.DoubleSide, roughness: 0.32 });
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4 + roll() * 1.2;
    const out = Math.sqrt((i + 0.5) / count) * radius;
    add(parent, shape, material, {
      at: [Math.cos(angle) * out, height(out) + 0.02, Math.sin(angle) * out],
      turn: [-HALF + (roll() - 0.5) * 1.3, roll() * TAU, roll() * TAU],
      size: size * (0.8 + roll() * 0.4),
    });
  }
}

function leaves(parent, count, radius, height, seed, size = 0.09) {
  const roll = dice(seed);
  const leaf = new THREE.Shape();
  leaf.moveTo(0, -1);
  leaf.bezierCurveTo(0.9, -0.6, 0.7, 0.5, 0, 1);
  leaf.bezierCurveTo(-0.7, 0.5, -0.9, -0.6, 0, -1);
  const shape = new THREE.ShapeGeometry(leaf, 14);
  const material = gloss("#3f8f22", { side: THREE.DoubleSide, roughness: 0.45 });
  for (let i = 0; i < count; i++) {
    const angle = roll() * TAU;
    const out = Math.sqrt(roll()) * radius;
    add(parent, shape, material, {
      at: [Math.cos(angle) * out, height(out) + 0.03 + roll() * 0.02, Math.sin(angle) * out],
      turn: [-HALF + (roll() - 0.5) * 0.7, (roll() - 0.5) * 0.7, roll() * TAU],
      size: size * (0.7 + roll() * 0.6),
    });
  }
}

function lemon(parent, at, turn = 0) {
  const g = group(parent, { at, turn: [0, turn, 0] });
  const half = (r, depth) => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, r, 0, Math.PI);
    shape.closePath();
    return slab(shape, depth, 0.012);
  };
  add(g, half(0.24, 0.09), gloss("#f4cf1c"), { turn: [-0.5, 0, 0] });
  add(g, half(0.2, 0.11), gloss("#fdec7a"), { turn: [-0.5, 0, 0], at: [0, 0.008, 0.008] });
  for (let i = 1; i < 5; i++) add(g, rbox(0.012, 0.17, 0.125, 0.005), mat("#fffbe0"), { at: [Math.cos((i * Math.PI) / 5) * 0.09, Math.sin((i * Math.PI) / 5) * 0.085, 0.012], turn: [-0.5, 0, (i * Math.PI) / 5 - HALF] });
}

function boiledEgg(parent, at, turn = 0, size = 0.2) {
  const g = group(parent, { at, turn: [0, turn, 0] });
  const half = new THREE.SphereGeometry(1, 40, 20, 0, TAU, HALF, HALF);
  add(g, half, gloss("#fbf8ee", { roughness: 0.25 }), { size: [size, size * 0.7, size * 1.3] });
  add(g, new THREE.CircleGeometry(1, 40), gloss("#fbf8ee"), { turn: [-HALF, 0, 0], size: [size, size * 1.3, 1] });
  add(g, ball(1), gloss("#ffb414", { roughness: 0.55 }), { at: [0, 0.005, size * 0.08], size: [size * 0.55, size * 0.2, size * 0.58] });
}

function paneer(parent, count, radius, height, seed, size = 0.2) {
  const block = toast(rbox(1, 0.78, 1, 0.14), "#f7e4b4", "#b0621f", "#fdf3d8", seed, 1.1);
  scatter(parent, count, radius, height, block, gloss("#ffffff", { vertexColors: true, roughness: 0.42, clearcoat: 0.5 }), seed + 1, size);
}

/* ------------------------------------------------------------------ dishes */

function soup(parent, a) {
  parent = group(parent, { size: 0.93 });
  bowl(parent);
  const broth = painted(512, 512, (draw, w) => {
    const roll = dice(a.charCodeAt(1) * 31 + a.charCodeAt(3));
    draw.fillStyle = a;
    draw.fillRect(0, 0, w, w);
    const light = draw.createRadialGradient(w * 0.42, w * 0.4, 10, w / 2, w / 2, w / 2);
    light.addColorStop(0, "rgb(255 220 150 / 0.4)");
    light.addColorStop(0.65, "rgb(255 220 150 / 0.05)");
    light.addColorStop(1, "rgb(40 10 0 / 0.4)");
    draw.fillStyle = light;
    draw.fillRect(0, 0, w, w);
    for (let i = 0; i < 240; i++) {
      draw.fillStyle = `rgb(${roll() > 0.5 ? "255 214 110" : "90 40 10"} / ${0.12 + roll() * 0.3})`;
      draw.beginPath();
      draw.arc(roll() * w, roll() * w, 1.5 + roll() ** 3 * 13, 0, TAU);
      draw.fill();
    }
  });
  const y = 0.5;
  add(parent, new THREE.CircleGeometry(0.868, 72), gloss("#ffffff", { map: broth, roughness: 0.1, envMapIntensity: 0.55 }), { at: [0, y, 0], turn: [-HALF, 0, 0] });
  const flat = () => y;
  const roll = dice(41);
  const strands = (count, reach, lift, material, thick, length) => {
    for (let i = 0; i < count; i++) {
      const angle = roll() * TAU;
      const out = Math.sqrt(roll()) * reach;
      const x = Math.cos(angle) * out;
      const z = Math.sin(angle) * out;
      const turn = roll() * TAU;
      const points = [-1, -0.3, 0.3, 1].map((t) => [x + Math.cos(turn) * t * length + (roll() - 0.5) * 0.1, y + lift * (1 - out / reach) * roll(), z + Math.sin(turn) * t * length + (roll() - 0.5) * 0.1]);
      add(parent, tube(points, thick, 30), material);
    }
  };
  const carrot = gloss("#f4791f");
  const bean = gloss("#4f9a2c");
  if (a === "#8a5524") {
    // Manchow: fried noodles heaped in the middle.
    strands(48, 0.4, 0.24, gloss("#e9ac3e", { roughness: 0.4 }), 0.018, 0.19);
    scatter(parent, 12, 0.76, flat, rbox(0.075, 0.06, 0.075, 0.02), carrot, 5);
  } else if (a === "#b84a1c") {
    strands(16, 0.62, 0.05, gloss("#f3d9a6"), 0.014, 0.14);
    rings(parent, 9, 0.66, flat, "#d61f12", 8, 0.07);
    scatter(parent, 14, 0.72, flat, rbox(0.11, 0.035, 0.06, 0.012), gloss("#6b4326"), 12);
  } else if (a === "#d9a84a") {
    strands(30, 0.68, 0.06, gloss("#fadf8e"), 0.022, 0.24);
    scatter(parent, 16, 0.7, flat, ball(0.042, 20), gloss("#ffcb22"), 15);
  } else {
    add(parent, torus(0.3, 0.025, Math.PI * 1.5), gloss("#fff3dc"), { at: [0.04, y, -0.02], turn: [HALF, 0, 0.6] });
    scatter(parent, 8, 0.65, flat, rbox(0.11, 0.07, 0.11, 0.025), gloss("#d79a45", { roughness: 0.6 }), 19);
  }
  rings(parent, 16, 0.7, flat, "#6fbb2c", 21);
  scatter(parent, 9, 0.6, flat, rbox(0.06, 0.04, 0.06, 0.015), bean, 27);
  leaves(parent, 7, 0.3, () => y + 0.1, 33);
}

/** How high a heap stands at a distance from its middle. */
const mound = (reach, tall, floor = 0.06) => (out) => floor + tall * Math.sqrt(Math.max(0, 1 - (out / reach) ** 2));

function heap(parent, seed, { count, size, stretch = [1, 0.78, 1], base, dark, light, rough = 1, roughness }) {
  const roll = dice(seed);
  const material = sauced(roughness);
  const shapes = [0, 1, 2, 3, 4].map((i) => lump(seed + i * 7, base, dark, light, rough));
  const layers = [
    [Math.round(count * 0.56), 0.56, 0.17],
    [Math.round(count * 0.31), 0.34, 0.35],
    [Math.round(count * 0.13), 0.14, 0.5],
  ];
  layers.forEach(([pieces, reach, y], layer) => {
    for (let i = 0; i < pieces; i++) {
      const angle = (i / pieces) * TAU + roll() * 0.6 + layer;
      const out = i % 4 === 3 ? reach * 0.45 : reach * (0.78 + roll() * 0.28);
      const s = size * (0.84 + roll() * 0.32);
      add(parent, shapes[(i + layer) % 5], material, {
        at: [Math.cos(angle) * out, y, Math.sin(angle) * out],
        turn: [(roll() - 0.5) * 1.6, roll() * TAU, (roll() - 0.5) * 1.6],
        size: [s * stretch[0], s * stretch[1], s * stretch[2]],
      });
    }
  });
}

function dry(parent, a) {
  plate(parent);
  const top = mound(0.74, 0.5);
  // A pool of sauce with an uneven edge.
  const sauce = (shade) => {
    const edge = Array.from({ length: 36 }, (_, i) => {
      const angle = (i / 36) * TAU;
      const reach = 0.62 + 0.07 * Math.sin(angle * 5 + 1) + 0.04 * Math.sin(angle * 9);
      return [Math.cos(angle) * reach, Math.sin(angle) * reach];
    });
    add(parent, slab(polygon(edge), 0.008, 0.012), gloss(shade, { roughness: 0.1, envMapIntensity: 0.5 }), { at: [0, 0.062, 0], turn: [-HALF, 0, 0] });
  };
  if (a === "#efc98a") {
    sauce("#8e1c08");
    paneer(parent, 11, 0.5, () => 0.14, 3, 0.25);
    paneer(parent, 5, 0.22, () => 0.33, 13, 0.24);
    petals(parent, 11, 0.62, top, "#3f9a2a", 4);
    petals(parent, 7, 0.55, top, "#d42a17", 9);
    petals(parent, 7, 0.6, top, "#f0d9e4", 14);
    rings(parent, 18, 0.6, top, "#6fbb2c", 6);
    return;
  }
  if (a === "#d9912b") {
    heap(parent, 17, { count: 46, size: 0.1, stretch: [1.95, 0.62, 0.72], base: "#e59a26", dark: "#9a4a0c", light: "#ffd362", rough: 1.7, roughness: 0.42 });
    petals(parent, 6, 0.55, top, "#3f9a2a", 4, 0.15);
    rings(parent, 26, 0.56, top, "#6fbb2c", 6);
    scatter(parent, 60, 0.6, top, ball(0.014, 8), mat("#fbeed0"), 8);
    lemon(parent, [0.68, 0.2, 0.42], -0.7);
    return;
  }
  const red = a !== "#8a3f1b";
  sauce(red ? "#a81f0a" : "#5c2108");
  heap(parent, red ? 29 : 37, {
    count: red ? 24 : 26,
    size: 0.19,
    base: red ? "#c13a14" : "#8d3f14",
    dark: red ? "#5c1002" : "#3d1603",
    light: red ? "#f5812a" : "#c9741f",
    rough: red ? 1.15 : 0.8,
    roughness: 0.24,
  });
  if (red) {
    petals(parent, 8, 0.66, top, "#3f9a2a", 4);
    petals(parent, 6, 0.6, top, "#f0d3e2", 14);
    scatter(parent, 5, 0.55, top, tube([[-0.14, 0, 0], [0, 0.04, 0.03], [0.15, 0.01, 0]], 0.028, 20), gloss("#4f9a2c"), 22);
  } else {
    petals(parent, 5, 0.66, top, "#3f9a2a", 4, 0.14);
    scatter(parent, 16, 0.62, top, rbox(0.075, 0.05, 0.075, 0.02), gloss("#f4ead2"), 24);
  }
  rings(parent, 30, 0.56, top, "#76c430", 6);
  scatter(parent, 55, 0.55, top, ball(0.013, 8), mat("#fbeed0"), 8);
}

const RICE = {
  "#5e9e3c": { grain: ["#f7e3a0", "#e9c96c", "#fdf0c4"], with: "veg" },
  "#c0391b": { grain: ["#ef8a34", "#d9601f", "#f8b455"], with: "hot" },
  "#f6e3bd": { grain: ["#f8e6ac", "#ecd07c", "#fdf3cf"], with: "paneer" },
  "#a8561f": { grain: ["#e8ae52", "#c9842f", "#f6cf7e"], with: "chicken" },
  "#ffd03b": { grain: ["#fbe083", "#efc245", "#fff0b8"], with: "egg" },
  "#e08a2a": { grain: ["#f2a93a", "#e27a1e", "#ffe6a4"], with: "chicken" },
};

function rice(parent, a) {
  plate(parent);
  const { grain, with: extra } = RICE[a] ?? RICE["#e08a2a"];
  const reach = 0.72;
  const top = mound(reach, 0.4);
  add(parent, new THREE.SphereGeometry(1, 48, 16, 0, TAU, 0, HALF), mat(grain[1], { roughness: 0.8 }), { at: [0, 0.05, 0], size: [reach * 0.93, 0.34, reach * 0.93] });
  const roll = dice(71);
  const count = 3400;
  const grains = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.3, 1.25, 3, 8), mat("#ffffff", { roughness: 0.42, clearcoat: 0.3 }), count);
  const spot = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const out = Math.sqrt(roll()) * (i % 40 === 0 ? reach * 1.16 : reach);
    const angle = roll() * TAU;
    const loose = out > reach;
    spot.position.set(Math.cos(angle) * out, loose ? 0.075 : top(out) - roll() * 0.05 + 0.005, Math.sin(angle) * out);
    spot.rotation.set(HALF + (roll() - 0.5) * 0.8, 0, roll() * TAU);
    spot.scale.setScalar(0.03 + roll() * 0.007);
    spot.updateMatrix();
    grains.setMatrixAt(i, spot.matrix);
    grains.setColorAt(i, colour(grain[Math.floor(roll() * grain.length)]));
  }
  grains.castShadow = grains.receiveShadow = true;
  parent.add(grains);

  const carrot = gloss("#f4761c");
  const pea = gloss("#5caf2a");
  const cube = rbox(0.078, 0.062, 0.078, 0.018);
  const bean = rbox(0.13, 0.042, 0.048, 0.02);
  scatter(parent, 20, 0.64, top, cube, carrot, 3);
  scatter(parent, 16, 0.64, top, bean, gloss("#3f8a26"), 7);
  if (extra === "veg" || extra === "paneer" || extra === "egg") scatter(parent, 20, 0.62, top, ball(0.042, 20), pea, 11);
  if (extra === "veg") petals(parent, 6, 0.55, top, "#d42a17", 13, 0.12);
  if (extra === "paneer") paneer(parent, 9, 0.55, top, 5, 0.15);
  if (extra === "hot") {
    rings(parent, 9, 0.55, top, "#c81608", 15, 0.075);
    petals(parent, 7, 0.55, top, "#3f9a2a", 17, 0.12);
  }
  if (extra === "chicken") scatter(parent, 11, 0.54, top, lump(9, "#c8721f", "#6d2c06", "#efb050"), sauced(0.32), 19, 0.1);
  if (extra === "egg") {
    scatter(parent, 14, 0.58, top, lump(12, "#ffd12e", "#e59a0c", "#fff0a0", 1.8), sauced(0.45), 23, 0.085);
    boiledEgg(parent, [0.2, 0.5, 0.06], 0.6);
  }
  rings(parent, 26, 0.6, top, "#6fbb2c", 29, 0.038);
  leaves(parent, 3, 0.16, () => (extra === "egg" ? 0.52 : 0.47), 31);
}

function noodles(parent, a, b) {
  plate(parent);
  const roll = dice(101);
  const shades = [a, `#${colour(a).offsetHSL(0.012, 0, 0.1).getHexString()}`, `#${colour(a).offsetHSL(-0.012, 0.03, -0.05).getHexString()}`];
  const materials = shades.map((shade) => gloss(shade, { roughness: 0.34, clearcoatRoughness: 0.25 }));
  for (let strand = 0; strand < 150; strand++) {
    const layer = strand / 150;
    const reach = 0.73 - layer * 0.3;
    const start = roll() * TAU;
    const radius = reach * (0.2 + roll() * 0.8);
    const turn = (roll() > 0.5 ? 1 : -1) * (0.3 + roll() * 0.3);
    const drift = (roll() - 0.5) * 0.3;
    const points = Array.from({ length: 6 }, (_, i) => {
      const angle = start + i * turn;
      const out = Math.min(reach, radius + Math.sin(i * 1.7 + strand) * 0.1 + (drift * i) / 5);
      return [Math.cos(angle) * out, 0.085 + layer * 0.3 * Math.sqrt(Math.max(0, 1 - (out / 0.8) ** 2)) + Math.sin(i * 2.3 + strand) * 0.025, Math.sin(angle) * out];
    });
    add(parent, tube(points, 0.019, 40), materials[strand % 3]);
  }
  const top = mound(0.78, 0.33, 0.1);
  const strip = rbox(0.23, 0.032, 0.04, 0.014);
  scatter(parent, 17, 0.6, top, strip, gloss("#f4761c"), 3);
  scatter(parent, 17, 0.6, top, strip, gloss("#3f9a2a"), 7);
  scatter(parent, 9, 0.55, top, strip, gloss("#dfeeb4"), 9);
  if (b === "#c0391b") rings(parent, 12, 0.52, top, "#c81608", 11, 0.07);
  if (b === "#8a3f1b") scatter(parent, 10, 0.5, top, lump(9, "#b85a18", "#5b2004", "#e79a40"), sauced(0.28), 13, 0.105);
  if (b === "#f6e3bd") paneer(parent, 9, 0.5, top, 5, 0.17);
  if (b === "#ffd03b") {
    scatter(parent, 10, 0.55, top, lump(12, "#ffd12e", "#e59a0c", "#fff0a0", 1.8), sauced(0.45), 15, 0.085);
    boiledEgg(parent, [0.22, 0.47, 0.08], 0.7);
  }
  rings(parent, 24, 0.55, top, "#6fbb2c", 17, 0.04);
}

function bread(parent) {
  plate(parent);
  const naan = (at, turn, seed) => {
    const shape = new THREE.SphereGeometry(1, 72, 40);
    const p = shape.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      p.setY(i, p.getY(i) * (1 + 0.5 * Math.sin(x * 7 + seed) * Math.sin(z * 8)));
      p.setX(i, x * (1 + 0.14 * z));
    }
    shape.computeVertexNormals();
    add(parent, toast(shape, "#eab866", "#8d4a12", "#f9dfa6", seed, 1.3), gloss("#ffffff", { vertexColors: true, roughness: 0.55, clearcoat: 0.3 }), {
      at,
      turn: [0, turn, 0],
      size: [0.66, 0.06, 0.44],
    });
  };
  naan([-0.08, 0.11, -0.2], 0.5, 3);
  naan([0.06, 0.2, 0.18], -0.35, 8);
  add(parent, rbox(0.2, 0.06, 0.15, 0.03), gloss("#ffe27a"), { at: [0.1, 0.29, 0.16], turn: [0, 0.4, 0] });
  leaves(parent, 9, 0.35, () => 0.26, 9, 0.06);
}

function cup(parent, at, fill) {
  const g = group(parent, { at });
  bowl(g, 0.24, "#2b302a");
  add(g, new THREE.CircleGeometry(0.21, 40), gloss(fill, { roughness: 0.2 }), { at: [0, 0.13, 0], turn: [-HALF, 0, 0] });
}

function skewer(parent, a, b) {
  plate(parent);
  const shapes = [lump(5, a, "#5c1a02", "#f08a34", 0.8), lump(11, b, "#4a1202", "#e0651f", 0.8)];
  const stick = mat("#d9a760", { roughness: 0.7 });
  [-0.34, 0, 0.34].forEach((z, row) => {
    const g = group(parent, { at: [0, 0.2, z], turn: [0, 0.22, 0] });
    add(g, cyl(0.018, 0.018, 1.6, 12), stick, { turn: [0, 0, HALF] });
    for (let i = 0; i < 5; i++) {
      add(g, shapes[(i + row) % 2], sauced(0.3), { at: [-0.44 + i * 0.22, 0, 0], turn: [i, row + i, i * 2], size: [0.11, 0.115, 0.125] });
    }
  });
  petals(parent, 6, 0.7, () => 0.09, "#f0d3e2", 4, 0.14);
  lemon(parent, [-0.55, 0.14, 0.52], 0.5);
  cup(parent, [0.56, 0.07, -0.52], "#5f9a1f");
  leaves(parent, 6, 0.3, () => 0.33, 17, 0.06);
}

function roll(parent, a, b) {
  plate(parent);
  const skin = toast(new THREE.CylinderGeometry(0.19, 0.19, 0.92, 48, 24, true), "#e7aa46", "#97480c", "#fad783", 6, 1.2);
  [[-0.2, -0.34, 0.3], [0.04, 0.04, 0.3], [0.28, 0.42, 0.3]].forEach(([x, z, turn], i) => {
    const g = group(parent, { at: [x - 0.04, 0.26, z - 0.02], turn: [0, turn, 0] });
    add(g, skin, gloss("#ffffff", { vertexColors: true, roughness: 0.42, clearcoat: 0.5 }), { turn: [0, 0, HALF] });
    for (const end of [-0.46, 0.46]) {
      add(g, new THREE.CircleGeometry(0.19, 40), mat("#f3cf8a"), { at: [end, 0, 0], turn: [0, Math.sign(end) * HALF, 0] });
      const roll = dice(i * 9 + Math.round(end * 10) + 30);
      for (let bit = 0; bit < 12; bit++) add(g, rbox(0.05, 0.055, 0.055, 0.015), gloss([a, b, "#f4761c"][bit % 3]), { at: [end * 1.02, (roll() - 0.5) * 0.24, (roll() - 0.5) * 0.24], turn: [roll() * 3, 0, 0] });
    }
  });
  cup(parent, [0.58, 0.07, -0.48], "#b7260d");
  leaves(parent, 6, 0.6, () => 0.09, 19, 0.07);
}

function sweet(dishGroup, a, b) {
  const parent = group(dishGroup, { size: 0.93 });
  bowl(parent);
  add(parent, new THREE.CircleGeometry(0.85, 72), gloss(b, { roughness: 0.08, envMapIntensity: 0.6 }), { at: [0, 0.46, 0], turn: [-HALF, 0, 0] });
  const jamun = sauced(0.22);
  [[-0.33, -0.2], [0.3, -0.28], [-0.12, 0.3], [0.4, 0.22]].forEach(([x, z], i) => {
    add(parent, lump(i * 5 + 2, a, "#3a0f02", "#a4481a", 0.18), jamun, { at: [x, 0.55, z], size: 0.29 });
    scatter(group(parent, { at: [x, 0, z] }), 6, 0.14, () => 0.83, rbox(0.04, 0.02, 0.03, 0.008), mat("#8cc63f"), i + 3);
  });
}

function drink(parent, a, b) {
  const juice = gloss(a, { roughness: 0.15, emissive: a, emissiveIntensity: 0.16 });
  add(parent, cyl(0.6, 0.5, 1.3), juice, { at: [0, 0.74, 0] });
  add(parent, cyl(0.62, 0.62, 0.02), gloss(b, { roughness: 0.2 }), { at: [0, 1.39, 0] });
  add(parent, lathe([[0, 0.03], [0.5, 0.04], [0.54, 0.1], [0.67, 1.7], [0.7, 1.7], [0.57, 0.04], [0.5, 0], [0, 0]]), glass("#e8f7ff", 0.24));
  add(parent, torus(0.685, 0.016), gloss("#ffffff", { transparent: true, opacity: 0.8 }), { at: [0, 1.7, 0], turn: [HALF, 0, 0] });
  const ice = gloss("#ffffff", { transparent: true, opacity: 0.55, roughness: 0.05 });
  for (const [x, z, turn] of [[-0.2, -0.12, 0.4], [0.22, 0.14, 1.1], [-0.08, 0.3, 2]]) add(parent, rbox(0.3, 0.26, 0.3, 0.07), ice, { at: [x, 1.44, z], turn: [0.2, turn, 0.15] });
  add(parent, cyl(0.045, 0.045, 1.7, 20), gloss("#e5432f"), { at: [0.3, 1.62, -0.2], turn: [-0.2, 0, -0.34] });
  const wheel = group(parent, { at: [-0.66, 1.72, 0.1], turn: [HALF, 0, 0.5] });
  add(wheel, cyl(0.3, 0.3, 0.07), gloss("#8cc63f"));
  add(wheel, cyl(0.25, 0.25, 0.08), gloss("#e8f59a"));
  for (let i = 0; i < 4; i++) add(wheel, rbox(0.5, 0.085, 0.018, 0.006), mat("#fbffe6"), { turn: [0, (i * Math.PI) / 4, 0] });
  leaves(parent, 7, 0.22, () => 1.46, 41, 0.16);
}

const KINDS = { bowl: soup, dry, rice, noodles, bread, skewer, roll, sweet, glass: drink };

export function dish(kind, a, b) {
  const g = new THREE.Group();
  KINDS[kind](g, a, b);
  return g;
}

/** Every drawing the menu can ask for: the printed menu's, and each kind's first colours. */
export const DISHES = [
  ["bowl", "#8a5524", "#3f8f3a"], ["bowl", "#b84a1c", "#3f8f3a"], ["bowl", "#d9a84a", "#3f8f3a"], ["bowl", "#e0772b", "#3f8f3a"],
  ["dry", "#8a3f1b", "#3f8f3a"], ["dry", "#b53a1e", "#3f8f3a"], ["dry", "#d9912b", "#3f8f3a"], ["dry", "#efc98a", "#c0391b"],
  ["rice", "#5e9e3c", "#c8471f"], ["rice", "#c0391b", "#3f8f3a"], ["rice", "#f6e3bd", "#c8471f"], ["rice", "#a8561f", "#8a3f1b"], ["rice", "#ffd03b", "#fff3d0"], ["rice", "#e08a2a", "#b5451b"],
  ["noodles", "#e8b54a", "#5e9e3c"], ["noodles", "#d9702b", "#c0391b"], ["noodles", "#d99a3b", "#8a3f1b"], ["noodles", "#e8b54a", "#f6e3bd"], ["noodles", "#eab044", "#ffd03b"],
  ["bread", "#f5d496", "#c2410c"], ["skewer", "#c8471f", "#a8361a"], ["roll", "#c8471f", "#5e9e3c"], ["sweet", "#7a2e12", "#e2a24f"], ["glass", "#ffb52e", "#f08c00"],
];

export const dishName = (kind, a, b) => `${kind}-${a.slice(1)}-${b.slice(1)}`;

/** A wooden surface for the table scene. */
export const tableTop = () => mat("#ffffff", { map: woodGrain(24, 38, 17, 6), roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.3 });
