/*
 * Keeps the Counter screen working when the internet drops.
 *
 * It does two small things and nothing else:
 *  - remembers the files the Counter screen is built from (/_next/static, pictures);
 *  - remembers the Counter page itself, and shows that copy only when the website cannot
 *    be reached. Online, the page always comes fresh from the website.
 * Orders are never sent from here: the page keeps them and sends them later.
 */
const CACHE = "fc-offline-v1";
const COUNTER = "/admin/pos";
const MAX_FILES = 300;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith("fc-offline-") && name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

const isFile = (url) => url.origin === self.location.origin && (url.pathname.startsWith("/_next/static/") || url.pathname === "/_next/image");

async function remember(cache, request, response) {
  if (response.ok && response.type === "basic") await cache.put(request, response);
}

async function seed(urls) {
  const cache = await caches.open(CACHE);
  try {
    // A signed-out visitor gets a redirect, which is not kept.
    const page = await fetch(COUNTER, { redirect: "manual", cache: "no-store" });
    if (page.ok && !page.redirected) await cache.put(COUNTER, page);
  } catch {
    // Offline: what is kept stays.
  }
  for (const text of urls) {
    const url = new URL(text, self.location.origin);
    if (!isFile(url) || (await cache.match(url.href))) continue;
    try {
      await remember(cache, url.href, await fetch(url.href));
    } catch {
      // Try again at the next visit.
    }
  }
  // The oldest go first. Keys come back in the order they were added.
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_FILES))) await cache.delete(key);
}

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "clear") event.waitUntil(caches.delete(CACHE));
  else if (data.type === "seed" && Array.isArray(data.urls)) event.waitUntil(seed(data.urls.slice(0, 400)));
});

async function fileFirst(request) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(request);
  if (kept) return kept;
  const fresh = await fetch(request);
  void remember(cache, request, fresh.clone());
  return fresh;
}

async function pageFirstFromNetwork(request) {
  const cache = await caches.open(CACHE);
  try {
    // A slow connection is treated like none: after 4 seconds the kept page is shown.
    const fresh = await Promise.race([fetch(request), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 4000))]);
    if (fresh.ok && !fresh.redirected) void cache.put(COUNTER, fresh.clone());
    return fresh;
  } catch {
    return (await cache.match(COUNTER)) || Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isFile(url)) event.respondWith(fileFirst(request));
  else if (request.mode === "navigate" && url.pathname === COUNTER) event.respondWith(pageFirstFromNetwork(request));
});
