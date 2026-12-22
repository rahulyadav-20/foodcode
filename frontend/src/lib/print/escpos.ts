import type { Ticket } from "./ticket";

/*
 * The bytes a thermal receipt printer understands (ESC/POS). Almost every 58 mm and
 * 80 mm printer does, whatever its brand. Only plain letters are sent: most printers
 * have no Hindi or rupee sign built in, so those are turned into letters.
 */

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

/** Letters across one line: 58 mm paper holds 32, 80 mm holds 48. */
export const columnsFor = (widthMm: number) => (widthMm === 58 ? 32 : 48);

const SWAPS: Record<string, string> = { "₹": "Rs ", "–": "-", "—": "-", "‘": "'", "’": "'", "“": '"', "”": '"', "×": "x", "·": "-", "•": "-", "…": "..." };

/** Plain letters and digits only. Accents are dropped, other signs become a question mark. */
export function ascii(text: string): string {
  let out = "";
  for (const char of text.normalize("NFKD")) {
    if (/[\u0300-\u036f]/.test(char)) continue;
    if (SWAPS[char]) out += SWAPS[char];
    else if (/[\r\n\t]/.test(char)) out += " ";
    else if (char >= " " && char <= "~") out += char;
    else out += "?";
  }
  return out;
}

/** Breaks a text into lines of at most `width` letters, at spaces where it can. */
export function wrap(text: string, width: number, indent = 0): string[] {
  const room = Math.max(4, width - indent);
  const pad = " ".repeat(indent);
  const lines: string[] = [];
  let line = "";
  for (let word of ascii(text).split(/\s+/).filter(Boolean)) {
    while (word.length > room) {
      if (line) {
        lines.push(pad + line);
        line = "";
      }
      lines.push(pad + word.slice(0, room));
      word = word.slice(room);
    }
    if (!line) line = word;
    else if (line.length + 1 + word.length <= room) line += ` ${word}`;
    else {
      lines.push(pad + line);
      line = word;
    }
  }
  if (line) lines.push(pad + line);
  return lines;
}

class Out {
  private bytes: number[] = [];
  raw(...values: number[]) {
    this.bytes.push(...values);
    return this;
  }
  text(value: string) {
    for (const char of value) this.bytes.push(char.charCodeAt(0));
    return this;
  }
  line(value = "") {
    return this.text(value).raw(LF);
  }
  align(where: "left" | "center") {
    return this.raw(ESC, 0x61, where === "center" ? 1 : 0);
  }
  bold(on: boolean) {
    return this.raw(ESC, 0x45, on ? 1 : 0);
  }
  /** 0 normal, 1 tall, 0x11 tall and wide. */
  size(mode: 0 | 1 | 0x11) {
    return this.raw(GS, 0x21, mode);
  }
  done() {
    return Uint8Array.from(this.bytes);
  }
}

const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

function finish(out: Out) {
  // A few lines of paper to tear, then a partial cut (printers with no cutter ignore it).
  return out.raw(ESC, 0x64, 4).raw(GS, 0x56, 1).done();
}

/** The kitchen order ticket. */
export function kotBytes(ticket: Ticket): Uint8Array {
  const width = columnsFor(ticket.widthMm);
  const rule = "-".repeat(width);
  const out = new Out().raw(ESC, 0x40);

  out.align("center").bold(true).line("KITCHEN ORDER TICKET").size(0x11);
  for (const part of wrap(`KOT #${ticket.number}`, Math.floor(width / 2))) out.line(part);
  out.size(1);
  for (const part of wrap(ticket.where, width)) out.line(part);
  out.size(0).bold(false).line(ascii(when.format(new Date(ticket.at))));

  out.align("left").line(rule).bold(true).size(1);
  for (const item of ticket.items) {
    for (const part of wrap(`${item.qty} x ${item.name}`, width)) out.line(part);
    out.size(0).bold(false);
    if (item.options.length) for (const part of wrap(item.options.join(", "), width, 4)) out.line(part);
    out.bold(true).size(1);
  }
  out.size(0).bold(false).line(rule);

  if (ticket.allergy) {
    out.bold(true);
    for (const part of wrap(`ALLERGY: ${ticket.allergy}`.toUpperCase(), width)) out.line(part);
    out.bold(false).line();
  }
  if (ticket.note) {
    out.bold(true);
    for (const part of wrap(`NOTE: ${ticket.note}`, width)) out.line(part);
    out.bold(false).line();
  }
  if (ticket.cookMinutes) out.align("center").line(`Cooking time ${ticket.cookMinutes} min`);
  return finish(out);
}

/** A short slip to check the printer is connected and the paper width is right. */
export function testBytes(widthMm: 58 | 80, label: string): Uint8Array {
  const width = columnsFor(widthMm);
  const out = new Out().raw(ESC, 0x40).align("center").bold(true).size(1).line("FOOD CODE");
  out.size(0).bold(false).line("Printer test").line(label ? ascii(label) : "");
  out.line("-".repeat(width)).line(`Paper ${widthMm} mm, ${width} letters wide`).line("1234567890".repeat(5).slice(0, width));
  return finish(out);
}

/** Splits bytes into pieces for a printer that takes only a little at a time. */
export function chunks(bytes: Uint8Array, size: number): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += size) out.push(bytes.slice(i, i + size));
  return out;
}

/** The ticket for a printer dialog: a small page, in the same order as the slip. */
export function kotHtml(ticket: Ticket): string {
  const esc = (value: string) => value.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const items = ticket.items
    .map(
      (item) =>
        `<li><b>${item.qty} x ${esc(item.name)}</b>${item.options.length ? `<div class="o">${esc(item.options.join(", "))}</div>` : ""}</li>`,
    )
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>KOT ${esc(ticket.number)}</title>
<style>@page{size:${ticket.widthMm}mm auto;margin:0}
body{margin:0;padding:3mm;width:${ticket.widthMm}mm;box-sizing:border-box;font:14px/1.25 monospace;color:#000;background:#fff}
h1{margin:0;font-size:11px;text-align:center;text-transform:uppercase}
h2{margin:0;font-size:30px;text-align:center}
.c{text-align:center}ul{list-style:none;margin:6px 0;padding:6px 0;border-top:1px dashed #000;border-bottom:1px dashed #000}
li{font-size:16px;margin:3px 0}.o{padding-left:16px;font-size:13px}
.box{border:2px solid #000;padding:3px;margin:4px 0;font-weight:bold}</style></head>
<body><h1>Kitchen order ticket</h1><h2>KOT #${esc(ticket.number)}</h2>
<div class="c"><b>${esc(ticket.where)}</b></div><div class="c">${esc(when.format(new Date(ticket.at)))}</div>
<ul>${items}</ul>
${ticket.allergy ? `<div class="box">ALLERGY: ${esc(ticket.allergy.toUpperCase())}</div>` : ""}
${ticket.note ? `<div class="box">NOTE: ${esc(ticket.note)}</div>` : ""}
${ticket.cookMinutes ? `<div class="c">Cooking time ${ticket.cookMinutes} min</div>` : ""}
</body></html>`;
}
