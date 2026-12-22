import { chunks } from "./escpos";
import type { Device, Method } from "./device";

/*
 * Ways to get bytes to a thermal printer from the browser: a USB printer (WebUSB), a
 * serial one (Web Serial: USB-serial and Bluetooth printers that show up as a COM
 * port) and a Bluetooth Low Energy one (Web Bluetooth). Chrome and Edge have them;
 * Firefox and Safari do not. Each asks the person to pick the printer once, and
 * then finds it again by itself (Bluetooth Low Energy asks again after a reload).
 */

export class PrinterError extends Error {}

export type Link = {
  /** The printer's name, as the browser knows it. */
  name: string;
  /** An id that finds the same printer next time. */
  id: string;
  write(bytes: Uint8Array): Promise<void>;
  close(): Promise<void>;
};

// Just the parts of the three browser features that are used here.
type UsbEndpoint = { endpointNumber: number; direction: "in" | "out"; type: string };
type UsbInterface = { interfaceNumber: number; alternates: { interfaceClass: number; endpoints: UsbEndpoint[] }[] };
type UsbDevice = {
  vendorId: number;
  productId: number;
  productName?: string;
  opened: boolean;
  configuration: { interfaces: UsbInterface[] } | null;
  open(): Promise<void>;
  close(): Promise<void>;
  selectConfiguration(value: number): Promise<void>;
  claimInterface(value: number): Promise<void>;
  transferOut(endpoint: number, data: Uint8Array): Promise<{ status: string }>;
};
type SerialPort = {
  getInfo(): { usbVendorId?: number; usbProductId?: number };
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  writable: { getWriter(): { write(data: Uint8Array): Promise<void>; releaseLock(): void } } | null;
};
type BleCharacteristic = {
  properties: { write: boolean; writeWithoutResponse: boolean };
  writeValue(data: Uint8Array): Promise<void>;
  writeValueWithoutResponse(data: Uint8Array): Promise<void>;
};
type BleDevice = {
  id: string;
  name?: string;
  gatt?: {
    connected: boolean;
    connect(): Promise<{ getPrimaryServices(): Promise<{ getCharacteristics(): Promise<BleCharacteristic[]> }[]> }>;
    disconnect(): void;
  };
};
type Nav = {
  usb?: { getDevices(): Promise<UsbDevice[]>; requestDevice(options: { filters: unknown[] }): Promise<UsbDevice> };
  serial?: { getPorts(): Promise<SerialPort[]>; requestPort(): Promise<SerialPort> };
  bluetooth?: {
    requestDevice(options: { acceptAllDevices: true; optionalServices: string[] }): Promise<BleDevice>;
    getDevices?(): Promise<BleDevice[]>;
  };
};

const nav = () => navigator as unknown as Nav;

