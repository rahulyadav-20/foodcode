import "server-only";

import { revalidatePath } from "next/cache";

/** Every screen shows menu data, so refresh them all after a change. */
export function revalidateMenu() {
  revalidatePath("/", "layout");
}
