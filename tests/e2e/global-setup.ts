import { serviceDb } from "../support";

/** Forget login attempts from earlier runs, so the limit does not block tests. */
export default async function globalSetup() {
  await serviceDb().from("rate_limits").delete().neq("key", "");
}
