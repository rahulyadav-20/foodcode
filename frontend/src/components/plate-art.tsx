import Image from "next/image";

import { dishImage } from "@/lib/dish-art";
import type { PlateArtSpec } from "@/lib/plate-art";
import { cn } from "@/lib/utils";

/** The dish on its plate. Decorative: the dish name is always written next to it. */
export function PlateArt({ art, size, className }: { art: PlateArtSpec; size: number; className?: string }) {
  return <Image src={dishImage(art)} alt="" width={size} height={size} className={cn("aspect-square", className)} />;
}
