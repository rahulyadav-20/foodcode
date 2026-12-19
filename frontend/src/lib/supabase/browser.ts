import { createBrowserClient } from "@supabase/ssr";

import { publicEnv } from "@/lib/env";
import type { Database } from "./database.types";

const THIS_COMPUTER = ["127.0.0.1", "localhost"];

/**
 * The browser's own connection to the database, only for hearing of changes at
 * once. Null when the database is on this computer and the page was opened on
 * another device: the database is meant to be reached from this computer only,
 * and such a screen asks the website every few seconds instead.
 */
export function createClient() {
  const url = new URL(publicEnv.supabaseUrl);
  if (THIS_COMPUTER.includes(url.hostname) && !THIS_COMPUTER.includes(window.location.hostname)) return null;
  return createBrowserClient<Database>(url.origin, publicEnv.supabaseKey);
}
