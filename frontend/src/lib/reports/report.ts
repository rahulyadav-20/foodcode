/**
 * The report's tables. The screen, the Excel file and the CSV file all show
 * these, so their numbers are the same.
 */
import { UNITS, type Unit } from "@/lib/inventory";
import { TYPE_LABELS, type OrderType } from "@/lib/orders/status";

type Usage = { name: string; unit: Unit; quantity: number; cost_paise: number; cost_missing: boolean };

export type Report = {
  sales: { orders: number; total_paise: number; gst_paise: number; discount_paise: number };
  by_day: { day: string; orders: number; total_paise: number }[];
  by_hour: { hour: number; orders: number; total_paise: number }[];
  by_type: { type: OrderType; source: "web" | "pos"; orders: number; total_paise: number }[];
  dishes: { name: string; quantity: number; total_paise: number }[];
  not_sold: string[];
  ingredients: Usage[];
  wastage: Usage[];
  purchases_paise: number;
  expenses: { category: string; total_paise: number }[];
  cancelled: { orders: number; total_paise: number; reasons: { status: string; reason: string; orders: number }[] };
  prep: { orders: number; minutes: number | null };
  bookings: { total: number; came: number; no_show: number; cancelled: number };
  customers: { total: number; returning: number };
  coupons: { code: string; uses: number; total_paise: number }[];
  points: { earned: number; used: number };
  feedback: { count: number; average: number | null };
  attendance: { name: string; shifts: number; minutes: number }[];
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

const text = (header: string): Column => ({ header, type: "text" });
const money = (header: string): Column => ({ header, type: "money" });
const count = (header: string): Column => ({ header, type: "number" });

export const expenseTotal = (report: Report) => report.expenses.reduce((sum, row) => sum + row.total_paise, 0);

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
      ["Discounts given", report.sales.discount_paise, null],
      ["Ingredients used", sum(report.ingredients), null],
      ["Wasted stock", sum(report.wastage), null],
      ["Expenses", expenseTotal(report), null],
      ["Stock bought", report.purchases_paise, null],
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
  if (report.profit) {
    summary.rows.push(["Profit", report.profit.profit_paise, null]);
  }

  const hourName = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
  return [
    summary,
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
      rows: report.by_type.map((row) => [TYPE_LABELS[row.type], row.source === "web" ? "Website" : "Counter", row.orders, row.total_paise]),
    },
    {
      name: "Dishes",
      columns: [text("Dish"), count("Sold"), money("Sales before discount")],
      rows: [
        ...report.dishes.map((row): Cell[] => [row.name, row.quantity, row.total_paise]),
        ...report.not_sold.map((name): Cell[] => [name, 0, 0]),
      ],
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
}
