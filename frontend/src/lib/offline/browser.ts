import { useSyncExternalStore } from "react";

import { readState, STORAGE_KEY, type State, type Store } from "./queue";

/*
 * The saved orders live in this browser's storage. Every screen that shows them listens
 * for a change, whether it came from this tab (the event) or another one (storage).
 */

const EVENT = "fc-offline-change";

/** Writing can fail (storage full or switched off): the caller must know, or the order is lost. */
export const browserStore: Store = {
  read: () => {
    try {
      return window.localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  },
  write: (text) => {
    window.localStorage.setItem(STORAGE_KEY, text);
    window.dispatchEvent(new Event(EVENT));
  },
};

const listen = (callback: () => void) => {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
};

const EMPTY_TEXT = "";

/** What is saved right now, as it was stored: a plain string, so React can tell when it changed. */
export function useSavedText(): string {
  return useSyncExternalStore(listen, () => browserStore.read() ?? EMPTY_TEXT, () => EMPTY_TEXT);
}

export function parseSaved(text: string): State {
  return readState({ read: () => text || null, write: () => undefined });
}

const listenOnline = (callback: () => void) => {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
};

/** The browser's own idea of being online. It can be wrong, so sending is always tried too. */
export function useOnline(): boolean {
  return useSyncExternalStore(listenOnline, () => navigator.onLine, () => true);
}

/** Asks the Counter's service worker to keep the files and page it needs, for when the internet drops. */
export async function prepareOffline(): Promise<void> {
  if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
  await navigator.serviceWorker.register("/foodcode-sw.js", { scope: "/admin/" });
  const worker = (await navigator.serviceWorker.ready).active;
  const urls = performance
    .getEntriesByType("resource")
    .map((entry) => entry.name)
    .filter((name) => name.includes("/_next/static/") || name.includes("/_next/image"));
  worker?.postMessage({ type: "seed", urls });
}

/** Sign-out: the kept Counter page must not stay on a shared computer. */
export async function forgetOffline(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration("/admin/");
  registration?.active?.postMessage({ type: "clear" });
}
