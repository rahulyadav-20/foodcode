"use client";

import { Star } from "lucide-react";
import { useActionState } from "react";

import { sendFeedback } from "@/app/(site)/order/[token]/actions";
import { IDLE } from "@/lib/action-state";

export function FeedbackForm({ token, rating }: { token: string; rating: number | null }) {
  const [state, send, pending] = useActionState(sendFeedback, IDLE);

  if (rating !== null || state.status === "success") {
    return (
      <p role="status" className="rounded-3xl bg-white p-4 text-center font-bold">
        Thank you for telling us{rating !== null ? `: ${rating} out of 5` : ""}.
      </p>
    );
  }
  return (
    <form action={send} aria-label="Rate your order" className="flex flex-col gap-3 rounded-3xl bg-white p-4 sm:p-6">
      <input type="hidden" name="token" value={token} />
      <fieldset>
        <legend className="mb-2 font-display text-xl font-bold uppercase">How was it?</legend>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className="flex min-h-12 flex-1 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-ink/15 font-bold has-checked:border-ink has-checked:bg-leaf has-focus-visible:outline-3 has-focus-visible:outline-gold"
            >
              <input type="radio" name="rating" value={n} required className="sr-only" />
              <Star aria-hidden="true" className="size-4" />
              {n}
              <span className="sr-only"> out of 5</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Anything to add? (optional)
        <textarea name="comment" maxLength={500} className="h-20 rounded-2xl border border-ink/25 p-3 text-base font-normal" />
      </label>
      <p role="alert" className="text-sm font-semibold text-chili empty:hidden">
        {state.status === "error" ? (state.message ?? "") : ""}
      </p>
      <button type="submit" disabled={pending} className="min-h-12 rounded-full bg-ink font-bold text-white uppercase disabled:opacity-50">
        {pending ? "Sending…" : "Send"}
      </button>
    </form>
  );
}
