#!/usr/bin/env node
/*
 * FOOD CODE printer helper.
 *
 * Runs on one computer in the restaurant (Node.js 18 or newer). It asks the website every
 * few seconds for kitchen tickets that need printing, and sends each to a network
 * (Wi-Fi or cable) thermal printer on port 9100. Nothing else is installed.
 *
 *   node foodcode-printer.mjs --site https://your-site --key fcp_... --printer 192.168.1.50
 *
 *   --site      the website's address
 *   --key       the key made on the website's Printer screen (or set FOODCODE_KEY)
 *   --printer   the printer's address, with :port if it is not 9100
 *   --every     seconds between checks (default 3)
 *   --test      print a short test slip and stop
 *   --once      check once and stop
 *
 * Keep the window open. A ticket that could not be printed is tried again a minute later.
 */
import net from "node:net";

const args = process.argv.slice(2);
const option = (name) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};
const flag = (name) => args.includes(`--${name}`);

const site = (option("site") ?? "").replace(/\/+$/, "");
const key = option("key") ?? process.env.FOODCODE_KEY ?? "";
const [host, portText] = (option("printer") ?? "").split(":");
const port = Number(portText) || 9100;
const every = Math.max(1, Number(option("every")) || 3) * 1000;

const log = (text) => console.log(`${new Date().toLocaleTimeString()}  ${text}`);
const stop = (text) => {
  console.error(text);
  process.exit(1);
};

if (!host || (!flag("test") && (!site || !key))) {
  stop("Usage: node foodcode-printer.mjs --site https://your-site --key fcp_... --printer 192.168.1.50\n       node foodcode-printer.mjs --printer 192.168.1.50 --test");
}

/** Sends bytes to the printer and waits until they are written. */
function sendToPrinter(bytes) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    socket.setTimeout(8000, () => socket.destroy(new Error("The printer did not answer")));
    socket.on("error", reject);
    socket.on("close", resolve);
    socket.on("connect", () => socket.end(Buffer.from(bytes)));
  });
}

async function api(path, init = {}) {
  return fetch(`${site}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15000),
  });
}

async function check() {
  const asked = await api("/api/printer/jobs");
  if (asked.status === 401) stop("The website refused the key. It is wrong, or it was turned off or replaced.");
  if (asked.status === 429) return log("Too many wrong keys were tried. Waiting.");
  if (!asked.ok) return log(`The website answered ${asked.status}. Trying again soon.`);
  const { ids } = await asked.json();
  for (const id of ids) {
    const taken = await api("/api/printer/claim", { method: "POST", body: JSON.stringify({ id }) });
    // 409: another printer has it already.
    if (taken.status !== 200) continue;
    const job = await taken.json();
    try {
      await sendToPrinter(Buffer.from(job.data, "base64"));
    } catch (error) {
      // Not marked done, so it is offered again in a minute.
      log(`Could not print KOT #${job.number}: ${error.message}`);
      continue;
    }
    await api("/api/printer/done", { method: "POST", body: JSON.stringify({ id }) });
    log(`Printed KOT #${job.number}`);
  }
}

if (flag("test")) {
  const text = "FOOD CODE printer helper works\n\n\n";
  const bytes = Buffer.concat([Buffer.from([0x1b, 0x40]), Buffer.from(text, "ascii"), Buffer.from([0x1b, 0x64, 4, 0x1d, 0x56, 1])]);
  await sendToPrinter(bytes).then(
    () => log("Test slip sent."),
    (error) => stop(`Could not reach the printer at ${host}:${port}: ${error.message}`),
  );
  process.exit(0);
}

log(`Helper started. Printer ${host}:${port}. Checking ${site} every ${every / 1000} s.`);
const round = () => check().catch((error) => log(`Problem: ${error.message}. Trying again soon.`));
await round();
if (!flag("once")) setInterval(round, every);
