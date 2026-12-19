import type { Instrumentation } from "next";

import { errorRecord } from "@/lib/error-record";
import { createCounter } from "@/lib/flood";

// One broken page reloaded over and over must not fill the database.
const allow = createCounter(60_000);

/**
 * Notes every error the server runs into, for the owner to see on the Overview.
 * A plain request, so it works wherever the server runs.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !allow("errors", 20)) return;
  try {
    await fetch(`${url}/rest/v1/app_errors`, {
      method: "POST",
      headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify(errorRecord(error, request.path)),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Already in the server's own log; there is nowhere else to put it.
  }
};
