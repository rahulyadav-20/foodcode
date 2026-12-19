/**
 * Shapes and surfaces for the 3D table. All are made here by code, so there are
 * no model or picture files to download. Each is built once, when first needed.
 */
import {
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CapsuleGeometry,
  Euler,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

function once<T>(make: () => T): () => T {
  let made: T | undefined;
  return () => (made ??= make());
}

/** Random-looking numbers that are the same every time. */
function dice(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

const lathe = (points: [number, number][], around = 56) =>
  new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), around);

/* ------------------------------------------------------------- tableware */

/** Radius 0.52: a raised rim round a shallow well. */
export const plateShape = once(() =>
  lathe([[0, 0.02], [0.3, 0.02], [0.33, 0.026], [0.37, 0.05], [0.44, 0.066], [0.51, 0.078], [0.52, 0.07], [0.5, 0.056], [0.4, 0.02], [0.32, 0], [0, 0]]),
);
export const bowlShape = once(() =>
  lathe([[0, 0.05], [0.16, 0.05], [0.27, 0.1], [0.34, 0.2], [0.37, 0.3], [0.395, 0.3], [0.385, 0.28], [0.36, 0.18], [0.29, 0.07], [0.18, 0.02], [0, 0.02]]),
);
export const tumblerShape = once(() =>
  lathe([[0, 0.03], [0.1, 0.03], [0.135, 0.4], [0.15, 0.4], [0.118, 0], [0, 0]], 32),
);
export const candleJarShape = once(() =>
  lathe([[0, 0.02], [0.13, 0.02], [0.17, 0.09], [0.16, 0.24], [0.175, 0.24], [0.188, 0.09], [0.145, 0], [0, 0]], 36),
);
export const flameShape = once(() => lathe([[0, 0], [0.022, 0.02], [0.03, 0.05], [0.018, 0.1], [0, 0.15]], 16));

export const roundedBox = (width: number, height: number, depth: number, radius: number) =>
  new RoundedBoxGeometry(width, height, depth, 4, radius);

/** Lying flat, with the handle towards the guest. */
export const forkShape = once(() =>
  mergeGeometries([
    roundedBox(0.035, 0.014, 0.5, 0.007).translate(0, 0, 0.16),
    roundedBox(0.1, 0.014, 0.1, 0.007).translate(0, 0, -0.13),
    ...[-0.038, 0, 0.038].map((x) => roundedBox(0.016, 0.012, 0.18, 0.005).translate(x, 0, -0.24)),
  ])!,
);
export const spoonShape = once(() =>
  mergeGeometries([
    roundedBox(0.035, 0.014, 0.5, 0.007).translate(0, 0, 0.16),
    new SphereGeometry(0.1, 20, 12).scale(0.62, 0.13, 1).translate(0, 0, -0.2).toNonIndexed(),
  ])!,
);

/* ------------------------------------------------------------------ food */

type Spot = { at: [number, number, number]; turn: [number, number, number]; size: number };

/** A heap: wide at the bottom, with the last pieces on top. */
function heap(count: number, radius: number, height: number, size: number, seed: number): Spot[] {
  const roll = dice(seed);
  return Array.from({ length: count }, (_, i) => {
    const up = i / count;
    const out = radius * Math.sqrt(1 - up) * (0.35 + 0.65 * Math.sqrt(roll()));
    const angle = i * 2.4 + roll();
    return {
      at: [Math.cos(angle) * out, up * height, Math.sin(angle) * out],
      turn: [roll() * 6, roll() * 6, roll() * 6],
      size: size * (0.78 + roll() * 0.44),
    };
  });
}

const scattered = (shape: BufferGeometry, spots: Spot[]) =>
  mergeGeometries(
    spots.map(({ at, turn, size }) =>
      shape
        .clone()
        .applyMatrix4(
          new Matrix4().compose(
            new Vector3(...at),
            new Quaternion().setFromEuler(new Euler(...turn)),
            new Vector3(size, size, size),
          ),
        ),
    ),
  )!;

/** A fried piece: a ball pushed out of shape. */
const lump = once(() => {
  const ball = new IcosahedronGeometry(1, 3);
  ball.deleteAttribute("uv");
  ball.deleteAttribute("normal");
  const shape = mergeVertices(ball);
  const at = shape.getAttribute("position");
  const point = new Vector3();
  for (let i = 0; i < at.count; i++) {
    point.fromBufferAttribute(at, i);
    const bump = 1 + 0.13 * Math.sin(point.x * 3.1 + 1) * Math.cos(point.z * 2.7) + 0.07 * Math.sin(point.y * 6 + point.x * 5);
    at.setXYZ(i, point.x * bump * 1.12, point.y * bump * 0.82, point.z * bump);
  }
  shape.computeVertexNormals();
  return shape;
});

export const friedHeap = once(() => scattered(lump(), heap(17, 0.27, 0.17, 0.095, 7)));
export const sweetHeap = once(() => scattered(new SphereGeometry(1, 24, 16), heap(5, 0.2, 0.1, 0.12, 3)));

/** Long grains lying on a mound, and the mound under them. */
export const riceMound = once(() => new SphereGeometry(0.33, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.52, 1));
export const riceGrains = once(() => {
  const roll = dice(11);
  return scattered(
    new CapsuleGeometry(0.2, 1.1, 2, 5),
    Array.from({ length: 420 }, () => {
      const angle = roll() * Math.PI * 2;
      const out = Math.sqrt(roll()) * 0.335;
      return {
        at: [Math.cos(angle) * out, Math.sqrt(Math.max(0, 1 - (out / 0.34) ** 2)) * 0.172, Math.sin(angle) * out],
        turn: [Math.PI / 2 + (roll() - 0.5) * 0.9, 0, roll() * 6],
        size: 0.034,
      } satisfies Spot;
    }),
  );
});

