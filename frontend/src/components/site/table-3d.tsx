"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Eye, Minus, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  MathUtils,
  PCFShadowMap,
  PMREMGenerator,
  SRGBColorSpace,
  TextureLoader,
  type Group,
  type Mesh,
  type PointLight,
  type Sprite,
  type Texture,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import type { PlateArtSpec } from "@/lib/plate-art";
import { setPlaces, SMALL_PLATE, TABLE_HALF, type Plate } from "./plates";
import {
  bowlShape,
  candleJarShape,
  diced,
  flameShape,
  floorWood,
  forkShape,
  friedHeap,
  garnishOnHeap,
  garnishOnSoup,
  matCloth,
  noodleNest,
  plateShape,
  puff,
  riceGrains,
  riceMound,
  roundedBox,
  spoonShape,
  sweetHeap,
  tableWood,
  tumblerShape,
} from "./table-models";

type V3 = [number, number, number];

/** Where the visitor looks from. Angles are in radians. */
type View = { angle: number; tilt: number; distance: number };
const START: View = { angle: 0.6, tilt: 0.8, distance: 10.2 };
const ABOVE = 1.5;
const NEAREST = 5.5;
const FARTHEST = 12.5;

/** A long pause between frames must not become one big jump. */
const step = (delta: number) => Math.min(delta, 0.05);

/* ------------------------------------------------------------------ food */

function Broth({ colour, y, radius }: { colour: string; y: number; radius: number }) {
  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[radius, 40]} />
      <meshPhysicalMaterial color={colour} roughness={0.28} clearcoat={0.9} clearcoatRoughness={0.12} />
    </mesh>
  );
}

function Bowl() {
  return (
    <mesh geometry={bowlShape()} position={[0, 0.02, 0]} castShadow receiveShadow>
      <meshStandardMaterial color="#b8692c" metalness={0.75} roughness={0.3} side={2} />
    </mesh>
  );
}

function Garnish({ y, soup = false, colour = "#6fae2e" }: { y: number; soup?: boolean; colour?: string }) {
  return (
    <mesh geometry={soup ? garnishOnSoup() : garnishOnHeap()} position={[0, y, 0]} castShadow>
      <meshStandardMaterial color={colour} roughness={0.5} />
    </mesh>
  );
}

