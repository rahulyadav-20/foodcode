import { useSyncExternalStore } from "react";

/*
 * How this one computer or phone prints. It is kept in the browser, not on the
 * website, because each device has its own printer (or none).
 */

export const METHODS = ["off", "window", "usb", "serial", "bluetooth"] as const;
export type Method = (typeof METHODS)[number];

export type Device = {
  method: Method;
  /** Print the kitchen ticket of every order accepted, from this device. */
  auto: boolean;
  /** Speed for a serial printer. */
  baud: number;
  /** The printer chosen last time, so the same one is found again. */
  remembered: string;
};

export const BAUDS = [9600, 19200, 38400, 57600, 115200] as const;
export const OFF: Device = { method: "off", auto: false, baud: 9600, remembered: "" };

const KEY = "fc-printer";
const EVENT = "fc-printer-change";

/** Whatever is saved, made safe: anything odd becomes "off". */
export function parseDevice(raw: string | null): Device {
  try {
    const value = JSON.parse(raw ?? "null") as Partial<Device> | null;
    const method = METHODS.find((m) => m === value?.method) ?? "off";
    return {
      method,
      auto: method !== "off" && value?.auto === true,
      baud: BAUDS.find((b) => b === value?.baud) ?? 9600,
      remembered: typeof value?.remembered === "string" ? value.remembered.slice(0, 80) : "",
    };
  } catch {
    return OFF;
  }
}

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveDevice(device: Device) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(device));
  } catch {
    // No storage: the choice lasts until the page is closed.
  }
  window.dispatchEvent(new Event(EVENT));
}

const listen = (callback: () => void) => {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
};

// One object for one saved text, so React sees no change when nothing changed.
let lastRaw: string | null | undefined;
let lastDevice = OFF;
function snapshot(): Device {
  const raw = read();
  if (raw !== lastRaw) {
    lastRaw = raw;
    lastDevice = parseDevice(raw);
  }
  return lastDevice;
}

/** This device's printer settings, current on every screen. */
export function useDevice(): Device {
  return useSyncExternalStore(listen, snapshot, () => OFF);
}
