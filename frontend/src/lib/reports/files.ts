/**
 * Writes the report tables as an Excel (.xlsx) or CSV file. An .xlsx file is a
 * zip of a few XML files, so no library is needed.
 */
import { crc32, deflateRawSync } from "node:zlib";

import type { Cell, Column, Sheet } from "./report";

/** Paise are written as rupees. */
const value = (cell: Cell, column: Column) => (column.type === "money" && typeof cell === "number" ? cell / 100 : cell);
const heading = (column: Column) => (column.type === "money" ? `${column.header} (₹)` : column.header);

function csvField(cell: Cell): string {
  if (cell === null) return "";
  let text = String(cell);
  // A spreadsheet must not run text that looks like a formula.
  if (typeof cell === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(sheets: Sheet[]): string {
  const lines = sheets.flatMap((sheet) => [
    csvField(sheet.name),
    sheet.columns.map((column) => csvField(heading(column))).join(","),
    ...sheet.rows.map((row) => row.map((cell, i) => csvField(value(cell, sheet.columns[i]))).join(",")),
    "",
  ]);
  // The first character tells Excel the file is UTF-8.
  return `\uFEFF${lines.join("\r\n")}`;
}

const xml = (text: string) =>
  text
    // Characters that XML cannot hold at all.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006/relationships";
const TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml";

const letters = (index: number): string =>
  index < 26 ? String.fromCharCode(65 + index) : letters(Math.floor(index / 26) - 1) + letters(index % 26);

/** Styles: 1 is a bold heading, 2 is money with two decimals. */
const STYLES = `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function worksheet(sheet: Sheet): string {
  const cell = (content: Cell, row: number, column: number, style: number) => {
    const at = `r="${letters(column)}${row}"`;
    if (content === null) return "";
    if (typeof content === "number") return `<c ${at} s="${style}"><v>${content}</v></c>`;
    return `<c ${at} s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(content)}</t></is></c>`;
  };
  const rows = [
    sheet.columns.map((column, i) => cell(heading(column), 1, i, 1)),
    ...sheet.rows.map((row, r) =>
      row.map((content, i) => cell(value(content, sheet.columns[i]), r + 2, i, sheet.columns[i].type === "money" ? 2 : 0)),
    ),
  ];
  const widths = sheet.columns.map((_, i) => `<col min="${i + 1}" max="${i + 1}" width="${i === 0 ? 32 : 18}" customWidth="1"/>`);
  return `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.join("")}</cols><sheetData>${rows
    .map((cells, i) => `<row r="${i + 1}">${cells.join("")}</row>`)
    .join("")}</sheetData></worksheet>`;
}

/** A zip holding these files. */
function zip(files: [name: string, content: string][]): Uint8Array<ArrayBuffer> {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of files) {
    const path = Buffer.from(name);
    const raw = Buffer.from(content);
    const packed = deflateRawSync(raw);
    // Version, flags (UTF-8 names), deflate, a fixed date of 1 January 2026.
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0);
    shared.writeUInt16LE(0x0800, 2);
    shared.writeUInt16LE(8, 4);
    shared.writeUInt16LE(0, 6);
    shared.writeUInt16LE(((2026 - 1980) << 9) | (1 << 5) | 1, 8);
    shared.writeUInt32LE(crc32(raw), 10);
    shared.writeUInt32LE(packed.length, 14);
    shared.writeUInt32LE(raw.length, 18);
    shared.writeUInt16LE(path.length, 22);

    const local = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), shared, path, packed]);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    shared.copy(entry, 6);
    entry.writeUInt32LE(offset, 42);
    directory.push(Buffer.concat([entry, path]));
    parts.push(local);
    offset += local.length;
  }
  const index = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...parts, index, end]));
}

export function toXlsx(sheets: Sheet[]): Uint8Array<ArrayBuffer> {
  const names = sheets.map((sheet) => xml(sheet.name.replace(/[[\]:*?/\\]/g, " ").slice(0, 31)));
  const each = <T>(make: (n: number, i: number) => T) => sheets.map((_, i) => make(i + 1, i));
  return zip([
    [
      "[Content_Types].xml",
      `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/>${each(
        (n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${TYPE}.worksheet+xml"/>`,
      ).join("")}</Types>`,
    ],
    [
      "_rels/.rels",
      `${HEAD}<Relationships xmlns="${PACKAGE}"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${OFFICE}"><sheets>${each(
        (n, i) => `<sheet name="${names[i]}" sheetId="${n}" r:id="rId${n}"/>`,
      ).join("")}</sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `${HEAD}<Relationships xmlns="${PACKAGE}">${each(
        (n) => `<Relationship Id="rId${n}" Type="${OFFICE}/worksheet" Target="worksheets/sheet${n}.xml"/>`,
      ).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${OFFICE}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ["xl/styles.xml", STYLES],
    ...each((n, i): [string, string] => [`xl/worksheets/sheet${n}.xml`, worksheet(sheets[i])]),
  ]);
}
