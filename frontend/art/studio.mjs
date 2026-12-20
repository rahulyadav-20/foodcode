/**
 * A small photo studio: materials, shapes, lights and a camera. Everything the
 * website shows as a 3D picture is built here and saved by render.mjs.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export { THREE };

/** Random-looking numbers that are the same every time. */
export function dice(seed) {
  let state = (seed % 2147483646) + 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

export const C = {
  leaf: "#7dbb32",
  deepLeaf: "#3f6b12",
  gold: "#ffbe2e",
  chili: "#d5321f",
  ink: "#222a20",
  cream: "#f6f1e3",
  white: "#fbfaf7",
  blue: "#2a72d8",
  violet: "#6a4ce2",
  orange: "#f26f21",
  pink: "#e6608f",
  kraft: "#c2915a",
  leather: "#7a4522",
  steel: "#d6dce3",
  brass: "#d8a03c",
};

/* ------------------------------------------------------------- materials */

export const mat = (color, more = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, ...more });
export const gloss = (color, more = {}) => mat(color, { roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12, ...more });
export const metal = (color = C.steel, more = {}) => mat(color, { metalness: 1, roughness: 0.22, ...more });
export const glass = (color = "#dff3ff", opacity = 0.26) =>
  mat(color, { roughness: 0.03, transparent: true, opacity, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2.4 });

/** A picture painted on a flat canvas, to wrap round a shape. */
export function painted(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function woodGrain(hue = 26, light = 40, seed = 3, boards = 4) {
  return painted(1024, 1024, (draw, size) => {
    const roll = dice(seed);
    const width = size / boards;
    for (let board = 0; board < boards; board++) {
      const x = board * width;
      const shade = light + (roll() - 0.5) * 7;
      draw.fillStyle = `hsl(${hue + roll() * 4} 52% ${shade}%)`;
      draw.fillRect(x, 0, width, size);
      draw.save();
      draw.beginPath();
      draw.rect(x, 0, width, size);
      draw.clip();
      for (let line = 0; line < 46; line++) {
        const start = x + roll() * width;
        const bend = (roll() - 0.5) * 40;
        draw.strokeStyle = `hsl(${hue - 5} 58% ${shade - 8 - roll() * 14}% / ${0.12 + roll() * 0.4})`;
        draw.lineWidth = 0.8 + roll() * 3;
        draw.beginPath();
        draw.moveTo(start, 0);
        draw.bezierCurveTo(start + bend, size * 0.33, start - bend, size * 0.66, start, size);
        draw.stroke();
      }
      draw.restore();
      draw.fillStyle = "rgb(30 12 0 / 0.35)";
      draw.fillRect(x, 0, 2, size);
    }
  });
}

/** Fine speckle, for paper, card and cloth. */
export function grainy(base, strength = 18, seed = 9) {
  return painted(512, 512, (draw, size) => {
    const roll = dice(seed);
    draw.fillStyle = base;
    draw.fillRect(0, 0, size, size);
    for (let i = 0; i < 9000; i++) {
      const dark = roll() > 0.5;
      draw.fillStyle = dark ? `rgb(60 30 0 / ${roll() * strength * 0.01})` : `rgb(255 250 235 / ${roll() * strength * 0.01})`;
      draw.fillRect(roll() * size, roll() * size, 1 + roll() * 3, 1 + roll() * 2);
    }
  });
}

/** Words or signs on a see-through background, shown on a flat card. */
export function label(text, { width = 1, height = 1, color = "#fff", font = "900 170px 'Arial Black', Arial, sans-serif" } = {}) {
  const texture = painted(512, Math.round((512 * height) / width), (draw, w, h) => {
    draw.font = font;
    draw.fillStyle = color;
    draw.textAlign = "center";
    draw.textBaseline = "middle";
    const lines = text.split("\n");
    lines.forEach((line, i) => draw.fillText(line, w / 2, (h * (i + 0.5)) / lines.length, w * 0.94));
  });
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
}

/* ---------------------------------------------------------------- shapes */

export const rbox = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 5, Math.min(r, Math.min(w, h, d) / 2 - 0.001));
export const cyl = (top, bottom, height, seg = 72) => new THREE.CylinderGeometry(top, bottom, height, seg);
export const ball = (r, seg = 48) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.66));
export const torus = (r, thick, arc = Math.PI * 2) => new THREE.TorusGeometry(r, thick, 24, 96, arc);
export const lathe = (points, seg = 96) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg);
export const tube = (points, r, seg = 90, closed = false) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), seg, r, 14, closed);

export function rounded(width, height, radius) {
  const x = -width / 2;
  const y = -height / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

export function polygon(points) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  return shape;
}

/** A flat shape given thickness, with soft edges, centred front to back. */
export function slab(shape, depth, bevel = 0.03) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 32,
  });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

