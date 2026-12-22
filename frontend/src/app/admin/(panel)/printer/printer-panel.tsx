"use client";

import { Plug, Printer } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { BAUDS, saveDevice, useDevice, type Method } from "@/lib/print/device";
import { printTest } from "@/lib/print/run";
import { setStatus, usePrinterStatus } from "@/lib/print/status";
import { connect, disconnect, PrinterError, supports } from "@/lib/print/transports";

const CHOICES: { id: Method; label: string; about: string }[] = [
  { id: "off", label: "Does not print", about: "Nothing prints from this device." },
  {
    id: "window",
    label: "Print window",
    about: "Uses the printer installed on this computer. Silent, with no window, when Chrome is started with the kiosk printing setting (help below).",
  },
  { id: "usb", label: "USB printer, straight from Chrome", about: "Chrome sends the ticket to a USB printer itself. Chrome or Edge." },
  {
    id: "serial",
    label: "Serial printer",
    about: "A printer on a COM port: a USB-serial printer, or a Bluetooth printer paired to this computer. Chrome or Edge on a computer.",
  },
  {
    id: "bluetooth",
    label: "Bluetooth printer (Low Energy)",
    about: "Chrome on Android, or on a computer. After the page is reloaded, press the red printer button to connect again.",
  },
];

const noop = () => () => undefined;
/** Whether this browser has the way: false on the server, so the first look is the same everywhere. */
function useSupports(method: Method): boolean {
  return useSyncExternalStore(noop, () => supports(method), () => true);
}

function Choice({ id, label, about, chosen, onChoose }: (typeof CHOICES)[number] & { chosen: boolean; onChoose: () => void }) {
  const available = useSupports(id);
  return (
    <label className="flex min-h-11 items-start gap-3 rounded-lg border p-3 has-[:checked]:border-tone has-[:checked]:bg-tone/10 has-[:disabled]:opacity-60">
      <input type="radio" name="how" className="mt-1 size-5 accent-primary" checked={chosen} disabled={!available} onChange={onChoose} />
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        <span className="block text-sm text-muted-foreground">{available ? about : "This browser cannot do this. Use Chrome or Edge."}</span>
      </span>
    </label>
  );
}

export function PrinterPanel({ widthMm, canChangeWidth }: { widthMm: 58 | 80; canChangeWidth: boolean }) {
  const device = useDevice();
  const status = usePrinterStatus();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const direct = device.method === "usb" || device.method === "serial" || device.method === "bluetooth";

  const choose = async (method: Method) => {
    await disconnect();
    setStatus({ connected: "", problem: "" });
    setMessage("");
    saveDevice({ ...device, method, auto: method === "off" ? false : device.auto, remembered: "" });
  };

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setMessage("");
    try {
      await work();
    } catch (error) {
      setMessage(error instanceof PrinterError ? error.message : "That did not work. Check that the printer is on and has paper.");
    } finally {
      setBusy(false);
    }
  };

  const connectNow = () =>
    run(async () => {
      const link = await connect(device, true);
      if (!link) return;
      saveDevice({ ...device, remembered: link.id });
      setStatus({ connected: link.name, problem: "" });
      setMessage(`Connected to ${link.name}.`);
    });

  const test = () =>
    run(async () => {
      await printTest(device, widthMm);
      setMessage(device.method === "window" ? "Sent to the print window." : "A test ticket was sent to the printer.");
    });

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>This device</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 font-semibold">How does this device print?</legend>
            {CHOICES.map((choice) => (
              <Choice key={choice.id} {...choice} chosen={device.method === choice.id} onChoose={() => void choose(choice.id)} />
            ))}
          </fieldset>

          {device.method === "serial" ? (
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Speed of the serial port
              <NativeSelect
                value={device.baud}
                onChange={(event) => saveDevice({ ...device, baud: Number(event.target.value) })}
                aria-label="Speed of the serial port"
                className="w-full max-w-xs"
              >
                {BAUDS.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate}
                  </option>
                ))}
              </NativeSelect>
              <span className="text-sm font-normal text-muted-foreground">Most printers use 9600 or 115200. It is on the printer’s self-test slip.</span>
            </label>
          ) : null}

          {device.method !== "off" ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                {direct ? (
                  <Button type="button" disabled={busy} onClick={connectNow}>
                    <Plug aria-hidden="true" />
                    {status.connected ? "Choose another printer" : "Connect the printer"}
                  </Button>
                ) : null}
                <Button type="button" variant="outline" disabled={busy} onClick={test}>
                  <Printer aria-hidden="true" />
                  Print a test ticket
                </Button>
              </div>
              <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
                <input
                  type="checkbox"
                  className="size-5 accent-primary"
                  checked={device.auto}
                  onChange={(event) => saveDevice({ ...device, auto: event.target.checked })}
                />
                Print the kitchen ticket of every accepted order on this device
              </label>
            </div>
          ) : null}

          <p role="status" className="text-sm font-semibold empty:hidden">
            {message || (direct && status.connected ? `Connected to ${status.connected}.` : "")}
          </p>
          <p role="alert" className="text-sm font-semibold text-destructive empty:hidden">
            {status.problem}
          </p>
          <p className="text-sm text-muted-foreground">
            Paper width: {widthMm} mm.{" "}
            {canChangeWidth ? (
              <>
                Change it in{" "}
                <Link href="/admin/settings" className="underline underline-offset-4">
                  Settings
                </Link>
                .
              </>
            ) : null}{" "}
            {status.last ? `Last ticket printed from here: KOT #${status.last.number}.` : ""}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Help</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <details className="rounded-lg border p-3">
            <summary className="min-h-11 cursor-pointer font-semibold">Print window with no window (Windows or Mac)</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
              <li>Install the printer on this computer and make it the default printer.</li>
              <li>Close Chrome. Windows: right-click the Chrome shortcut, choose Properties, and add a space and <code>--kiosk-printing</code> at the end of Target.</li>
              <li>Mac: in Terminal run <code>open -a &quot;Google Chrome&quot; --args --kiosk-printing</code>.</li>
              <li>Open FOOD CODE from that shortcut, sign in, choose Print window above and press Print a test ticket. It prints without asking.</li>
            </ol>
          </details>
          <details className="rounded-lg border p-3">
            <summary className="min-h-11 cursor-pointer font-semibold">USB printer on Windows does not connect</summary>
            <p className="mt-2 text-sm">
              Windows holds a USB printer with its own driver, and Chrome cannot take it from Windows. Use Print window instead. Or replace that
              printer&apos;s driver with WinUSB using the free Zadig program (ask whoever set up your computer). On Android, Mac and Linux a USB
              printer usually connects at once.
            </p>
          </details>
          <details className="rounded-lg border p-3">
            <summary className="min-h-11 cursor-pointer font-semibold">Bluetooth printer does not show up</summary>
            <p className="mt-2 text-sm">
              Switch the printer on and bring it close. Do not pair it in the phone&apos;s Bluetooth settings first: Chrome finds it itself. Only
              Bluetooth Low Energy printers work this way. An older printer that must be paired in settings may work as a Serial printer on a computer.
            </p>
          </details>
          <details className="rounded-lg border p-3">
            <summary className="min-h-11 cursor-pointer font-semibold">What prints, and when</summary>
            <p className="mt-2 text-sm">
              A kitchen ticket prints once, when an order is accepted (a counter order is accepted at once, a website order when you accept it).
              Bill-only sales never print one. If two devices are set to print, the first to take a ticket prints it and the other leaves it. The
              device must stay signed in with this website open; it checks every few seconds.
            </p>
          </details>
        </CardContent>
      </Card>
    </>
  );
}
