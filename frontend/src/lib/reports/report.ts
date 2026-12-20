/**
 * The report's tables. The screen, the Excel file and the CSV file all show
 * these, so their numbers are the same.
 */
import { UNITS, type Unit } from "@/lib/inventory";
import { APP_LABELS, isApp, TYPE_LABELS, type DeliveryApp, type OrderType } from "@/lib/orders/status";
import { CHANNEL_LABELS, type Channel } from "./channels";

type Usage = { name: string; unit: Unit; quantity: number; cost_paise: number; cost_missing: boolean };

export type ChannelRow = {
  channel: Channel;
  orders: number;
  total_paise: number;
  /** What a delivery app keeps. All zero for your own orders. */
  gst_paise: number;
  commission_paise: number;
  payment_fee_paise: number;
  fee_tax_paise: number;
  tds_paise: number;
  received_paise: number;
  /** App orders whose rates were not set, so nothing is taken off them here. */
  unknown: number;
};

type Purchase = { day: string; name: string; unit: Unit; quantity: number; cost_paise: number };

export type Report = {
  /** True when only some channels were asked for. */
  filtered: boolean;
  sales: {
    orders: number;
    total_paise: number;
    gst_paise: number;
    discount_paise: number;
    app_gst_paise: number;
    app_fees_paise: number;
    received_paise: number;
  };
  channels: ChannelRow[];
  by_day: { day: string; orders: number; total_paise: number }[];
  by_hour: { hour: number; orders: number; total_paise: number }[];
  by_type: { type: OrderType; source: "web" | "pos" | DeliveryApp; orders: number; total_paise: number }[];
  dishes: { name: string; quantity: number; total_paise: number }[];
  not_sold: string[];
  ingredients: Usage[];
  wastage: Usage[];
  /** Inventory purchases. They are also one of the expenses. */
  purchases_paise: number;
  purchases_by_day: { day: string; bills: number; total_paise: number }[];
  /** What was bought on each day. Quantities are in grams, millilitres or pieces. */
  purchases: Purchase[];
  expenses: { category: string; total_paise: number }[];
  cancelled: { orders: number; total_paise: number; reasons: { status: string; reason: string; orders: number }[] };
  prep: { orders: number; minutes: number | null };
  bookings: { total: number; came: number; no_show: number; cancelled: number };
  customers: { total: number; returning: number };
  coupons: { code: string; uses: number; total_paise: number }[];
  points: { earned: number; used: number };
  feedback: { count: number; average: number | null };
  attendance: { name: string; shifts: number; minutes: number }[];
  /** Money that came in by each method, and money given back. */
  money: { cash_paise: number; upi_paise: number; refunds_paise: number };
  /** Present for the owner only. */
  profit?: {
    sales_paise: number;
    gst_paise: number;
    ingredients_paise: number;
    wastage_paise: number;
    expenses_paise: number;
    profit_paise: number;
    cost_missing: boolean;
  };
};

export type Cell = string | number | null;
/** Money cells hold paise. */
export type Column = { header: string; type: "text" | "money" | "number" };
export type Sheet = { name: string; columns: Column[]; rows: Cell[][] };

/** Where an order came from. */
const SOURCES = { web: "Website", pos: "Counter", ...APP_LABELS };

const text = (header: string): Column => ({ header, type: "text" });
const money = (header: string): Column => ({ header, type: "money" });
const count = (header: string): Column => ({ header, type: "number" });

/** For some channels alone, expenses are not taken off, so it is not the profit. */
export const profitName = (report: Report) => (report.filtered ? "Left after food and app fees" : "Profit");

export const expenseTotal = (report: Report) => report.expenses.reduce((sum, row) => sum + row.total_paise, 0);

/** Each thing bought in the period: how much, what it cost, and the price of one kg, litre or piece. */
export function purchasesByItem(report: Report) {
  const items = new Map<string, { name: string; unit: Unit; quantity: number; cost_paise: number }>();
  for (const { name, unit, quantity, cost_paise } of report.purchases) {
    const item = items.get(name) ?? { name, unit, quantity: 0, cost_paise: 0 };
    items.set(name, { name, unit, quantity: item.quantity + quantity, cost_paise: item.cost_paise + cost_paise });
  }
  return [...items.values()]
    .map((item) => ({ ...item, price_paise: Math.round((item.cost_paise / item.quantity) * UNITS[item.unit].factor) }))
    .sort((a, b) => b.cost_paise - a.cost_paise || a.name.localeCompare(b.name));
}

const sum = (rows: { cost_paise: number }[]) => rows.reduce((total, row) => total + row.cost_paise, 0);

const usageSheet = (name: string, rows: Usage[]): Sheet => ({
  name,
  columns: [text("Ingredient"), count("Quantity"), text("Unit"), money("Cost")],
  rows: rows.map((row) => [row.name, row.quantity / UNITS[row.unit].factor, UNITS[row.unit].big, row.cost_paise]),
});

