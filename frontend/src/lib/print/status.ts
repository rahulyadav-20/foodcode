import { useSyncExternalStore } from "react";

/** What the printer on this device is doing, for the screens that show it. */
export type PrinterStatus = {
  /** Name of the connected printer, or "" when none. */
  connected: string;
  /** What went wrong the last time, in plain words. Empty when all is well. */
  problem: string;
  /** The last ticket printed from here. */
  last: { number: string; at: number } | null;
};

let state: PrinterStatus = { connected: "", problem: "", last: null };
const listeners = new Set<() => void>();

export function setStatus(change: Partial<PrinterStatus>) {
  state = { ...state, ...change };
  for (const listener of listeners) listener();
}

export function usePrinterStatus(): PrinterStatus {
  return useSyncExternalStore(
    (callback) => {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    () => state,
    () => state,
  );
}
