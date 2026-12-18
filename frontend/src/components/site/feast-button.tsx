"use client";

import { store } from "@/lib/site/store";

export function FeastButton({ id, name, soldOut }: { id: string; name: string; soldOut: boolean }) {
  return (
    <button
      type="button"
      disabled={soldOut}
      aria-label={soldOut ? `Sold out: ${name}` : `Add to order: ${name}`}
      onClick={() => store.add({ type: "feast", id }, name)}
      className="min-h-11 rounded-full bg-ink px-4 text-sm font-bold text-white disabled:opacity-50"
    >
      {soldOut ? "Sold out" : "Add to order"}
    </button>
  );
}
