import { describe, expect, it } from "vitest";

import { areaText, deliveryFrom, directionsLink, distanceM, formatKm, hasArea } from "@/lib/delivery";
import { dispatch, testSender, type Message, type Outbox, type Sender } from "@/lib/notify/dispatch";
import { orderMessage, riderMessage } from "@/lib/orders/whatsapp";
import { upiFrom, upiLink } from "@/lib/payments";
import { deliverySettingsSchema, upiSettingsSchema, utrSchema, webOrderSchema } from "@/lib/validation";

describe("UPI payment request", () => {
  it("carries the exact amount, with every value encoded", () => {
    expect(upiLink({ vpa: "food@bank", name: "Food Code & Co", paise: 32050, orderNo: 1001 })).toBe(
      "upi://pay?pa=food%40bank&pn=Food%20Code%20%26%20Co&am=320.50&cu=INR&tn=Order%201001",
    );
  });

  it("is off until both the ID and the name are given", () => {
    expect(upiFrom([{ key: "upi_vpa", value: "food@bank" }])).toBeNull();
    expect(upiFrom([{ key: "upi_vpa", value: " " }, { key: "upi_payee_name", value: "Food" }])).toBeNull();
    expect(upiSettingsSchema.safeParse({ vpa: "food@bank", payee: "" }).success).toBe(false);
    expect(upiSettingsSchema.safeParse({ vpa: "not an id", payee: "Food" }).success).toBe(false);
    expect(upiSettingsSchema.safeParse({ vpa: "", payee: "" }).success).toBe(true);
  });

  it("accepts a 12-digit UTR typed with spaces, and nothing else", () => {
    const token = crypto.randomUUID();
    expect(utrSchema.parse({ token, utr: "1234 5678 9012" }).utr).toBe("123456789012");
    expect(utrSchema.safeParse({ token, utr: "12345" }).success).toBe(false);
  });
});

describe("delivery orders", () => {
  const order = {
    key: crypto.randomUUID(),
    type: "delivery",
    tableId: null,
    name: "Asha",
    phone: "9876543210",
    note: "",
    marketing: false,
    lines: [{ type: "dish", id: crypto.randomUUID(), sizeId: null, addonIds: [], qty: 1 }],
  };

  it("needs an address and where the customer is, for directions", () => {
    const bare = webOrderSchema.safeParse(order);
    expect(bare.success).toBe(false);
    expect(bare.error!.issues.map((issue) => issue.path[0])).toEqual(["address", "location"]);
    expect(webOrderSchema.safeParse({ ...order, address: "1 Test Lane", lat: 19.15, lng: 72.99 }).success).toBe(true);
    // A PIN code alone does not say where to go.
    expect(webOrderSchema.safeParse({ ...order, address: "1 Test Lane", pincode: "400708" }).success).toBe(false);
    expect(
      webOrderSchema.safeParse({ ...order, address: "1 Test Lane", pincode: "4007", lat: 19.15, lng: 72.99 }).success,
    ).toBe(false);
  });

  it("measures straight-line distance, and never rounds a far place down to the limit", () => {
    const shop = { lat: 19.1439067, lng: 72.9928111 };
    // One hundredth of a degree north is a little over 1.1 km.
    expect(distanceM(shop, { lat: shop.lat + 0.01, lng: shop.lng })).toBeCloseTo(1112, -1);
    expect(distanceM(shop, shop)).toBe(0);
    expect([formatKm(3400), formatKm(3500), formatKm(3501)]).toEqual(["3.4 km", "3.5 km", "3.6 km"]);
  });

  it("is off until a place or PIN codes are given, and reads a place as Google Maps copies it", () => {
    expect(hasArea(deliveryFrom(null))).toBe(false);
    expect(hasArea(deliveryFrom({ pincodes: ["400708"] }))).toBe(true);
    expect(areaText(deliveryFrom({ lat: 19.1, lng: 72.9, pincodes: ["400701", "400708"] }))).toBe(
      "within 3.5 km of the restaurant, or to PIN codes 400701, 400708",
    );
    expect(deliveryFrom({ charge_paise: 3000 })).toMatchObject({
      shop: null,
      pincodes: [],
      radiusKm: 3.5,
      website: true,
      whatsapp: true,
      cash: false,
      chargePaise: 3000,
    });
    expect(deliveryFrom({ lat: 19.1, lng: 72.9, radius_km: 3 })).toMatchObject({ shop: { lat: 19.1, lng: 72.9 }, radiusKm: 3 });

    const form = { location: "19.1439067, 72.9928111", pincodes: "", radius: "3.5", charge: "", minOrder: "", website: "on" };
    expect(deliverySettingsSchema.parse({ ...form, pincodes: "400701, 400708 400701" }).pincodes).toEqual(["400701", "400708"]);
    expect(deliverySettingsSchema.safeParse({ ...form, pincodes: "4007" }).success).toBe(false);
    expect(deliverySettingsSchema.parse(form).location).toEqual({ lat: 19.1439067, lng: 72.9928111 });
    expect(deliverySettingsSchema.parse({ ...form, location: " " }).location).toBeNull();
    for (const location of ["FoodCode", "19.14", "95, 72.9"]) {
      expect(deliverySettingsSchema.safeParse({ ...form, location }).success, location).toBe(false);
    }
    for (const radius of ["0", "25", "three"]) expect(deliverySettingsSchema.safeParse({ ...form, radius }).success, radius).toBe(false);
  });

  it("writes every item, the address and the payment into the WhatsApp message", () => {
    const text = orderMessage({
      orderNo: 1001,
      type: "delivery",
      table: null,
      items: [
        { quantity: 2, name: "Chicken Lollipop", options: [], linePaise: 38000 },
        { quantity: 1, name: "Veg Manchow Soup", options: ["Half"], linePaise: 5000 },
      ],
      totalPaise: 46000,
      deliveryPaise: 3000,
      customer: { name: "Asha", phone: "+919876543210" },
      delivery: { address: "1 Test Lane", directions: directionsLink({ lat: 19.15, lng: 72.99 }), cash: true },
      note: "Less spicy",
      trackingUrl: "https://example.test/order/x",
    });
    expect(text.split("\n")).toEqual([
      "FOOD CODE order #1001",
      "Delivery",
      "2 x Chicken Lollipop ₹380",
      "1 x Veg Manchow Soup (Half) ₹50",
      "Delivery charge ₹30",
      "Total ₹460",
      "Name: Asha, +919876543210",
      "Deliver to: 1 Test Lane",
      "Directions: https://www.google.com/maps/dir/?api=1&destination=19.15,72.99",
      "Payment: cash on delivery",
      "Note: Less spicy",
      "Track: https://example.test/order/x",
    ]);
  });
});

