/** An animated wok over a flame. Our own drawing, until there is kitchen video. */
export function Wok({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 340" className={className} role="img" aria-label="Noodles and vegetables tossed in a wok over a flame">
      <g fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".5">
        {[150, 200, 250].map((x, i) => (
          <path key={x} className="wok-steam" style={{ animationDelay: `${i * 0.7}s` }} d={`M${x} 110 q-18 -22 0 -42 t0 -42`} />
        ))}
      </g>
      {[
        [130, "#ff6a1f", 0],
        [170, "#ffc53d", 0.25],
        [205, "#e5432f", 0.1],
        [240, "#ffc53d", 0.4],
        [275, "#ff6a1f", 0.15],
      ].map(([x, colour, delay]) => (
        <path
          key={x as number}
          className="wok-flame"
          style={{ animationDelay: `${delay}s` }}
          fill={colour as string}
          d={`M${x} 320 c-28 -6 -22 -34 -6 -48 c2 14 10 16 12 6 c-4 -22 4 -34 14 -44 c-2 22 18 36 14 58 c-3 16 -16 30 -34 28z`}
        />
      ))}
      <rect x="315" y="186" width="80" height="18" rx="9" fill="#8a5a2b" transform="rotate(-8 315 195)" />
      <path d="M60 185 H330 C318 250 270 285 195 285 C120 285 72 250 60 185Z" fill="#2b2f2a" />
      <path d="M60 185 H330" stroke="#8f968c" strokeWidth="9" strokeLinecap="round" />
      <path d="M90 205 C110 248 145 265 185 268" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" opacity=".18" />
      <g className="wok-toss">
        <g fill="none" stroke="#f2c24f" strokeWidth="7" strokeLinecap="round">
          <path d="M115 165 q35 -55 80 -12 t75 -18" />
          <path d="M135 172 q30 -35 65 -4 t62 -20" />
          <path d="M120 150 q30 10 45 -28 t55 -8" />
        </g>
        {[
          [110, 130, "#5e9e3c"], [158, 98, "#e5432f"], [205, 122, "#8cc63f"], [248, 92, "#ff8a1f"],
          [282, 132, "#5e9e3c"], [180, 148, "#fff3d0"], [232, 156, "#e5432f"],
        ].map(([x, y, colour]) => (
          <rect key={`${x}-${y}`} x={x as number} y={y as number} width="18" height="15" rx="5" fill={colour as string} transform={`rotate(${(x as number) % 70} ${x} ${y})`} />
        ))}
      </g>
    </svg>
  );
}
