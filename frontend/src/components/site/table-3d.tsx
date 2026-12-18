"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { SRGBColorSpace, TextureLoader, type Group, type Texture } from "three";

import type { PlateArtSpec } from "@/lib/plate-art";
import { PLACES, type Plate } from "./plates";

/* The table is built from simple shapes, so there are no model files to load. */

type Drag = { angle: number; from: number | null };
type V3 = [number, number, number];

/** A round-ish scatter that is the same every time. */
const SCATTER: [number, number][] = [
  [0, 0], [0.18, 0.08], [-0.16, 0.12], [0.06, -0.19], [-0.14, -0.12],
  [0.2, -0.12], [-0.02, 0.22], [-0.24, 0.0], [0.12, 0.2],
];

function Bits({ colour, y, size, count }: { colour: string; y: number; size: number; count: number }) {
  return SCATTER.slice(0, count).map(([x, z], i) => (
    <mesh key={i} position={[x, y + (i % 3) * 0.02, z]} rotation={[i, i * 2, i]} castShadow>
      <dodecahedronGeometry args={[size]} />
      <meshStandardMaterial color={colour} roughness={0.55} />
    </mesh>
  ));
}

function Bowl({ soup }: { soup: string }) {
  return (
    <>
      <mesh position={[0, 0.17, 0]}>
        <cylinderGeometry args={[0.36, 0.24, 0.24, 32, 1, true]} />
        <meshStandardMaterial color="#b9772f" roughness={0.4} side={2} />
      </mesh>
      <mesh position={[0, 0.25, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.34, 32]} />
        <meshStandardMaterial color={soup} roughness={0.25} />
      </mesh>
    </>
  );
}

function Food({ art }: { art: PlateArtSpec }) {
  const { kind, a, b } = art;
  switch (kind) {
    case "bowl":
      return (
        <>
          <Bowl soup={a} />
          <Bits colour={b} y={0.26} size={0.035} count={6} />
        </>
      );
    case "rice":
      return (
        <>
          <mesh position={[0, 0.05, 0]} scale={[1, 0.55, 1]}>
            <sphereGeometry args={[0.34, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#f4d98a" roughness={0.9} />
          </mesh>
          <Bits colour={a} y={0.2} size={0.045} count={9} />
          <Bits colour={b} y={0.26} size={0.03} count={4} />
        </>
      );
    case "noodles":
      return (
        <>
          {SCATTER.slice(0, 7).map(([x, z], i) => (
            <mesh key={i} position={[x * 0.6, 0.08 + i * 0.022, z * 0.6]} rotation={[Math.PI / 2 + (i % 3) * 0.25, (i % 2) * 0.3, i]}>
              <torusGeometry args={[0.18 - (i % 3) * 0.03, 0.026, 8, 28, Math.PI * 1.7]} />
              <meshStandardMaterial color={a} roughness={0.45} />
            </mesh>
          ))}
          <Bits colour={b} y={0.24} size={0.035} count={6} />
        </>
      );
    case "glass":
      return (
        <mesh position={[0, 0.32, 0]}>
          <cylinderGeometry args={[0.2, 0.16, 0.56, 32]} />
          <meshStandardMaterial color={a} transparent opacity={0.85} roughness={0.15} />
        </mesh>
      );
    case "skewer":
    case "roll":
      return (
        <>
          {[-0.14, 0.02, 0.18].map((z, i) => (
            <mesh key={z} position={[0, 0.12, z]} rotation={[0, 0.5, Math.PI / 2]}>
              <cylinderGeometry args={[0.07, 0.07, 0.5, 14]} />
              <meshStandardMaterial color={i === 1 ? b : a} roughness={0.6} />
            </mesh>
          ))}
        </>
      );
    case "bread":
      return (
        <mesh position={[0, 0.08, 0]} scale={[1, 0.18, 0.72]} rotation={[0, 0.4, 0]}>
          <sphereGeometry args={[0.38, 24, 16]} />
          <meshStandardMaterial color="#e9b96a" roughness={0.8} />
        </mesh>
      );
    case "sweet":
      return <Bits colour={a} y={0.14} size={0.11} count={3} />;
    case "dry":
      return (
        <>
          <Bits colour={a} y={0.1} size={0.1} count={9} />
          <Bits colour={b} y={0.21} size={0.035} count={5} />
        </>
      );
  }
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
    <mesh position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[0.44, 40]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  );
}

/** A new plate drops onto the table. */
function Serving({ plate, position, still }: { plate: Plate; position: V3; still: boolean }) {
  const ref = useRef<Group>(null);
  const fallen = useRef(still ? 1 : 0);

  useFrame((_, delta) => {
    if (!ref.current) return;
    fallen.current = Math.min(1, fallen.current + delta * 2.5);
    ref.current.position.y = position[1] + (1 - fallen.current) ** 3 * 2.2;
  });

  return (
    <group ref={ref} position={position} scale={plate.small ? 0.95 : 1.25}>
      <mesh receiveShadow>
        <cylinderGeometry args={[0.52, 0.44, 0.09, 40]} />
        <meshStandardMaterial color="#f7f3ee" roughness={0.3} />
      </mesh>
      {plate.photo ? <Photo url={plate.photo} /> : plate.art ? <Food art={plate.art} /> : null}
    </group>
  );
}

function Scene({
  plates,
  angleAfter,
  spinning,
}: {
  plates: Plate[];
  /** The table's angle once this much time has passed. */
  angleAfter: (seconds: number) => number;
  spinning: boolean;
}) {
  const ref = useRef<Group>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y = angleAfter(delta);
  });

  return (
    <group ref={ref}>
      <mesh receiveShadow>
        <boxGeometry args={[4.4, 0.22, 4.4]} />
        <meshStandardMaterial color="#a7663a" roughness={0.55} />
      </mesh>
      <mesh position={[0, -0.85, 0]}>
        <cylinderGeometry args={[0.22, 0.34, 1.5, 24]} />
        <meshStandardMaterial color="#5c361c" />
      </mesh>
      <mesh position={[0, -1.62, 0]}>
        <cylinderGeometry args={[1.2, 1.3, 0.12, 32]} />
        <meshStandardMaterial color="#5c361c" />
      </mesh>
      {[0, 1, 2, 3].map((side) => (
        <group key={side} rotation={[0, (side * Math.PI) / 2, 0]}>
          <group position={[0, -0.65, 2.75]}>
            <mesh>
              <boxGeometry args={[1.5, 0.24, 1]} />
              <meshStandardMaterial color="#4f8217" roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.6, 0.45]}>
              <boxGeometry args={[1.5, 1.1, 0.2]} />
              <meshStandardMaterial color="#8cc63f" roughness={0.8} />
            </mesh>
            {[-0.6, 0.6].map((x) => (
              <mesh key={x} position={[x, -0.55, 0]}>
                <boxGeometry args={[0.14, 0.9, 0.8]} />
                <meshStandardMaterial color="#2b2f2a" />
              </mesh>
            ))}
          </group>
        </group>
      ))}
      {plates.map((plate, i) => (
        <Serving
          key={plate.key}
          plate={plate}
          position={[PLACES[i][0] * 2.05, 0.16, PLACES[i][1] * 2.05]}
          still={!spinning}
        />
      ))}
    </group>
  );
}