describe("the message for the delivery person", () => {
  const order = { orderNo: 1001, customer: "Asha, +919876543210", address: "1 Test Lane, 400708", directions: "https://maps.test/x" };

  it("says where to go and what to collect", () => {
    expect(riderMessage({ ...order, duePaise: 12000, cash: true }).split("\n")).toEqual([
      "FOOD CODE delivery #1001",
      "Customer: Asha, +919876543210",
      "Address: 1 Test Lane, 400708",
      "Directions: https://maps.test/x",
      "Collect ₹120 in cash.",
    ]);
    expect(riderMessage({ ...order, duePaise: 0, cash: false })).toContain("Already paid. Collect nothing.");
    expect(riderMessage({ ...order, duePaise: 12000, cash: false })).toContain("Not paid yet: ₹120.");
  });
});

describe("sending messages", () => {
  const run = async (sender: Sender, messages: Message[]) => {
    const changes: [number, string, string | null][] = [];
    const outbox: Outbox = {
      claim: async () => messages,
      update: async (id, change) => void changes.push([id, change.status, change.error]),
    };
    await dispatch(outbox, sender);
    return changes;
  };
  const message = (id: number, attempts = 1): Message => ({ id, channel: "sms", recipient: "+919876543210", body: "Hi", attempts });

  it("only writes them down in test mode", async () => {
    expect(testSender.testMode).toBe(true);
    expect(await run(testSender, [message(1)])).toEqual([[1, "sent", null]]);
  });

  it("carries on past a failure, and gives up after three tries", async () => {
    const flaky: Sender = {
      testMode: false,
      send: async ({ id }) => {
        if (id !== 3) throw new Error("No signal");
      },
    };
    expect(await run(flaky, [message(1), message(2, 3), message(3)])).toEqual([
      [1, "queued", "No signal"],
      [2, "failed", "No signal"],
      [3, "sent", null],
    ]);
  });
});
