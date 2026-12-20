import { dishImage } from "@/lib/dish-art";
import { setPlaces, SMALL_PLATE, TABLE_HALF, type Plate } from "./plates";

const CHAIRS = [0, 90, 180, 270];
/** The table top is 432 wide in this drawing. */
const UNIT = 216 / TABLE_HALF;

/** A table for four, seen from above. */
export function Table2D({ plates, className }: { plates: Plate[]; className?: string }) {
  const { places, radius } = setPlaces(plates.length);
  return (
    <svg
      viewBox="0 0 600 600"
      className={className}
      role="img"
      aria-label={
        plates.length
          ? `A table for four with ${plates.map((plate) => plate.name).join(", ")}`
          : "An empty table for four"
      }
    >
      <defs>
        <linearGradient id="wood2d" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d89a5f" />
          <stop offset="1" stopColor="#9a5b31" />
        </linearGradient>
      </defs>
      {CHAIRS.map((angle) => (
        <g key={angle} transform={`rotate(${angle} 300 300)`}>
          <rect x="220" y="16" width="160" height="96" rx="34" fill="#3f6b12" />
          <rect x="234" y="6" width="132" height="34" rx="17" fill="#8cc63f" />
        </g>
      ))}
      <rect x="84" y="84" width="432" height="432" rx="80" fill="url(#wood2d)" stroke="#6e3f1f" strokeWidth="10" />
      <rect x="112" y="112" width="376" height="376" rx="58" fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth="3" />
      {plates.map((plate, i) => {
        const [x, y] = places[i].map((value) => 300 + value * UNIT);
        const size = radius * 2 * UNIT * (plate.small ? SMALL_PLATE : 1);
        const position = { x: x - size / 2, y: y - size / 2, width: size, height: size };
        if (plate.photo) {
          const src = `/_next/image?url=${encodeURIComponent(plate.photo)}&w=256&q=75`;
          return <image key={plate.key} href={src} {...position} preserveAspectRatio="xMidYMid slice" style={{ clipPath: "circle(50%)" }} />;
        }
        return plate.art ? <image key={plate.key} href={dishImage(plate.art).src} {...position} /> : <circle key={plate.key} cx={x} cy={y} r={size / 2} fill="#fff" />;
      })}
    </svg>
  );
}
