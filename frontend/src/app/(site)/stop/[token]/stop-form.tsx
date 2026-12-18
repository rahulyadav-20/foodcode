"use client";

import { useActionState } from "react";

import { IDLE } from "@/lib/action-state";
import { stopByToken } from "./actions";

export function StopForm({ token }: { token: string }) {
  const [state, stop, pending] = useActionState(stopByToken, IDLE);
  return (
    <form action={stop} className="flex flex-col items-center gap-4">
      <input type="hidden" name="token" value={token} />
      {state.status === "success" ? null : (
        <button type="submit" disabled={pending} className="min-h-12 rounded-full bg-ink px-6 font-bold text-white uppercase disabled:opacity-50">
          {pending ? "Saving…" : "Stop offers"}
        </button>
      )}
      <p role="status" className="font-bold empty:hidden">
        {state.message ?? ""}
      </p>
    </form>
  );
}
