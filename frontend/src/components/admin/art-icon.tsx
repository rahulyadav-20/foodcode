import Image from "next/image";

import { ART, type Art } from "@/lib/art";
import { cn } from "@/lib/utils";

/** A picture beside words. The words carry the meaning, so it is not read out. */
export function ArtIcon({ art, size = 24, className }: { art: Art; size?: number; className?: string }) {
  return <Image src={ART[art]} alt="" width={size} height={size} loading="eager" className={cn("shrink-0 drop-shadow-md", className)} />;
}
