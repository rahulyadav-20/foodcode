/**
 * Keeps what visitors read, in this server's memory, so a page does not wait on
 * the database each time. Past SITE_CACHE_SECONDS old, it is still shown at once
 * and read again behind the visitor's back. A change made in admin forgets it
 * all, so it shows on the next visit. 0 seconds keeps nothing.
 *
 * For what every visitor may see alone: it is the same for all of them.
 */

type Entry = { value: unknown; at: number; reading: boolean };
type Memory = { version: number; entries: Map<string, Entry> };

// Pages and actions are built apart, so they meet on the global object.
const holder = globalThis as { siteMemory?: Memory };
const memory = (holder.siteMemory ??= { version: 0, entries: new Map() });

/** Older than this, it is read again before anything is shown. */
const TOO_OLD = 10 * 60_000;

export function forgetSite() {
  memory.version += 1;
  memory.entries.clear();
}

/** `read` must throw when it fails, so that a failure is never kept. */
export async function remembered<T>(key: string, read: () => Promise<T>): Promise<T> {
  // Vercel runs several copies of the website, and a change made on one cannot
  // clear another's memory, so there nothing is kept unless asked for.
  const fresh = Number(process.env.SITE_CACHE_SECONDS ?? (process.env.VERCEL ? 0 : 15)) * 1000;
  if (!(fresh > 0)) return read();

  const load = async () => {
    const { version } = memory;
    const value = await read();
    // Not kept if something changed while it was being read.
    if (version === memory.version) memory.entries.set(key, { value, at: Date.now(), reading: false });
    return value;
  };

  const entry = memory.entries.get(key);
  if (!entry || Date.now() - entry.at > TOO_OLD) return structuredClone(await load());
  if (Date.now() - entry.at > fresh && !entry.reading) {
    entry.reading = true;
    // A failure keeps what there is, and the next visit tries again.
    load().catch((error: Error) => {
      entry.reading = false;
      console.error(`Could not refresh ${key}:`, error.message);
    });
  }
  // A copy, so that no page can change what the next one is given.
  return structuredClone(entry.value as T);
}