export function add(parent, geometry, material, { at = [0, 0, 0], turn = [0, 0, 0], size = 1, shadow = true } = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...at);
  mesh.rotation.set(...turn);
  if (Array.isArray(size)) mesh.scale.set(...size);
  else mesh.scale.setScalar(size);
  mesh.castShadow = shadow && !material.transparent;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function group(parent, { at = [0, 0, 0], turn = [0, 0, 0], size = 1 } = {}) {
  const made = new THREE.Group();
  made.position.set(...at);
  made.rotation.set(...turn);
  made.scale.setScalar(size);
  parent?.add(made);
  return made;
}

export function place(parent, object, { at = [0, 0, 0], turn = [0, 0, 0], size = 1 } = {}) {
  object.position.set(...at);
  object.rotation.set(...turn);
  object.scale.setScalar(size);
  parent.add(object);
  return object;
}

/* ---------------------------------------------------------------- camera */

let renderer;
let environment;

function studio(width, height) {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;
  }
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  return renderer;
}

function lights(scene, centre, reach, strength) {
  scene.environment = environment;
  scene.environmentIntensity = 0.62 * strength;
  const key = new THREE.DirectionalLight("#fff3e2", 2.1 * strength);
  key.position.set(-0.55, 1.5, 0.8).multiplyScalar(reach * 3).add(centre);
  key.target.position.copy(centre);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  Object.assign(key.shadow.camera, { left: -reach * 1.6, right: reach * 1.6, top: reach * 1.6, bottom: -reach * 1.6, near: 0.1, far: reach * 12 });
  key.shadow.camera.updateProjectionMatrix();
  const rim = new THREE.DirectionalLight("#cfe4ff", 1.1 * strength);
  rim.position.set(1.4, 0.6, -1).multiplyScalar(reach * 3).add(centre);
  rim.target.position.copy(centre);
  scene.add(key, key.target, rim, rim.target, new THREE.HemisphereLight("#ffffff", "#8a7560", 0.35 * strength));
}

/** Halves a canvas until it is close to the wanted size, so edges stay smooth. */
function shrink(source, width, height) {
  let canvas = source;
  for (;;) {
    const next = document.createElement("canvas");
    next.width = Math.max(width, Math.round(canvas.width / 2));
    next.height = Math.max(height, Math.round(canvas.height / 2));
    const draw = next.getContext("2d");
    draw.imageSmoothingQuality = "high";
    draw.drawImage(canvas, 0, 0, next.width, next.height);
    canvas = next;
    if (next.width === width && next.height === height) return canvas;
  }
}

/** Cuts away the empty border round a picture and centres it in a square. */
function trim(source, size, pad) {
  const flat = document.createElement("canvas");
  flat.width = source.width;
  flat.height = source.height;
  const draw = flat.getContext("2d", { willReadFrequently: true });
  draw.drawImage(source, 0, 0);
  const { data, width, height } = draw.getImageData(0, 0, flat.width, flat.height);
  let left = width;
  let top = height;
  let right = 0;
  let bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // A shadow does not count, or the object would come out small.
      if (data[(y * width + x) * 4 + 3] < 80) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  const side = Math.max(right - left, bottom - top) * (1 + pad * 2);
  const square = document.createElement("canvas");
  square.width = square.height = Math.round(side);
  square.getContext("2d").drawImage(flat, (side - (right - left)) / 2 - left, (side - (bottom - top)) / 2 - top);
  return shrink(square, size, size);
}

/**
 * Takes the picture. With `frame` (half the height seen) the camera is flat and
 * fixed, so every picture of one set has the same scale; without it the object
 * is framed and then trimmed to fit.
 */
export function shoot(object, options = {}) {
  const {
    azimuth = 28,
    elevation = 24,
    width = 256,
    height = width,
    frame,
    lookAt,
    shadow = 0.18,
    pad = 0.02,
    light = 1,
    fov = 20,
    ground = true,
    quality = 0.9,
  } = options;
  const scale = Math.min(3, 2048 / Math.max(width, height));
  const canvas = studio(Math.round(width * scale), Math.round(height * scale));
  const scene = new THREE.Scene();
  scene.add(object);
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  const centre = lookAt ? new THREE.Vector3(...lookAt) : box.getCenter(new THREE.Vector3());
  const reach = box.getSize(new THREE.Vector3()).length() / 2;
  lights(scene, centre, reach, light);

  if (ground) {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(reach * 12, reach * 12), new THREE.ShadowMaterial({ opacity: shadow }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = box.min.y - 0.002;
    floor.receiveShadow = true;
    scene.add(floor);
  }

  const a = THREE.MathUtils.degToRad(azimuth);
  const e = THREE.MathUtils.degToRad(elevation);
  const towards = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  let camera;
  if (frame) {
    const half = (frame * width) / height;
    camera = new THREE.OrthographicCamera(-half, half, frame, -frame, 0.1, reach * 40);
    camera.position.copy(centre).addScaledVector(towards, reach * 10);
  } else {
    camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, reach * 60);
    camera.position.copy(centre).addScaledVector(towards, (reach / Math.sin(THREE.MathUtils.degToRad(fov) / 2)) * 1.25);
  }
  camera.lookAt(centre);
  canvas.render(scene, camera);

  const source = canvas.domElement;
  const picture = frame ? shrink(source, width, height) : trim(source, width, pad);
  return picture.toDataURL("image/webp", quality);
}
