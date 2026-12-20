import Image from "next/image";

import { PlateArt } from "@/components/plate-art";
import { menuPhotoUrl } from "@/lib/menu-photos";
import { parsePlateArt } from "@/lib/plate-art";

/** The dish photo, or our picture of it until a photo is added. */
export function Thumb({
  name,
  photoPath,
  art,
  size = 56,
}: {
  name: string;
  photoPath: string | null;
  art?: unknown;
  size?: number;
}) {
  if (photoPath) {
    return (
      <Image
        src={menuPhotoUrl(photoPath)}
        alt={`Photo of ${name}`}
        width={size}
        height={size}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  const drawing = parsePlateArt(art) ?? { kind: "bowl" as const, a: "#c9b3a9", b: "#8a7a72" };
  return (
    <span className="shrink-0" style={{ width: size, height: size }}>
      <PlateArt art={drawing} size={size} className="size-full" />
    </span>
  );
}
