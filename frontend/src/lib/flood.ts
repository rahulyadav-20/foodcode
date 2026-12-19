/**
 * Counts requests per key in fixed windows, in this server's memory. Cheap
 * enough to run on every request, which a count in the database is not.
 */
export function createCounter(windowMs: number, maxKeys = 10_000) {
  const seen = new Map<string, { start: number; hits: number }>();

  return function allow(key: string, max: number, now = Date.now()): boolean {
    let entry = seen.get(key);
    if (!entry || now - entry.start >= windowMs) {
      // A flood of made-up addresses must not fill the memory.
      if (!entry && seen.size >= maxKeys) {
        for (const [old, { start }] of seen) if (now - start >= windowMs) seen.delete(old);
        if (seen.size >= maxKeys) seen.delete(seen.keys().next().value!);
      }
      entry = { start: now, hits: 0 };
      seen.set(key, entry);
    }
    entry.hits += 1;
    return entry.hits <= max;
  };
}
