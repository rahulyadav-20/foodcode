import { inflateRawSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { formatStock, parseQuantity } from "@/lib/inventory";
import { toCsv, toXlsx } from "@/lib/reports/files";
import { growth, periodFor, periodRange } from "@/lib/reports/periods";
import { buildSheets, type Report, type Sheet } from "@/lib/reports/report";

describe("report periods", () => {
  it("counts whole Indian days and compares with the same stretch before", () => {
    // 1 am on the 19th in India is still the 18th in London.
    const now = new Date("2026-12-19T01:00:00+05:30");
    const week = periodRange(7, now);
    expect(week.from).toBe(new Date("2026-12-13T00:00:00+05:30").toISOString());
    expect(week.previousFrom).toBe(new Date("2026-12-06T00:00:00+05:30").toISOString());
    expect(week.previousTo).toBe(new Date("2026-12-12T01:00:00+05:30").toISOString());
    expect(periodRange(1, now).from).toBe(new Date("2026-12-19T00:00:00+05:30").toISOString());
  });

  it("offers 1, 3, 7 and 30 days, and 7 for anything else", () => {
    expect(["1d", "3d", "7d", "30d"].map((key) => periodFor(key).days)).toEqual([1, 3, 7, 30]);
    expect(periodFor("99d").days).toBe(7);
    expect(periodFor(undefined).days).toBe(7);
  });

  it("works out growth, and says nothing when there is nothing to compare", () => {
    expect(growth(150, 100)).toBe(50);
    expect(growth(50, 100)).toBe(-50);
    expect(growth(10, 0)).toBeNull();
  });
});

const report: Report = {
  sales: { orders: 2, total_paise: 30050, gst_paise: 1431, discount_paise: 0 },
  by_day: [{ day: "2026-12-19", orders: 2, total_paise: 30050 }],
  by_hour: [{ hour: 9, orders: 2, total_paise: 30050 }],
  by_type: [{ type: "dine_in", source: "pos", orders: 2, total_paise: 30050 }],
  dishes: [{ name: '=HYPERLINK("x")', quantity: 3, total_paise: 30050 }],
  not_sold: ["Egg <Rice> & more"],
  ingredients: [{ name: "Rice", unit: "kg", quantity: 1500, cost_paise: 12000, cost_missing: false }],
  wastage: [],
  purchases_paise: 0,
  expenses: [{ category: "Gas", total_paise: 5000 }],
  cancelled: { orders: 0, total_paise: 0, reasons: [] },
  prep: { orders: 0, minutes: null },
  bookings: { total: 0, came: 0, no_show: 0, cancelled: 0 },
  customers: { total: 1, returning: 0 },
  coupons: [],
  points: { earned: 0, used: 0 },
  feedback: { count: 0, average: null },
  attendance: [{ name: "Asha", shifts: 1, minutes: 90 }],
  profit: {
    sales_paise: 30050,
    gst_paise: 1431,
    ingredients_paise: 12000,
    wastage_paise: 0,
    expenses_paise: 5000,
    profit_paise: 11619,
    cost_missing: false,
  },
};

/** The files inside a zip, by name. */
function unzip(bytes: Uint8Array) {
  const data = Buffer.from(bytes);
  const files = new Map<string, string>();
  for (let at = 0; data.readUInt32LE(at) === 0x04034b50; ) {
    const size = data.readUInt32LE(at + 18);
    const nameLength = data.readUInt16LE(at + 26);
    const start = at + 30 + nameLength;
    files.set(data.toString("utf8", at + 30, at + 30 + nameLength), inflateRawSync(data.subarray(start, start + size)).toString());
    at = start + size;
  }
  return files;
}

describe("report files", () => {
  const sheets: Sheet[] = buildSheets(report);

  it("shows the same totals in every form", () => {
    const summary = sheets[0];
    expect(summary.rows.find((row) => row[0] === "Sales")).toEqual(["Sales", 30050, 2]);
    expect(summary.rows.find((row) => row[0] === "Profit")).toEqual(["Profit", 11619, null]);
    expect(toCsv(sheets)).toContain("Sales,300.5,2");
    expect(sheets.find((sheet) => sheet.name === "Ingredients used")!.rows).toEqual([["Rice", 1.5, "kg", 12000]]);
  });

  it("leaves profit out when the report has none", () => {
    const rows = buildSheets({ ...report, profit: undefined })[0].rows;
    expect(rows.some((row) => row[0] === "Profit")).toBe(false);
  });

  it("stops text from running as a formula in CSV, and quotes it", () => {
    expect(toCsv(sheets)).toContain(`"'=HYPERLINK(""x"")",3,300.5`);
  });

  it("makes a workbook with one sheet for each table, with rupees as numbers", () => {
    const files = unzip(toXlsx(sheets));
    expect([...files.keys()]).toContain("xl/workbook.xml");
    expect(files.get("xl/workbook.xml")!.match(/<sheet /g)).toHaveLength(sheets.length);
    expect(files.get("xl/worksheets/sheet1.xml")).toContain('<c r="B2" s="2"><v>300.5</v></c>');
    const dishes = files.get(`xl/worksheets/sheet${sheets.findIndex((s) => s.name === "Dishes") + 1}.xml`)!;
    expect(dishes).toContain("Egg &lt;Rice&gt; &amp; more");
  });
});

describe("stock quantities", () => {
  it("reads typed amounts and shows them in the larger unit", () => {
    expect(parseQuantity("1.5", 1000)).toBe(1500);
    expect(parseQuantity("200")).toBe(200);
    for (const bad of ["", "-1", "1,000", "1.2345", "abc"]) expect(parseQuantity(bad), bad).toBeNull();
    expect(formatStock(1500, "kg")).toBe("1.5 kg");
    expect(formatStock(12, "piece")).toBe("12 pcs");
  });
});
