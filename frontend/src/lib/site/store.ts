"use client";

import { useSyncExternalStore } from "react";

import { addChoice, canAdd, parseCart, setQty, type CartLine, type Choice } from "./cart";
import type { Catalog } from "./types";

/*
 * Shared by the menu, the table and the order panel. It lives outside React so
 * every page sees the same list, and it is saved in the browser.
 */

const KEY = "fc-order";
const TABLE_KEY = "fc-table";
const LAST_KEY = "fc-last-order";
/** A scanned table is forgotten after this long, so tomorrow is a fresh visit. */
const TABLE_HOURS = 4;

export type Table = { id: string; name: string };
export type LastOrder = { token: string; orderNo: number };

type State = {
  lines: CartLine[];
  table: Table | null;
  lastOrder: LastOrder | null;
  catalog: Catalog | null;
  open: boolean;
  notice: { text: string; at: number } | null;
};

const SERVER: State = { lines: [], table: null, lastOrder: null, catalog: null, open: false, notice: null };
let state: State | null = null;
const listeners = new Set<() => void>();

function get(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function set(key: string, value: unknown) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing can refuse storage. It then lasts for this visit.
  }
}

function parse<T>(raw: string | null): T | null {
  try {
    return JSON.parse(raw ?? "null") as T | null;
  } catch {
    return null;
  }
}

function storedTable(): Table | null {
  const saved = parse<Table & { at: number }>(get(TABLE_KEY));
  if (!saved?.id || !saved.name || Date.now() - saved.at > TABLE_HOURS * 3_600_000) return null;
  return { id: saved.id, name: saved.name };
}

function storedOrder(): LastOrder | null {
  const saved = parse<LastOrder>(get(LAST_KEY));
  return typeof saved?.token === "string" && Number.isInteger(saved.orderNo) ? saved : null;
}

const read = (): State =>
  (state ??= { ...SERVER, lines: parseCart(get(KEY)), table: storedTable(), lastOrder: storedOrder() });

function write(change: Partial<State>) {
  state = { ...read(), ...change };
  if (change.lines) set(KEY, state.lines);
  if (change.table !== undefined) set(TABLE_KEY, change.table && { ...change.table, at: Date.now() });
  if (change.lastOrder !== undefined) set(LAST_KEY, change.lastOrder);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab changed the list.
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) write({ lines: parseCart(event.newValue) });
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useStore(): State {
  return useSyncExternalStore(subscribe, read, () => SERVER);
}

export const store = {
  setCatalog: (catalog: Catalog) => write({ catalog }),
  add(choice: Choice, label: string) {
    const { catalog, lines } = read();
    if (catalog && !canAdd(choice, catalog)) return;
    write({ lines: addChoice(lines, choice), notice: { text: `Added ${label}`, at: Date.now() } });
  },
  setQty: (key: string, qty: number) => write({ lines: setQty(read().lines, key, qty) }),
  clear: () => write({ lines: [] }),
  setTable: (table: Table | null) => write({ table }),
  /** The list has been sent: empty it and remember how to follow the order. */
  placed: (lastOrder: LastOrder) => write({ lines: [], lastOrder, open: false, notice: null }),
  setOpen: (open: boolean) => write({ open, notice: null }),
  dismissNotice: () => write({ notice: null }),
};
