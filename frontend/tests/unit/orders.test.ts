import { describe, expect, it } from "vitest";

import { newKey } from "@/lib/new-key";
import { orderError } from "@/lib/orders/status";
import { businessDate, startOfBusinessDay } from "@/lib/orders/time";
import { orderMessage, staffReply, whatsappLink } from "@/lib/orders/whatsapp";
import { normalisePhone } from "@/lib/phone";
import { posOrderSchema, webOrderSchema } from "@/lib/validation";

const line = { type: "dish", id: "11111111-1111-4111-8111-111111111111", sizeId: null, addonIds: [], qty: 1 };
const web = {
  key: "22222222-2222-4222-8222-222222222222",
  type: "takeaway",
  tableId: null,
  name: "Asha",
  phone: "098765 43210",
  note: "",
  marketing: false,
  lines: [line],
};

describe("order details", () => {
  it("accepts Indian mobile numbers in the usual ways of writing them", () => {
    for (const input of ["9876543210", "09876543210", "+91 98765-43210", "919876543210"]) {
      expect(normalisePhone(input), input).toBe("+919876543210");
    }
    for (const input of ["", "12345", "1234567890", "98765432101"]) expect(normalisePhone(input), input).toBeNull();
  });

  it("drops any price the browser sends", () => {
    const parsed = webOrderSchema.parse({ ...web, totalPaise: 1, lines: [{ ...line, pricePaise: 1 }] });
    expect(parsed).not.toHaveProperty("totalPaise");
    expect(parsed.lines[0]).not.toHaveProperty("pricePaise");
    expect(parsed.phone).toBe("+919876543210");
  });

  it("asks for a number on phone orders only", () => {
    const counter = { ...web, kind: "walk_in", phone: "", discount: "", paid: false };
    expect(posOrderSchema.parse(counter)).toMatchObject({ phone: null, discount: 0 });
    expect(posOrderSchema.safeParse({ ...counter, kind: "phone" }).success).toBe(false);
    expect(posOrderSchema.safeParse({ ...counter, kind: "table" }).success).toBe(false);
    expect(posOrderSchema.parse({ ...counter, discount: "12.5" }).discount).toBe(1250);
    expect(posOrderSchema.safeParse({ ...counter, discount: "-5" }).success).toBe(false);
  });

  it("asks for the app's order number and order value", () => {
    const zomato = { ...web, kind: "zomato", phone: "", discount: "", paid: false };
    expect(posOrderSchema.safeParse(zomato).success).toBe(false);
    expect(posOrderSchema.safeParse({ ...zomato, appRef: "   " }).success).toBe(false);
    expect(posOrderSchema.safeParse({ ...zomato, appRef: "6231" }).success).toBe(false);
    expect(posOrderSchema.parse({ ...zomato, kind: "toing", appRef: " 6231 ", appTotal: "325.25" })).toMatchObject({
      appRef: "6231",
      appTotal: 32525,
    });
    expect(posOrderSchema.parse({ ...zomato, appRef: "6231", appTotal: "349.5" }).appTotal).toBe(34950);
    for (const appTotal of ["0", "-5", "abc"]) {
      expect(posOrderSchema.safeParse({ ...zomato, appRef: "6231", appTotal }).success, appTotal).toBe(false);
    }
  });

  it("makes a fresh UUID each time", () => {
    const keys = new Set(Array.from({ length: 50 }, newKey));
    expect(keys.size).toBe(50);
    for (const key of keys) expect(webOrderSchema.safeParse({ ...web, key }).success).toBe(true);
  });
});

describe("WhatsApp messages", () => {
  it("carry the order, its total and the tracking link", () => {
    const text = orderMessage({
      orderNo: 1001,
      type: "dine_in",
      table: "Table 1",
      items: [{ quantity: 2, name: "Veg Manchow Soup", options: ["Half"], linePaise: 10000 }],
      totalPaise: 10000,
      trackingUrl: "https://example.test/order/abc",
    });
    expect(text.split("\n")).toEqual([
      "FOOD CODE order #1001",
      "Dine-in, Table 1",
      "2 x Veg Manchow Soup (Half) ₹100",
      "Total ₹100",
      "Track: https://example.test/order/abc",
    ]);
    const link = new URL(whatsappLink("+91 98765 43210", text));
    expect(link.pathname).toBe("/919876543210");
    expect(link.searchParams.get("text")).toBe(text);
  });

  it("give the reason when an order cannot be served", () => {
    expect(staffReply("rejected", 7, "sold out")).toContain("cannot serve it (sold out)");
    expect(staffReply("ready", 7, null)).toContain("ready for you");
  });
});

describe("messages and days", () => {
  it("names the dish that sold out, and never shows a code", () => {
    expect(orderError("sold_out", "Paneer Chilli")).toContain("Paneer Chilli has just sold out");
    expect(orderError("something_else")).toBe("Something went wrong. Please try again.");
  });

  it("counts the day until 3 in the morning, Indian time", () => {
    // 2.59 am on the 20th still belongs to the 19th.
    expect(businessDate("2026-12-19T21:29:00Z")).toBe("2026-12-19");
    expect(businessDate("2026-12-19T21:30:00Z")).toBe("2026-12-20");
    expect(startOfBusinessDay(new Date("2026-12-19T20:00:00Z"))).toBe("2026-12-18T21:30:00.000Z");
    expect(startOfBusinessDay(new Date("2026-12-19T21:30:00Z"))).toBe("2026-12-19T21:30:00.000Z");
  });
});
