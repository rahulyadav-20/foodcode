import "server-only";

import { after } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import { dispatch, testSender, type Outbox } from "./dispatch";

const outbox: Outbox = {
  async claim() {
    const { data, error } = await createAdminClient().rpc("claim_notifications", { p_limit: 20 });
    if (error) throw new Error(error.message);
    return data;
  },
  async update(id, change) {
    const { error } = await createAdminClient().from("notifications").update(change).eq("id", id);
    if (error) throw new Error(error.message);
  },
};

/** Call after anything that may have written a message. It runs once the reply has gone. */
export function sendWaitingMessages() {
  after(() => dispatch(outbox, testSender).catch((error) => console.error("Messages could not be sent:", error.message)));
}
