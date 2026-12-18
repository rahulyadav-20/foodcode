/** Grey shapes where the content is about to appear. */
export function PageLoading() {
  return (
    <div role="status" className="mx-auto min-h-[60vh] w-full max-w-5xl px-4 py-6">
      <span className="sr-only">Loading…</span>
      <div aria-hidden="true" className="grid animate-pulse gap-3 motion-reduce:animate-none md:grid-cols-2">
        <div className="h-12 rounded-full bg-current/10 md:col-span-2" />
        {[1, 2, 3, 4, 5, 6].map((card) => (
          <div key={card} className="h-28 rounded-2xl bg-current/10" />
        ))}
      </div>
    </div>
  );
}

export function MenuUnavailable() {
  return (
    <p className="grid min-h-[40vh] place-items-center px-4 text-center">
      The menu cannot be shown right now. Please try again.
    </p>
  );
}