/** Strands that loop over and under one another. */
export const noodleNest = once(() => {
  const roll = dice(23);
  return mergeGeometries(
    Array.from({ length: 22 }, (_, strand) => {
      const layer = strand / 22;
      const reach = 0.33 - layer * 0.12;
      const points = Array.from({ length: 11 }, (_, i) => {
        const angle = strand * 1.7 + i * (0.75 + roll() * 0.5);
        const out = reach * (0.3 + roll() * 0.7);
        return new Vector3(Math.cos(angle) * out, 0.02 + layer * 0.16 + roll() * 0.05, Math.sin(angle) * out);
      });
      return new TubeGeometry(new CatmullRomCurve3(points), 70, 0.0135, 6);
    }),
  )!;
});

/** Cut spring onion, dropped on top of a round heap or flat on a soup. */
const ring = once(() => new TorusGeometry(0.7, 0.3, 6, 12));
function garnish(flat: boolean, seed: number) {
  const roll = dice(seed);
  return scattered(
    ring(),
    Array.from({ length: 16 }, (_, i) => {
      const out = Math.sqrt((i + 0.5) / 16) * 0.27;
      const angle = i * 2.4;
      return {
        at: [Math.cos(angle) * out, flat ? 0 : Math.sqrt(Math.max(0, 1 - (out / 0.34) ** 2)) * 0.06, Math.sin(angle) * out],
        turn: [Math.PI / 2 + (flat ? 0 : (roll() - 0.5) * 1.2), 0, 0],
        size: 0.02 + roll() * 0.008,
      } satisfies Spot;
    }),
  );
}
export const garnishOnHeap = once(() => garnish(false, 5));
export const garnishOnSoup = once(() => garnish(true, 9));

/** Small cubes of vegetables or meat mixed into rice and noodles. */
export const diced = once(() => {
  const roll = dice(31);
  return scattered(
    roundedBox(1, 0.8, 1, 0.2),
    Array.from({ length: 15 }, (_, i) => {
      const out = Math.sqrt((i + 0.5) / 15) * 0.28;
      const angle = i * 2.4 + 1;
      return {
        at: [Math.cos(angle) * out, Math.sqrt(Math.max(0, 1 - (out / 0.34) ** 2)) * 0.18, Math.sin(angle) * out],
        turn: [roll(), roll() * 6, roll()],
        size: 0.045 + roll() * 0.02,
      } satisfies Spot;
    }),
  );
});

/* -------------------------------------------------------------- surfaces */

function painted(width: number, height: number, paint: (draw: CanvasRenderingContext2D) => void, colour = true) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  if (colour) texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** Boards side by side, each with its own shade and grain. */
function boards(draw: CanvasRenderingContext2D, size: number, count: number, hue: number, light: number, seed: number) {
  const roll = dice(seed);
  const width = size / count;
  for (let board = 0; board < count; board++) {
    const x = board * width;
    const shade = light + (roll() - 0.5) * 9;
    draw.fillStyle = `hsl(${hue + roll() * 5} 50% ${shade}%)`;
    draw.fillRect(x, 0, width, size);
    draw.save();
    draw.beginPath();
    draw.rect(x, 0, width, size);
    draw.clip();
    for (let line = 0; line < 34; line++) {
      const start = x + roll() * width;
      const bend = (roll() - 0.5) * 26;
      draw.strokeStyle = `hsl(${hue - 4} 55% ${shade - 6 - roll() * 12}% / ${0.12 + roll() * 0.4})`;
      draw.lineWidth = 0.6 + roll() * 2.4;
      draw.beginPath();
      draw.moveTo(start, 0);
      draw.bezierCurveTo(start + bend, size * 0.33, start - bend, size * 0.66, start, size);
      draw.stroke();
    }
    draw.restore();
    draw.fillStyle = "rgb(20 8 0 / 0.55)";
    draw.fillRect(x, 0, 2, size);
  }
}

export const tableWood = once(() => painted(1024, 1024, (draw) => boards(draw, 1024, 6, 24, 37, 17)));
export const floorWood = once(() => {
  const texture = painted(1024, 1024, (draw) => boards(draw, 1024, 8, 22, 19, 41));
  texture.repeat.set(5, 5);
  return texture;
});

/** A woven mat with a pale edge. */
export const matCloth = once(() =>
  painted(512, 400, (draw) => {
    draw.fillStyle = "#33530f";
    draw.fillRect(0, 0, 512, 400);
    for (let x = 0; x < 512; x += 8) {
      for (let y = (x / 8) % 2 ? 0 : 4; y < 400; y += 8) {
        draw.fillStyle = "rgb(190 225 130 / 0.2)";
        draw.fillRect(x, y, 6, 3);
      }
    }
    draw.strokeStyle = "#d8c98f";
    draw.lineWidth = 7;
    draw.strokeRect(16, 16, 480, 368);
  }),
);

/** One soft puff of steam. */
export const puff = once(() =>
  painted(64, 64, (draw) => {
    const glow = draw.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, "rgb(255 255 255 / 0.9)");
    glow.addColorStop(1, "rgb(255 255 255 / 0)");
    draw.fillStyle = glow;
    draw.fillRect(0, 0, 64, 64);
  }),
);