function Food({ art }: { art: PlateArtSpec }) {
  const { kind, a, b } = art;
  switch (kind) {
    case "bowl":
      return (
        <>
          <Bowl />
          <Broth colour={a} y={0.265} radius={0.36} />
          <Garnish soup y={0.275} colour={b} />
        </>
      );
    case "rice":
      return (
        <group position={[0, 0.03, 0]}>
          <mesh geometry={riceMound()} castShadow receiveShadow>
            <meshStandardMaterial color="#d9ab55" roughness={0.9} />
          </mesh>
          <mesh geometry={riceGrains()} castShadow receiveShadow>
            <meshStandardMaterial color="#f6dfa0" roughness={0.6} />
          </mesh>
          <mesh geometry={diced()} castShadow>
            <meshStandardMaterial color={a} roughness={0.5} />
          </mesh>
          <Garnish y={0.14} colour={b} />
        </group>
      );
    case "noodles":
      return (
        <group position={[0, 0.03, 0]}>
          <mesh geometry={noodleNest()} castShadow receiveShadow>
            <meshPhysicalMaterial color={a} roughness={0.42} clearcoat={0.5} clearcoatRoughness={0.35} />
          </mesh>
          <mesh geometry={diced()} position={[0, 0.03, 0]} castShadow>
            <meshStandardMaterial color={b} roughness={0.5} />
          </mesh>
          <Garnish y={0.19} />
        </group>
      );
    case "glass":
      return (
        <group position={[0, 0.03, 0]} scale={1.5}>
          <mesh geometry={tumblerShape()} castShadow>
            <meshPhysicalMaterial color="#ffffff" transparent opacity={0.3} roughness={0.05} side={2} />
          </mesh>
          <mesh position={[0, 0.19, 0]}>
            <cylinderGeometry args={[0.126, 0.1, 0.31, 32]} />
            <meshStandardMaterial color={a} roughness={0.2} />
          </mesh>
        </group>
      );
    case "skewer":
    case "roll":
      return (
        <>
          {[-0.17, 0, 0.17].map((z, i) => (
            <mesh key={z} position={[0, 0.12, z]} rotation={[0, 0.25, Math.PI / 2]} castShadow receiveShadow>
              <capsuleGeometry args={[0.075, 0.44, 8, 20]} />
              <meshPhysicalMaterial color={i === 1 ? b : a} roughness={0.45} clearcoat={0.4} />
            </mesh>
          ))}
          <Garnish y={0.16} />
        </>
      );
    case "bread":
      return [0, 1].map((i) => (
        <mesh key={i} position={[0.05 * i, 0.07 + i * 0.05, 0]} scale={[1, 0.11, 0.72]} rotation={[0, 0.4 + i * 0.7, 0]} castShadow receiveShadow>
          <sphereGeometry args={[0.36, 32, 16]} />
          <meshStandardMaterial color={i ? "#e9b96a" : "#dca456"} roughness={0.85} />
        </mesh>
      ));
    case "sweet":
      return (
        <mesh geometry={sweetHeap()} position={[0, 0.13, 0]} castShadow receiveShadow>
          <meshPhysicalMaterial color={a} roughness={0.3} clearcoat={1} clearcoatRoughness={0.1} />
        </mesh>
      );
    case "dry":
      return (
        <>
          <mesh geometry={friedHeap()} position={[0, 0.09, 0]} castShadow receiveShadow>
            <meshPhysicalMaterial color={a} roughness={0.42} clearcoat={0.7} clearcoatRoughness={0.25} />
          </mesh>
          <Garnish y={0.25} colour={b} />
        </>
      );
  }
}

