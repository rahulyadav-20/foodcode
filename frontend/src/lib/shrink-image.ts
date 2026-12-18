/** The longest side a menu photo needs. */
const MAX_SIDE = 1600;
/** Files this small are sent as they are. */
export const SMALL_ENOUGH = 500_000;

/**
 * Phone photos are often far larger than a menu needs. This draws a smaller
 * copy in the browser before it is sent. A file the browser cannot read is
 * returned as it was, for the server to judge.
 */
export async function shrinkImage(file: File): Promise<File> {
  if (file.size <= SMALL_ENOUGH) return file;
  let picture: ImageBitmap;
  try {
    // "from-image" keeps a photo taken sideways the right way up.
    picture = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const paint = canvas.getContext("2d");
  if (!paint) return file;
  // JPEG has no see-through parts, which would otherwise turn black.
  paint.fillStyle = "#fff";
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob || blob.size >= file.size) return file;
  return new File([blob], `${file.name.replace(/\.\w+$/, "")}.jpg`, { type: "image/jpeg" });
}
