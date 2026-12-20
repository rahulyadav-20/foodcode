import Image from "next/image";

import wok from "@/assets/scenes/wok.webp";
import tossed from "@/assets/scenes/wok-toss.webp";
import { cn } from "@/lib/utils";

/** A wok over its flame, with the food tossed in the air. Our own picture, until there is kitchen video. */
export function Wok({ className }: { className?: string }) {
  return (
    <div role="img" aria-label="Noodles and vegetables tossed in a wok over a flame" className={cn("relative aspect-[20/17]", className)}>
      <div aria-hidden="true" className="absolute inset-x-[8%] bottom-[2%] h-1/2 rounded-full bg-[#ff7a1f]/25 blur-3xl" />
      <Image src={wok} alt="" sizes="(min-width: 768px) 28rem, 100vw" className="absolute inset-0 size-full" />
      <svg aria-hidden="true" viewBox="0 0 400 340" className="absolute inset-0 size-full blur-[3px]">
        <g fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity=".35">
          {[105, 150, 195].map((x, i) => (
            <path key={x} className="wok-steam" style={{ animationDelay: `${i * 0.7}s` }} d={`M${x} 120 q-18 -22 0 -42 t0 -42`} />
          ))}
        </g>
      </svg>
      <Image src={tossed} alt="" sizes="(min-width: 768px) 28rem, 100vw" className="wok-toss absolute inset-0 size-full" />
    </div>
  );
}
