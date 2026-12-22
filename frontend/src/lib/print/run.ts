import type { Device } from "./device";
import { kotBytes, kotHtml, testBytes } from "./escpos";
import { setStatus } from "./status";
import type { Ticket } from "./ticket";
import { connect, dropConnection, PrinterError } from "./transports";

/** Opens the print window for a page, without showing the page. With Chrome's kiosk printing it prints at once. */
export function printWindow(html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        resolve();
      } catch {
        reject(new PrinterError("The print window could not be opened."));
      } finally {
        // Printing can go on after print() returns: keep the page for a while.
        setTimeout(() => frame.remove(), 60_000);
      }
    };
    document.body.append(frame);
    frame.srcdoc = html;
  });
}

/** Ready to print on this device now? Without a tap, a Bluetooth printer may need the person to connect first. */
export async function ensureReady(device: Device): Promise<boolean> {
  if (device.method === "window") return true;
  if (device.method === "off") return false;
  const link = await connect(device, false);
  setStatus({ connected: link?.name ?? "" });
  return link !== null;
}

async function send(device: Device, bytes: Uint8Array, html: string): Promise<void> {
  if (device.method === "window") return printWindow(html);
  const link = await connect(device, false);
  if (!link) throw new PrinterError("The printer is not connected. Open the Printer screen and press Connect.");
  try {
    await link.write(bytes);
  } catch (error) {
    // It was unplugged, switched off or out of range: forget it, so the next try connects afresh.
    dropConnection();
    setStatus({ connected: "" });
    throw error instanceof PrinterError ? error : new PrinterError("The printer did not answer. Check that it is on and has paper.");
  }
}

/** Prints a kitchen ticket the way this device is set to. */
export async function printTicket(ticket: Ticket, device: Device): Promise<void> {
  await send(device, kotBytes(ticket), kotHtml(ticket));
  setStatus({ problem: "", last: { number: ticket.number, at: Date.now() } });
}

export async function printTest(device: Device, widthMm: 58 | 80): Promise<void> {
  const stamp = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
  const sample: Ticket = {
    number: "TEST",
    where: "Printer test",
    at: new Date().toISOString(),
    items: [{ qty: 1, name: "Test dish", options: ["Half"] }],
    allergy: null,
    note: stamp,
    cookMinutes: null,
    widthMm,
  };
  // The test slip also shows the width, so the paper can be checked.
  await send(device, testBytes(widthMm, stamp), kotHtml(sample));
  setStatus({ problem: "" });
}
