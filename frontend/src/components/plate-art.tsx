import type { SVGProps } from "react";

import type { PlateArtSpec } from "@/lib/plate-art";

/* Top-down plate drawings: most come from the original FOODCODE page. */

const DOTS: [number, number][] = [
  [38, 40],
  [60, 36],
  [66, 56],
  [44, 62],
  [52, 48],
  [34, 54],
  [58, 66],
];

/** Render once on any page that shows plates. */
export function PlateDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      <defs>
        <radialGradient id="pl" cx="38%" cy="34%" r="75%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e6dcd4" />
        </radialGradient>
        <radialGradient id="cu" cx="38%" cy="34%" r="75%">
          <stop offset="0" stopColor="#e3a15a" />
          <stop offset="1" stopColor="#9c5a22" />
        </radialGradient>
        <linearGradient id="gl" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".9" />
          <stop offset="1" stopColor="#ffffff" stopOpacity=".2" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function Food({ kind, a, b }: PlateArtSpec) {
  switch (kind) {
    case "bowl":
      return (
        <>
          <circle cx="50" cy="50" r="31" fill="url(#cu)" />
          <circle cx="50" cy="50" r="25" fill={a} />
          <path d="M36 46 q14 -12 28 0" stroke="#fff3e0" strokeWidth="3.5" fill="none" strokeLinecap="round" opacity=".85" />
          {DOTS.slice(0, 5).map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2.4" fill={b} />
          ))}
        </>
      );
    case "rice":
      return (
        <>
          <circle cx="50" cy="50" r="31" fill="url(#cu)" />
          <circle cx="50" cy="50" r="26" fill="#f4d98a" />
          {[
            [40, 42, 20], [56, 40, -30], [62, 54, 40], [46, 58, -10],
            [52, 48, 70], [36, 52, 30], [58, 64, 10], [44, 34, -50],
          ].map(([x, y, r]) => (
            <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="4" ry="1.6" transform={`rotate(${r} ${x} ${y})`} fill={a} />
          ))}
          <circle cx="48" cy="50" r="6" fill={b} />
          <path d="M56 34 q6 -4 10 2 q-6 4 -10 -2z" fill="#3f8f3a" />
        </>
      );
    case "bread":
      return (
        <>
          <ellipse cx="50" cy="50" rx="34" ry="22" transform="rotate(-20 50 50)" fill="#e9b96a" />
          <ellipse cx="46" cy="46" rx="26" ry="14" transform="rotate(-20 50 50)" fill="#f5d496" opacity=".7" />
          {DOTS.map(([x, y]) => (
            <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="3" ry="2" fill="#8a5222" opacity=".75" />
          ))}
          <circle cx="58" cy="52" r="1.6" fill={a} />
          <circle cx="40" cy="48" r="1.6" fill={a} />
        </>
      );
    case "skewer":
      return (
        <>
          <line x1="18" y1="70" x2="82" y2="30" stroke="#8a5a2b" strokeWidth="2.5" strokeLinecap="round" />
          {[[30, 62], [42, 55], [54, 47], [66, 40]].map(([x, y], i) => (
            <g key={x}>
              <rect x={x - 6} y={y - 6} width="12" height="12" rx="3" transform={`rotate(-30 ${x} ${y})`} fill={i % 2 ? b : a} />
              <path d={`M${x - 3} ${y - 1} l5 -3`} stroke="#3b1a0a" strokeWidth="1.5" opacity=".6" />
            </g>
          ))}
          <circle cx="70" cy="68" r="7" fill="none" stroke="#d9a0c7" strokeWidth="3" />
          <path d="M26 34 q8 -6 14 0 q-8 6 -14 0z" fill="#7cc36b" />
        </>
      );
    case "roll":
      return (
        <>
          <rect x="14" y="40" width="72" height="20" rx="10" transform="rotate(-15 50 50)" fill="#e2a24f" />
          <rect x="18" y="43" width="64" height="7" rx="3.5" transform="rotate(-15 50 50)" fill="#f2c779" opacity=".8" />
          <circle cx="30" cy="72" r="8" fill="#fbf4e6" stroke="#d9cdc4" />
          <circle cx="50" cy="76" r="8" fill={a} stroke="#d9cdc4" />
          <circle cx="70" cy="70" r="8" fill={b} stroke="#d9cdc4" />
        </>
      );
    case "sweet":
      return (
        <>
          <circle cx="50" cy="50" r="30" fill="url(#cu)" />
          <circle cx="50" cy="50" r="25" fill={b} />
          {[[42, 44], [58, 46], [50, 60]].map(([x, y]) => (
            <g key={x}>
              <circle cx={x} cy={y} r="9" fill={a} />
              <circle cx={x - 3} cy={y - 3} r="3" fill="#fff" opacity=".35" />
            </g>
          ))}
          <circle cx="50" cy="38" r="1.8" fill="#7cc36b" />
          <circle cx="62" cy="58" r="1.8" fill="#7cc36b" />
        </>
      );
    case "noodles":
      return (
        <>
          <circle cx="50" cy="50" r="31" fill="url(#cu)" />
          <circle cx="50" cy="50" r="27" fill="#f3d9a0" />
          <g fill="none" stroke={a} strokeWidth="2.6" strokeLinecap="round">
            <path d="M28 46 q10 -16 22 -4 t22 -2" />
            <path d="M29 56 q12 -12 22 0 t20 -4" />
            <path d="M34 66 q8 -12 18 -3 t15 -3" />
            <path d="M38 34 q10 10 20 2 t12 6" />
            <path d="M32 40 q4 18 20 16 t14 14" />
          </g>
          {DOTS.map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" fill={b} />
          ))}
        </>
      );
    case "dry":
      return (
        <>
          {[[38, 42, -20], [56, 38, 25], [65, 55, -35], [48, 56, 15], [36, 60, 40], [56, 68, -10]].map(
            ([x, y, r]) => (
              <rect key={`${x}-${y}`} x={x - 8} y={y - 7} width="16" height="14" rx="6" transform={`rotate(${r} ${x} ${y})`} fill={a} />
            ),
          )}
          {[[44, 46], [58, 52], [42, 62], [62, 42]].map(([x, y]) => (
            <path key={`${x}-${y}`} d={`M${x} ${y} q5 -5 9 0`} stroke={b} strokeWidth="2.5" fill="none" strokeLinecap="round" />
          ))}
        </>
      );
    case "glass":
      return (
        <>
          <circle cx="50" cy="50" r="34" fill={b} />
          <circle cx="50" cy="50" r="29" fill={a} />
          <circle cx="50" cy="50" r="34" fill="none" stroke="url(#gl)" strokeWidth="3" />
          <rect x="38" y="38" width="10" height="10" rx="2" fill="#fff" opacity=".55" transform="rotate(15 43 43)" />
          <rect x="52" y="50" width="10" height="10" rx="2" fill="#fff" opacity=".45" transform="rotate(-10 57 55)" />
          <circle cx="66" cy="34" r="9" fill="#cde86a" stroke="#6aa52a" strokeWidth="2" />
          <path d="M66 25 v18 M57 34 h18" stroke="#6aa52a" strokeWidth="1" />
          <circle cx="40" cy="62" r="2.5" fill="#fff" opacity=".7" />
        </>
      );
  }
}

/** Decorative: the dish name is always written next to it. */
export function PlateArt({ art, ...props }: { art: PlateArtSpec } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" {...props}>
      <ellipse cx="54" cy="56" rx="46" ry="45" fill="#000" opacity=".16" />
      {art.kind === "glass" ? null : (
        <>
          <circle cx="50" cy="50" r="46" fill="url(#pl)" />
          <circle cx="50" cy="50" r="38" fill="none" stroke="#d9cdc4" strokeWidth="1.5" />
        </>
      )}
      <Food {...art} />
    </svg>
  );
}
