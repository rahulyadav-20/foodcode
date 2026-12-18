import "server-only";

import { publicEnv } from "@/lib/env";
import { MAX_PHOTO_BYTES, sniffImage } from "@/lib/images";
import type { ServerClient } from "@/lib/supabase/server";

const BUCKET = "menu-photos";

export function menuPhotoUrl(path: string): string {
  return `${publicEnv.supabaseUrl}/storage/v1/object/public/${BUCKET}/${path}`;
}

/** Checks the file and uploads it under a new name. Storage rules allow owners only. */
export async function uploadMenuPhoto(
  supabase: ServerClient,
  folder: string,
  file: FormDataEntryValue | null,
): Promise<{ path: string } | { error: string }> {
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a photo first." };
  if (file.size > MAX_PHOTO_BYTES) return { error: "The photo must be 3 MB or smaller." };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffImage(bytes);
  if (!type) return { error: "Use a JPEG, PNG or WebP photo." };

  const path = `${folder}/${crypto.randomUUID()}.${type.extension}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: type.mime, cacheControl: "31536000" });
  if (error) {
    console.error("Photo upload failed:", error.message);
    return { error: "The photo could not be uploaded. Try again." };
  }
  return { path };
}

/** A leftover file does no harm, so a failure here is only logged. */
export async function deleteMenuPhoto(supabase: ServerClient, path: string | null) {
  if (!path) return;
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) console.error("Old photo could not be removed:", error.message);
}
