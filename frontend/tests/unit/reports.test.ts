import { inflateRawSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { formatStock, parseQuantity } from "@/lib/inventory";
import { toCsv, toXlsx } from "@/lib/reports/files";
import { growth, periodFor, periodRange } from "@/lib/reports/periods";
import { buildSheets, type Report, type Sheet } from "@/lib/reports/report";

describe("report periods", () => {
  it("counts whole restaurant days and compares with the same stretch before", () => {
    // 1 am on the 19th in India is still the 18th's evening.
    const now = new Date("2026-12-19T01:00:00+05:30");
    const week = periodRange(7, now);
    expect(week.from).toBe(new Date("2026-12-12T03:00:00+05:30").toISOString());
    expect(week.previousFrom).toBe(new Date("2026-12-05T03:00:00+05:30").toISOString());
    expect(week.previousTo).toBe(new Date("2026-12-12T01:00:00+05:30").toISOString());
    expect(periodRange(1, now).from).toBe(new Date("2026-12-18T03:00:00+05:30").toISOString());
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
  filtered: false,
  sales: {
    orders: 2,
    total_paise: 30050,
    gst_paise: 1431,
    discount_paise: 0,
    app_gst_paise: 0,
    app_fees_paise: 0,
    received_paise: 30050,
  },
  channels: [
    {
      channel: "dine_in",
      orders: 2,
      total_paise: 30050,
      gst_paise: 0,
      commission_paise: 0,
      payment_fee_paise: 0,
      fee_tax_paise: 0,
      tds_paise: 0,
      received_paise: 30050,
      unknown: 0,
    },
  ],
  by_day: [{ day: "2026-12-19", orders: 2, total_paise: 30050 }],
  by_hour: [{ hour: 9, orders: 2, total_paise: 30050 }],
  by_type: [{ type: "dine_in", source: "pos", orders: 2, total_paise: 30050 }],
  dishes: [{ name: '=HYPERLINK("x")', quantity: 3, total_paise: 30050 }],
  not_sold: ["Egg <Rice> & more"],
  ingredients: [{ name: "Rice", unit: "kg", quantity: 1500, cost_paise: 12000, cost_missing: false }],
  wastage: [],
  purchases_paise: 9000,
  purchases_by_day: [
    { day: "2026-12-18", bills: 0, total_paise: 0 },
    { day: "2026-12-19", bills: 2, total_paise: 9000 },
  ],
  purchases: [
    { day: "2026-12-19", name: "Rice", unit: "kg", quantity: 2000, cost_paise: 6000 },
    { day: "2026-12-18", name: "Rice", unit: "kg", quantity: 1000, cost_paise: 3600 },
    { day: "2026-12-19", name: "Egg", unit: "piece", quantity: 12, cost_paise: 8400 },
  ],
  expenses: [
    { category: "Inventory purchases", total_paise: 9000 },
    { category: "Gas", total_paise: 5000 },
  ],
  cancelled: { orders: 0, total_paise: 0, reasons: [] },
  prep: { orders: 0, minutes: null },
  bookings: { total: 0, came: 0, no_show: 0, cancelled: 0 },
  customers: { total: 1, returning: 0 },
  coupons: [],
  points: { earned: 0, used: 0 },
  feedback: { count: 0, average: null },
  attendance: [{ name: "Asha", shifts: 1, minutes: 90 }],
  money: { cash_paise: 20050, upi_paise: 10000, refunds_paise: 0 },
  profit: {
    sales_paise: 30050,
    gst_paise: 1431,
    ingredients_paise: 12000,
    wastage_paise: 0,
    expenses_paise: 14000,
    profit_paise: 14619,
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
    expect(summary.rows.find((row) => row[0] === "Profit")).toEqual(["Profit", 14619, null]);
    expect(toCsv(sheets)).toContain("Sales,300.5,2");
    expect(sheets.find((sheet) => sheet.name === "Ingredients used")!.rows).toEqual([["Rice", 1.5, "kg", 12000]]);
  });

  it("counts inventory purchases among the expenses, and adds them up by item", () => {
    const amount = (name: string) => sheets[0].rows.find((row) => row[0] === name)![1];
    expect([amount("Inventory purchases"), amount("Other expenses"), amount("Expenses")]).toEqual([9000, 5000, 14000]);
    // Dearest first: 3 kg of rice at 32 rupees a kilo, after 12 eggs at 7 rupees each.
    expect(sheets.find((sheet) => sheet.name === "Purchases by item")!.rows).toEqual([
      ["Rice", 3, "kg", 9600, 3200],
      ["Egg", 12, "pcs", 8400, 700],
    ]);
    expect(sheets.find((sheet) => sheet.name === "Purchases by day")!.rows[1]).toEqual(["2026-12-19", 2, 9000]);
  });

  it("names delivery app sales apart from counter and website ones", () => {
    const by_type = (["web", "pos", "swiggy", "zomato", "toing"] as const).map((source) => ({
      type: "takeaway" as const,
      source,
      orders: 1,
      total_paise: 100,
    }));
    const sheet = buildSheets({ ...report, by_type }).find((entry) => entry.name === "Sales by order type")!;
    expect(sheet.rows.map((row) => row[1])).toEqual(["Website", "Counter", "Swiggy", "Zomato", "Toing"]);
    expect(sheet.rows.map((row) => row[0])).toEqual(["Takeaway", "Takeaway", "Delivery app", "Delivery app", "Delivery app"]);
  });

  it("shows what each app keeps, and leaves the restaurant's own costs out of a choice of channels", () => {
    const swiggy = {
      channel: "swiggy" as const,
      orders: 1,
      total_paise: 37590,
      gst_paise: 1790,
      commission_paise: 9773,
      payment_fee_paise: 0,
      fee_tax_paise: 1759,
      tds_paise: 36,
      received_paise: 24232,
      unknown: 0,
    };
    const all = buildSheets({ ...report, channels: [...report.channels, swiggy] });
    expect(all.find((sheet) => sheet.name === "Delivery apps")!.rows).toEqual([
      ["Swiggy", 1, 37590, 1790, 9773, 0, 1759, 36, 24232, 0],
    ]);
    expect(all.find((sheet) => sheet.name === "Sales by channel")!.rows).toEqual([
      ["Dine-in", 2, 30050, 30050],
      ["Swiggy", 1, 37590, 24232],
    ]);

    const some = buildSheets({ ...report, filtered: true, channels: [swiggy] });
    expect(some.map((sheet) => sheet.name)).not.toContain("Expenses");
    expect(some.map((sheet) => sheet.name).filter((name) => name.startsWith("Purchases "))).toEqual([]);
    expect(some.map((sheet) => sheet.name)).not.toContain("Attendance");
    const names = some[0].rows.map((row) => row[0]);
    expect(names).not.toContain("Expenses");
    expect(names).not.toContain("Profit");
    expect(names).toContain("Left after food and app fees");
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
