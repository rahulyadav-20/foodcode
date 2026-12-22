import { describe, expect, it } from "vitest";

import { OFF, parseDevice } from "@/lib/print/device";

describe("this device's printer setting", () => {
  it("is off when nothing is saved or the text is broken", () => {
    expect(parseDevice(null)).toEqual(OFF);
    expect(parseDevice("not json")).toEqual(OFF);
    expect(parseDevice("null")).toEqual(OFF);
  });

  it("keeps a good choice", () => {
    expect(parseDevice(JSON.stringify({ method: "serial", auto: true, baud: 19200, remembered: "abc" }))).toEqual({
      method: "serial",
      auto: true,
      baud: 19200,
      remembered: "abc",
    });
  });

  it("turns an unknown way of printing into off, and never prints by itself while off", () => {
    expect(parseDevice(JSON.stringify({ method: "fax", auto: true })).method).toBe("off");
    expect(parseDevice(JSON.stringify({ method: "off", auto: true })).auto).toBe(false);
  });

  it("falls back to a speed the printers use, and shortens a long name", () => {
    const device = parseDevice(JSON.stringify({ method: "usb", baud: 1234, remembered: "x".repeat(500) }));
    expect(device.baud).toBe(9600);
    expect(device.remembered).toHaveLength(80);
  });
});
