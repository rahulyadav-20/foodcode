import Image from "next/image";

import { PlateArt } from "@/components/plate-art";
import type { PlateArtSpec } from "@/lib/plate-art";
import { cn } from "@/lib/utils";

/** The dish's photo, or our picture of it until it has one. Decorative. */
export function DishPicture({
  photo,
  art,
  size,
  className,
}: {
  photo: string | null;
  art: PlateArtSpec | null;
  /** The largest width it is shown at, in pixels. */
  size: number;
  className?: string;
}) {
  if (photo) {
    return (
      <Image
        src={photo}
        alt=""
        width={size}
        height={size}
        className={cn("aspect-square rounded-full object-cover", className)}
      />
    );
  }
  return art ? (
    <PlateArt art={art} size={size} className={className} />
  ) : (
    <span aria-hidden="true" className={cn("aspect-square rounded-full bg-white/10", className)} />
  );
}