/** Puffs that rise, spread and fade over hot food. */
function Steam({ seed }: { seed: number }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const elapsed = clock.elapsedTime;
    ref.current?.children.forEach((child, i) => {
      const puffs = child as Sprite;
      const age = (elapsed * 0.28 + i / 4 + seed * 0.37) % 1;
      puffs.position.set(Math.sin(age * 5 + i * 2 + seed) * 0.07, 0.3 + age * 0.95, Math.cos(age * 4 + i) * 0.05);
      puffs.scale.setScalar(0.22 + age * 0.5);
      puffs.material.opacity = Math.sin(age * Math.PI) * 0.15;
    });
  });
  return (
    <group ref={ref}>
      {[0, 1, 2, 3].map((i) => (
        <sprite key={i} raycast={() => null}>
          <spriteMaterial map={puff()} transparent opacity={0} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

/** A dish's own photo, laid on the plate. */
function Photo({ url }: { url: string }) {
  const [texture, setTexture] = useState<Texture | null>(null);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    const src = `/_next/image?url=${encodeURIComponent(url)}&w=256&q=75`;
    const loaded = new TextureLoader().load(src, (image) => {
      image.colorSpace = SRGBColorSpace;
      setTexture(image);
      invalidate();
    });
    return () => loaded.dispose();
  }, [url, invalidate]);

  if (!texture) return null;
  return (
    <mesh position={[0, 0.085, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[0.46, 48]} />
      <meshStandardMaterial map={texture} roughness={0.5} />
    </mesh>
  );
}

/** A new plate drops onto the table; the others slide over to make room. */
function Serving({
  plate,
  place,
  radius,
  animate,
  steaming,
  chosen,
  seed,
  onChoose,
}: {
  plate: Plate;
  place: [number, number];
  radius: number;
  animate: boolean;
  steaming: boolean;
  chosen: boolean;
  seed: number;
  onChoose: () => void;
}) {
  const ref = useRef<Group>(null);
  const drop = useRef(0);
  const size = (radius / 0.52) * (plate.small ? SMALL_PLATE : 1);

  useFrame(({ invalidate }, delta) => {
    const group = ref.current;
    if (!group) return;
    const fresh = drop.current === 0;
    drop.current = animate ? Math.min(1, drop.current + step(delta) * 1.9) : 1;
    const slide = fresh || !animate ? 1 : 1 - Math.exp(-step(delta) * 9);
    group.position.x = MathUtils.lerp(group.position.x, place[0], slide);
    group.position.z = MathUtils.lerp(group.position.z, place[1], slide);
    group.scale.setScalar(MathUtils.lerp(group.scale.x, size, slide));
    group.position.y = 0.012 + (1 - MathUtils.clamp(bounce(drop.current), 0, 1)) * 2.4;
    const settled = drop.current === 1 && Math.hypot(group.position.x - place[0], group.position.z - place[1]) < 0.002;
    if (!settled) invalidate();
  });

  return (
    <group
      ref={ref}
      onClick={(event) => {
        // The end of a drag is not a tap.
        if (event.delta > 6) return;
        event.stopPropagation();
        onChoose();
      }}
    >
      <mesh geometry={plateShape()} castShadow receiveShadow>
        <meshPhysicalMaterial color="#fbf8f2" roughness={0.22} clearcoat={0.8} clearcoatRoughness={0.1} side={2} />
      </mesh>
      {chosen ? (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.55, 0.022, 10, 56]} />
          <meshBasicMaterial color="#a6e84f" />
        </mesh>
      ) : null}
      {plate.photo ? <Photo url={plate.photo} /> : plate.art ? <Food art={plate.art} /> : null}
      {steaming && plate.art && ["bowl", "rice", "noodles", "dry"].includes(plate.art.kind) ? <Steam seed={seed} /> : null}
    </group>
  );
}

/** From 0 to 1, landing with two small bounces. */
function bounce(t: number) {
  if (t < 0.55) return (t / 0.55) ** 2;
  if (t < 0.82) return 1 - 0.1 * (1 - ((t - 0.685) / 0.135) ** 2);
  return 1 - 0.025 * (1 - ((t - 0.91) / 0.09) ** 2);
}

/* ------------------------------------------------------------- the room */

function Chair({ side }: { side: number }) {
  const shapes = useMemo(
    () => ({
      seat: roundedBox(1.55, 0.26, 1.3, 0.12),
      back: roundedBox(1.55, 1.05, 0.24, 0.12),
      frame: roundedBox(1.4, 0.1, 1.16, 0.04),
    }),
    [],
  );
  return (
    <group rotation={[0, (side * Math.PI) / 2, 0]}>
      <group position={[0, -0.82, 3.05]}>
        <mesh geometry={shapes.seat} castShadow receiveShadow>
          <meshStandardMaterial color="#4f8a1c" roughness={0.85} />
        </mesh>
        <mesh geometry={shapes.frame} position={[0, -0.17, 0]} castShadow>
          <meshStandardMaterial color="#6b3f20" roughness={0.5} />
        </mesh>
        <group position={[0, 0.72, 0.62]} rotation={[0.14, 0, 0]}>
          <mesh geometry={shapes.back} castShadow receiveShadow>
            <meshStandardMaterial color="#7db834" roughness={0.85} />
          </mesh>
          {/* Buttons sewn into the cushion. */}
          {[-0.4, 0, 0.4].map((x) => (
            <mesh key={x} position={[x, 0.1, -0.12]}>
              <sphereGeometry args={[0.035, 12, 8]} />
              <meshStandardMaterial color="#3f6b12" roughness={0.7} />
            </mesh>
          ))}
        </group>
        {[-0.6, 0.6].flatMap((x) =>
          [-0.46, 0.46].map((z) => (
            <mesh key={`${x}${z}`} position={[x, -0.68, z]} rotation={[z * 0.18, 0, -x * 0.12]} castShadow>
              <cylinderGeometry args={[0.065, 0.042, 1, 14]} />
              <meshStandardMaterial color="#6b3f20" roughness={0.45} />
            </mesh>
          )),
        )}
      </group>
    </group>
  );
}

/** A mat, fork and spoon before each guest, so the table is laid from the start. */
function Setting({ side }: { side: number }) {
  return (
    <group rotation={[0, (side * Math.PI) / 2, 0]}>
      <mesh position={[0, 0.005, 1.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[1.62, 1.3]} />
        <meshStandardMaterial map={matCloth()} roughness={0.95} />
      </mesh>
      {[forkShape(), spoonShape()].map((shape, i) => (
        <mesh key={i} geometry={shape} position={[i ? 0.72 : -0.72, 0.02, 1.55]} castShadow>
          <meshStandardMaterial color="#e3e3e6" metalness={0.95} roughness={0.2} />
        </mesh>
      ))}
    </group>
  );
}

function WaterGlass({ position }: { position: V3 }) {
  return (
    <group position={position}>
      <mesh geometry={tumblerShape()} castShadow>
        <meshPhysicalMaterial color="#dff0f5" transparent opacity={0.32} roughness={0.04} metalness={0.1} side={2} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[0.117, 0.1, 0.23, 28]} />
        <meshPhysicalMaterial color="#bfe3ee" transparent opacity={0.4} roughness={0.05} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Candle() {
  const flame = useRef<Mesh>(null);
  const light = useRef<PointLight>(null);
  useFrame(({ clock }) => {
    const elapsed = clock.elapsedTime;
    const flicker = 1 + Math.sin(elapsed * 11) * 0.06 + Math.sin(elapsed * 23) * 0.04;
    flame.current?.scale.set(1, flicker * 1.15, 1);
    if (light.current) light.current.intensity = 3.2 * flicker;
  });
  return (
    <group position={[0, 0.005, 0]} scale={1.35}>
      <mesh geometry={candleJarShape()} castShadow>
        <meshPhysicalMaterial color="#ffd98a" transparent opacity={0.4} roughness={0.08} side={2} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.1, 0.1, 0.13, 24]} />
        <meshStandardMaterial color="#fff3d6" emissive="#ff9a3c" emissiveIntensity={0.35} />
      </mesh>
      <mesh ref={flame} geometry={flameShape()} position={[0, 0.16, 0]}>
        <meshBasicMaterial color="#ffd36b" toneMapped={false} />
      </mesh>
      <pointLight ref={light} position={[0, 0.5, 0]} color="#ffad55" intensity={3.2} distance={5} />
    </group>
  );
}

function Furniture({ plates }: { plates: number }) {
  const shapes = useMemo(
    () => ({
      // The top surface is at height 0.
      top: roundedBox(TABLE_HALF * 2, 0.22, TABLE_HALF * 2, 0.1),
      apron: roundedBox(TABLE_HALF * 2 - 0.7, 0.22, TABLE_HALF * 2 - 0.7, 0.05),
    }),
    [],
  );
  const roomy = plates <= 9;
  return (
    <>
      <mesh position={[0, -2.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[16, 64]} />
        <meshStandardMaterial map={floorWood()} roughness={0.6} />
      </mesh>
      <mesh position={[0, -2.005, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[4.9, 72]} />
        <meshStandardMaterial color="#6d2a1c" roughness={1} />
      </mesh>
      <mesh position={[0, -2, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[4.45, 4.6, 72]} />
        <meshStandardMaterial color="#e0b050" roughness={1} />
      </mesh>

      <mesh geometry={shapes.top} position={[0, -0.11, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial map={tableWood()} roughness={0.42} clearcoat={0.25} clearcoatRoughness={0.4} />
      </mesh>
      <mesh geometry={shapes.apron} position={[0, -0.32, 0]} castShadow>
        <meshStandardMaterial color="#5a3018" roughness={0.6} />
      </mesh>
      {[-1.85, 1.85].flatMap((x) =>
        [-1.85, 1.85].map((z) => (
          <mesh key={`${x}${z}`} position={[x, -1.18, z]} castShadow>
            <cylinderGeometry args={[0.15, 0.095, 1.68, 20]} />
            <meshStandardMaterial color="#5a3018" roughness={0.5} />
          </mesh>
        )),
      )}

      {[0, 1, 2, 3].map((side) => (
        <group key={side}>
          <Chair side={side} />
          {roomy ? <Setting side={side} /> : null}
          {roomy ? <WaterGlass position={[side % 3 === 0 ? 0.73 : -0.73, 0.005, side < 2 ? 0.73 : -0.73]} /> : null}
        </group>
      ))}
      {plates < 9 ? <Candle /> : null}
    </>
  );
}

/** Soft light from all round, so metal, glass and glaze have something to reflect. */
function Reflections() {
  const get = useThree((state) => state.get);
  useEffect(() => {
    const { gl, scene, invalidate } = get();
    const maker = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const made = maker.fromScene(room, 0.04);
    scene.environment = made.texture;
    scene.environmentIntensity = 0.42;
    invalidate();
    return () => {
      scene.environment = null;
      made.dispose();
      room.dispose();
      maker.dispose();
    };
  }, [get]);
  return null;
}

/** Glides to where the visitor asked to look from. */
function Camera({ viewAfter, animate }: { /** The view asked for, once this much time has passed. */ viewAfter: (seconds: number) => View; animate: boolean }) {
  const now = useRef<View>({ ...START });
  useFrame(({ camera, invalidate }, delta) => {
    const want = viewAfter(step(delta));
    const eye = now.current;
    const move = animate ? 1 - Math.exp(-step(delta) * 8) : 1;
    eye.angle += (want.angle - eye.angle) * move;
    eye.tilt += (want.tilt - eye.tilt) * move;
    eye.distance += (want.distance - eye.distance) * move;
    const out = Math.cos(eye.tilt) * eye.distance;
    camera.position.set(Math.sin(eye.angle) * out, Math.sin(eye.tilt) * eye.distance - 0.4, Math.cos(eye.angle) * out);
    camera.lookAt(0, -0.45, 0);
    const left = Math.abs(want.angle - eye.angle) + Math.abs(want.tilt - eye.tilt) + Math.abs(want.distance - eye.distance);
    if (left > 0.002) invalidate();
  });
  return null;
}

const ROUND =
  "grid size-11 place-items-center rounded-full bg-black/55 text-white backdrop-blur transition hover:bg-leaf hover:text-ink aria-pressed:bg-leaf aria-pressed:text-ink";

export default function Table3D({
  plates,
  spinning,
  animate,
  onFail,
  label,
}: {
  plates: Plate[];
  spinning: boolean;
  /** False for visitors who ask their device for less motion. */
  animate: boolean;
  onFail: () => void;
  label: string;
}) {
  const view = useRef<View>({ ...START });
  const from = useRef<{ x: number; y: number } | null>(null);
  const wake = useRef<() => void>(() => {});
  const box = useRef<HTMLDivElement>(null);
  const [above, setAbove] = useState(false);
  const [chosenKey, setChosen] = useState<string | null>(null);
  // Nothing is drawn over and over while the table is scrolled out of sight.
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting));
    if (box.current) watcher.observe(box.current);
    return () => watcher.disconnect();
  }, []);

  const moving = spinning && seen;
  const { places, radius } = setPlaces(plates.length);
  const chosen = plates.find((plate) => plate.key === chosenKey);

  const release = () => (from.current = null);
  const viewAfter = (seconds: number) => {
    if (moving && !from.current) view.current.angle += seconds * 0.13;
    return view.current;
  };
  const zoom = (by: number) => {
    view.current.distance = MathUtils.clamp(view.current.distance + by, NEAREST, FARTHEST);
    wake.current();
  };

  return (
    <div ref={box} className="relative size-full">
      <div
        role="img"
        aria-label={label}
        className="size-full cursor-grab touch-pan-y active:cursor-grabbing"
        onPointerDown={(event) => {
          from.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          if (!from.current) return;
          view.current.angle -= (event.clientX - from.current.x) * 0.009;
          // A finger moving up or down scrolls the page instead.
          if (event.pointerType === "mouse") {
            view.current.tilt = MathUtils.clamp(view.current.tilt + (event.clientY - from.current.y) * 0.006, 0.3, ABOVE);
          }
          from.current = { x: event.clientX, y: event.clientY };
          wake.current();
        }}
        onPointerUp={release}
        onPointerLeave={release}
        onPointerCancel={release}
      >
        <Canvas
          shadows={{ type: PCFShadowMap }}
          dpr={[1, 1.75]}
          frameloop={moving ? "always" : "demand"}
          camera={{ fov: 40, near: 1, far: 40 }}
          onPointerMissed={() => setChosen(null)}
          onCreated={(state) => {
            wake.current = state.invalidate;
            const canvas = state.gl.domElement;
            canvas.addEventListener("webglcontextlost", () => {
              // Removing the canvas also loses the context; only a real failure counts.
              if (canvas.isConnected) onFail();
            });
          }}
        >
          <color attach="background" args={["#1a110b"]} />
          <fog attach="fog" args={["#1a110b", 12, 23]} />
          <Reflections />
          <hemisphereLight args={["#ffe9cf", "#3a1f10", 0.55]} />
          {/* The lamp over the table. */}
          <spotLight
            position={[2.6, 8.5, 2.2]}
            angle={0.62}
            penumbra={0.75}
            intensity={230}
            color="#ffe2b8"
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-bias={-0.0004}
            shadow-normalBias={0.02}
            shadow-radius={5}
          />
          <Camera viewAfter={viewAfter} animate={animate} />
          <Furniture plates={plates.length} />
          {plates.map((plate, i) => (
            <Serving
              key={plate.key}
              plate={plate}
              place={places[i]}
              radius={radius}
              animate={animate}
              steaming={moving}
              chosen={plate.key === chosenKey}
              seed={i}
              onChoose={() => setChosen(plate.key === chosenKey ? null : plate.key)}
            />
          ))}
        </Canvas>
      </div>

      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
        <p role="status" className="max-w-[70%] rounded-2xl bg-black/55 px-3 py-2 text-sm font-semibold backdrop-blur">
          {chosen ? (
            <>
              {chosen.name}
              {chosen.small ? " · Half" : ""}
            </>
          ) : plates.length ? (
            "Tap a plate to see its name"
          ) : (
            "Laid for four"
          )}
        </p>
        <div role="group" aria-label="Move closer or look from above" className="pointer-events-auto flex flex-col gap-2">
          <button type="button" className={ROUND} aria-label="Zoom in" onClick={() => zoom(-1.5)}>
            <Plus aria-hidden="true" className="size-5" />
          </button>
          <button type="button" className={ROUND} aria-label="Zoom out" onClick={() => zoom(1.5)}>
            <Minus aria-hidden="true" className="size-5" />
          </button>
          <button
            type="button"
            className={ROUND}
            aria-label="Look from above"
            aria-pressed={above}
            onClick={() => {
              view.current.tilt = above ? START.tilt : ABOVE;
              // Seen from above, the table lies straight.
              if (!above) view.current.angle = Math.round(view.current.angle / (Math.PI / 2)) * (Math.PI / 2);
              setAbove(!above);
              wake.current();
            }}
          >
            <Eye aria-hidden="true" className="size-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