export function buildSheets(report: Report): Sheet[] {
  const average = report.sales.orders ? Math.round(report.sales.total_paise / report.sales.orders) : 0;
  const summary: Sheet = {
    name: "Summary",
    columns: [text("What"), money("Amount"), count("Count")],
    rows: [
      ["Sales", report.sales.total_paise, report.sales.orders],
      ["Average bill", average, null],
      ["GST in sales", report.sales.gst_paise, null],
      ["GST kept by delivery apps", report.sales.app_gst_paise, null],
      ["Delivery app fees and TDS", report.sales.app_fees_paise, null],
      ["Sales after delivery apps", report.sales.received_paise, null],
      ["Discounts given", report.sales.discount_paise, null],
      ["Ingredients used", sum(report.ingredients), null],
      ["Wasted stock", sum(report.wastage), null],
      ["Inventory purchases", report.purchases_paise, null],
      ["Other expenses", expenseTotal(report) - report.purchases_paise, null],
      ["Expenses", expenseTotal(report), null],
      ["Received in cash", report.money.cash_paise, null],
      ["Received by UPI", report.money.upi_paise, null],
      ["Refunds given", report.money.refunds_paise, null],
      ["Rejected and cancelled orders", report.cancelled.total_paise, report.cancelled.orders],
      ["Bookings", null, report.bookings.total],
      ["Guests who came", null, report.bookings.came],
      ["No-shows", null, report.bookings.no_show],
      ["Customers", null, report.customers.total],
      ["Returning customers", null, report.customers.returning],
      ["Minutes from accepted to ready", null, report.prep.minutes],
      ["Loyalty points earned", null, report.points.earned],
      ["Loyalty points used", null, report.points.used],
      ["Feedback received", null, report.feedback.count],
      ["Average rating out of 5", null, report.feedback.average],
    ],
  };
  // These belong to the whole restaurant, not to any one channel.
  if (report.filtered) {
    const whole = ["Inventory purchases", "Other expenses", "Expenses", "Bookings", "Guests who came", "No-shows"];
    summary.rows = summary.rows.filter((row) => !whole.includes(String(row[0])));
  }
  if (report.profit) {
    summary.rows.push([profitName(report), report.profit.profit_paise, null]);
  }

  const hourName = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
  const sheets: Sheet[] = [
    summary,
    {
      name: "Sales by channel",
      columns: [text("Channel"), count("Orders"), money("Sales"), money("After delivery apps")],
      rows: report.channels.map((row) => [CHANNEL_LABELS[row.channel], row.orders, row.total_paise, row.received_paise]),
    },
    {
      name: "Delivery apps",
      columns: [
        text("App"),
        count("Orders"),
        money("Order value"),
        money("GST"),
        money("Commission"),
        money("Payment fee"),
        money("GST on fees"),
        money("TDS"),
        money("You get"),
        count("Orders without rates"),
      ],
      rows: report.channels
        .filter((row) => isApp(row.channel))
        .map((row) => [
          CHANNEL_LABELS[row.channel],
          row.orders,
          row.total_paise,
          row.gst_paise,
          row.commission_paise,
          row.payment_fee_paise,
          row.fee_tax_paise,
          row.tds_paise,
          row.received_paise,
          row.unknown,
        ]),
    },
    {
      name: "Sales by day",
      columns: [text("Day"), count("Orders"), money("Sales")],
      rows: report.by_day.map((row) => [row.day, row.orders, row.total_paise]),
    },
    {
      name: "Sales by hour",
      columns: [text("Hour"), count("Orders"), money("Sales")],
      rows: report.by_hour.map((row) => [hourName(row.hour), row.orders, row.total_paise]),
    },
    {
      name: "Sales by order type",
      columns: [text("Type"), text("Taken on"), count("Orders"), money("Sales")],
      rows: report.by_type.map((row) => [
        isApp(row.source) ? "Delivery app" : TYPE_LABELS[row.type],
        SOURCES[row.source],
        row.orders,
        row.total_paise,
      ]),
    },
    {
      name: "Dishes",
      columns: [text("Dish"), count("Sold"), money("Sales before discount")],
      rows: [
        ...report.dishes.map((row): Cell[] => [row.name, row.quantity, row.total_paise]),
        ...report.not_sold.map((name): Cell[] => [name, 0, 0]),
      ],
    },
    {
      name: "Purchases by day",
      columns: [text("Day"), count("Bills"), money("Bought for")],
      rows: report.purchases_by_day.map((row) => [row.day, row.bills, row.total_paise]),
    },
    {
      name: "Purchases by item",
      columns: [text("Item"), count("Quantity"), text("Unit"), money("Bought for"), money("Price of one")],
      rows: purchasesByItem(report).map((row) => [row.name, row.quantity / UNITS[row.unit].factor, UNITS[row.unit].big, row.cost_paise, row.price_paise]),
    },
    {
      name: "Purchases in detail",
      columns: [text("Day"), text("Item"), count("Quantity"), text("Unit"), money("Bought for")],
      rows: report.purchases.map((row) => [row.day, row.name, row.quantity / UNITS[row.unit].factor, UNITS[row.unit].big, row.cost_paise]),
    },
    usageSheet("Ingredients used", report.ingredients),
    usageSheet("Wastage", report.wastage),
    {
      name: "Expenses",
      columns: [text("Category"), money("Amount")],
      rows: report.expenses.map((row) => [row.category, row.total_paise]),
    },
    {
      name: "Cancellations",
      columns: [text("Status"), text("Reason"), count("Orders")],
      rows: report.cancelled.reasons.map((row) => [row.status === "rejected" ? "Rejected" : "Cancelled", row.reason, row.orders]),
    },
    {
      name: "Coupons",
      columns: [text("Code"), count("Uses"), money("Taken off")],
      rows: report.coupons.map((row) => [row.code, row.uses, row.total_paise]),
    },
    {
      name: "Attendance",
      columns: [text("Staff"), count("Shifts"), count("Hours")],
      rows: report.attendance.map((row) => [row.name, row.shifts, Math.round((row.minutes / 60) * 100) / 100]),
    },
  ];
  return report.filtered ? sheets.filter((sheet) => !/^(Expenses|Attendance|Purchases )/.test(sheet.name)) : sheets;
}
