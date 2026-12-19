import { createBrowserClient } from "@supabase/ssr";

import { publicEnv } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * On a phone on the same Wi-Fi, "127.0.0.1" means the phone itself. A database
 * that runs on this computer is then reached at the address the page came from.
 */
export function createClient() {
  const url = new URL(publicEnv.supabaseUrl);
  // The session cookie is named after the address the server uses. Keep that name.
  const name = `sb-${url.hostname.split(".")[0]}-auth-token`;
  const local = ["127.0.0.1", "localhost"].includes(url.hostname);
  // Only on plain http: a secure page may not call an http address.
  if (local && window.location.protocol === "http:") url.hostname = window.location.hostname;
  return createBrowserClient<Database>(url.origin, publicEnv.supabaseKey, { cookieOptions: { name } });
}