/** Which of the ways this browser has. */
export function supports(method: Method): boolean {
  if (typeof navigator === "undefined") return false;
  switch (method) {
    case "usb":
      return Boolean(nav().usb);
    case "serial":
      return Boolean(nav().serial);
    case "bluetooth":
      return Boolean(nav().bluetooth);
    default:
      return true;
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const hex = (n: number | undefined) => (n ?? 0).toString(16);

// ---------------------------------------------------------------- USB

async function usbLink(device: UsbDevice): Promise<Link> {
  try {
    if (!device.opened) await device.open();
    if (!device.configuration) await device.selectConfiguration(1);
    // The printer's own way in: an interface with a bulk "out" end. A printer interface is class 7.
    const found = (device.configuration?.interfaces ?? [])
      .flatMap((face) => face.alternates.map((alt) => ({ face, alt })))
      .map(({ face, alt }) => ({ face, alt, out: alt.endpoints.find((e) => e.direction === "out" && e.type === "bulk") }))
      .filter((entry) => entry.out)
      .sort((a, b) => Number(b.alt.interfaceClass === 7) - Number(a.alt.interfaceClass === 7))[0];
    if (!found?.out) throw new PrinterError("This USB device has no place to send a ticket to. Is it the printer?");
    await device.claimInterface(found.face.interfaceNumber);
    const endpoint = found.out.endpointNumber;
    return {
      name: device.productName || "USB printer",
      id: `${hex(device.vendorId)}:${hex(device.productId)}`,
      async write(bytes) {
        for (const part of chunks(bytes, 4096)) {
          const result = await device.transferOut(endpoint, part);
          if (result.status !== "ok") throw new PrinterError("The printer did not take the ticket.");
        }
      },
      close: () => device.close(),
    };
  } catch (error) {
    if (error instanceof PrinterError) throw error;
    // On Windows the system's own printer driver holds the printer, and Chrome may not take it.
    throw new PrinterError(
      "The browser could not open this printer. On Windows the printer's driver may be holding it: use the Print window way instead, or see the USB help below.",
    );
  }
}

async function usb(ask: boolean, remembered: string): Promise<Link | null> {
  const api = nav().usb;
  if (!api) throw new PrinterError("This browser cannot use a USB printer. Use Chrome or Edge.");
  const known = await api.getDevices();
  let device = known.find((d) => `${hex(d.vendorId)}:${hex(d.productId)}` === remembered) ?? (remembered ? undefined : known[0]);
  if (!device && ask) device = await api.requestDevice({ filters: [] });
  return device ? usbLink(device) : null;
}

// ---------------------------------------------------------------- serial

async function serialLink(port: SerialPort, baud: number): Promise<Link> {
  try {
    await port.open({ baudRate: baud });
  } catch (error) {
    // Open already, from an earlier connection on this page.
    if (!(error instanceof Error && error.name === "InvalidStateError")) {
      throw new PrinterError("The browser could not open the serial port. Is another program using the printer?");
    }
  }
  const info = port.getInfo();
  return {
    name: "Serial printer",
    id: `${hex(info.usbVendorId)}:${hex(info.usbProductId)}`,
    async write(bytes) {
      const writer = port.writable?.getWriter();
      if (!writer) throw new PrinterError("The serial port is not open.");
      try {
        for (const part of chunks(bytes, 1024)) await writer.write(part);
      } finally {
        writer.releaseLock();
      }
    },
    close: () => port.close(),
  };
}

async function serial(ask: boolean, remembered: string, baud: number): Promise<Link | null> {
  const api = nav().serial;
  if (!api) throw new PrinterError("This browser cannot use a serial printer. Use Chrome or Edge on a computer.");
  const known = await api.getPorts();
  const idOf = (p: SerialPort) => `${hex(p.getInfo().usbVendorId)}:${hex(p.getInfo().usbProductId)}`;
  let port = known.find((p) => idOf(p) === remembered) ?? (remembered ? undefined : known[0]);
  if (!port && ask) port = await api.requestPort();
  return port ? serialLink(port, baud) : null;
}

// ---------------------------------------------------------------- Bluetooth Low Energy

// The services that cheap receipt printers use to take data.
const BLE_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "0000fee7-0000-1000-8000-00805f9b34fb",
];

async function bleLink(device: BleDevice): Promise<Link> {
  try {
    const server = await device.gatt!.connect();
    let target: BleCharacteristic | undefined;
    for (const service of await server.getPrimaryServices()) {
      target = (await service.getCharacteristics()).find((c) => c.properties.writeWithoutResponse || c.properties.write);
      if (target) break;
    }
    if (!target) throw new PrinterError("This Bluetooth device does not take tickets. Is it the printer?");
    const channel = target;
    return {
      name: device.name || "Bluetooth printer",
      id: device.id,
      async write(bytes) {
        // Bluetooth Low Energy takes small pieces, a little apart.
        for (const part of chunks(bytes, 100)) {
          if (channel.properties.writeWithoutResponse) await channel.writeValueWithoutResponse(part);
          else await channel.writeValue(part);
          await sleep(25);
        }
      },
      async close() {
        device.gatt?.disconnect();
      },
    };
  } catch (error) {
    if (error instanceof PrinterError) throw error;
    throw new PrinterError("The browser could not connect to the Bluetooth printer. Switch it on, bring it close, and try again.");
  }
}

async function bluetooth(ask: boolean, remembered: string): Promise<Link | null> {
  const api = nav().bluetooth;
  if (!api) throw new PrinterError("This browser cannot use a Bluetooth printer. Use Chrome on Android or a computer.");
  // Chrome keeps the permission, but only some versions let a page find the printer again after a reload.
  const known = (await api.getDevices?.().catch(() => [])) ?? [];
  let device = known.find((d) => d.id === remembered);
  if (!device && ask) device = await api.requestDevice({ acceptAllDevices: true, optionalServices: BLE_SERVICES });
  return device ? bleLink(device) : null;
}

// ---------------------------------------------------------------- the one in use

let current: Link | null = null;

export const connectedLink = () => current;

/**
 * Connects to the printer this device uses. With `ask` the browser shows its list of
 * printers (this needs a tap or click); without it only a printer that was chosen
 * before is used, and null means the person must press Connect.
 */
export async function connect(device: Pick<Device, "method" | "baud" | "remembered">, ask: boolean): Promise<Link | null> {
  if (current) return current;
  let link: Link | null = null;
  try {
    if (device.method === "usb") link = await usb(ask, device.remembered);
    else if (device.method === "serial") link = await serial(ask, device.remembered, device.baud);
    else if (device.method === "bluetooth") link = await bluetooth(ask, device.remembered);
  } catch (error) {
    // The person closed the list without choosing: not a fault.
    if (error instanceof Error && (error.name === "NotFoundError" || error.name === "AbortError")) return null;
    throw error;
  }
  current = link;
  return link;
}

export async function disconnect() {
  const link = current;
  current = null;
  await link?.close().catch(() => undefined);
}

/** A printer that was working and has stopped: forget it, so the next try connects afresh. */
export function dropConnection() {
  const link = current;
  current = null;
  void link?.close().catch(() => undefined);
}