export default function Table3D({
  plates,
  spinning,
  onFail,
  label,
}: {
  plates: Plate[];
  spinning: boolean;
  onFail: () => void;
  label: string;
}) {
  const drag = useRef<Drag>({ angle: 0.55, from: null });
  const invalidate = useRef<() => void>(() => {});
  const release = () => (drag.current.from = null);
  const angleAfter = (seconds: number) => {
    if (spinning && drag.current.from === null) drag.current.angle += seconds * 0.14;
    return drag.current.angle;
  };

  return (
    <div
      role="img"
      aria-label={label}
      className="size-full cursor-grab touch-pan-y active:cursor-grabbing"
      onPointerDown={(event) => (drag.current.from = event.clientX)}
      onPointerMove={(event) => {
        if (drag.current.from === null) return;
        drag.current.angle += (event.clientX - drag.current.from) * 0.01;
        drag.current.from = event.clientX;
        invalidate.current();
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
    >
      <Canvas
        dpr={[1, 1.75]}
        frameloop={spinning ? "always" : "demand"}
        camera={{ position: [0, 6.6, 7.2], fov: 44 }}
        onCreated={(state) => {
          state.camera.lookAt(0, -0.4, 0);
          invalidate.current = state.invalidate;
          const canvas = state.gl.domElement;
          canvas.addEventListener("webglcontextlost", () => {
            // Removing the canvas also loses the context; only a real failure counts.
            if (canvas.isConnected) onFail();
          });
        }}
      >
        <hemisphereLight args={["#ffffff", "#3a2a1a", 1.5]} />
        <directionalLight position={[3, 7, 4]} intensity={1.8} />
        <Scene plates={plates} angleAfter={angleAfter} spinning={spinning} />
      </Canvas>
    </div>
  );
}
