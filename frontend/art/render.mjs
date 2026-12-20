/**
 * Makes the website's 3D pictures. Run from frontend/:
 *
 *   node art/render.mjs                    every picture
 *   node art/render.mjs icons              one set
 *   node art/render.mjs icons scooter      one picture
 *   ... --sheet=/path/sheet.png            also a page of them, to look over
 *
 * Needs Google Chrome. Nothing is loaded from the internet.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const three = path.join(path.dirname(require.resolve("three")), "..");
const assets = path.join(here, "..", "src", "assets");

const PAGE = `<!doctype html><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">
  import { draw, list } from "/art/catalog.mjs";
  window.art = { draw, list };
</script>`;

const args = process.argv.slice(2);
const sheet = args.find((arg) => arg.startsWith("--sheet="))?.slice(8);
const [set, ...only] = args.filter((arg) => !arg.startsWith("--"));

const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
const problems = [];
page.on("pageerror", (error) => problems.push(error.message));
page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
await page.route("http://art.local/**", async (route) => {
  const { pathname } = new URL(route.request().url());
  if (pathname === "/") return route.fulfill({ body: PAGE, contentType: "text/html" });
  const file = pathname.startsWith("/three/") ? path.join(three, pathname.slice(7)) : path.join(here, pathname.replace(/^\/art\//, ""));
  return route.fulfill({ body: await readFile(file), contentType: "text/javascript" });
});
await page.goto("http://art.local/");
await page.waitForFunction(() => window.art, null, { timeout: 20_000 }).catch(() => {
  throw new Error(`The art did not load: ${problems.join(" | ")}`);
});

const made = [];
for (const [group, names] of Object.entries(await page.evaluate(() => window.art.list()))) {
  if (set && group !== set) continue;
  await mkdir(path.join(assets, group), { recursive: true });
  for (const name of names) {
    if (only.length && !only.includes(name)) continue;
    const url = await page.evaluate(([g, n]) => window.art.draw(g, n), [group, name]);
    const bytes = Buffer.from(url.split(",")[1], "base64");
    await writeFile(path.join(assets, group, `${name}.webp`), bytes);
    made.push({ name, url, kb: Math.round(bytes.length / 1024) });
  }
}

if (sheet) {
  const view = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const cells = made.map((m) => `<figure><img src="${m.url}"><figcaption>${m.name} ${m.kb} KB</figcaption></figure>`).join("");
  await view.setContent(`<style>body{margin:0;padding:8px;display:flex;flex-wrap:wrap;gap:8px;background:#fff;font:13px sans-serif}
    figure{margin:0;width:190px;text-align:center;border:1px solid #ddd}img{width:100%;height:190px;object-fit:contain}
    figure:nth-child(even){background:#1b2117;color:#fff}</style>${cells}`);
  await view.screenshot({ path: sheet, fullPage: true });
}

await browser.close();
console.log(`${made.length} pictures, ${made.reduce((sum, m) => sum + m.kb, 0)} KB`);
if (problems.length) console.log("Problems:", [...new Set(problems)].slice(0, 8).join("\n"));
