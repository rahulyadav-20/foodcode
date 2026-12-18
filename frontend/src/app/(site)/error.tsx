"use client";

export default function SiteError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="grid min-h-[60vh] place-content-center gap-4 px-4 text-center">
      <p>Something went wrong on this page.</p>
      <button type="button" className="min-h-11 rounded-full bg-leaf px-6 font-bold text-ink" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
