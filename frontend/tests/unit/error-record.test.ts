import { describe, expect, it } from "vitest";

import { errorRecord } from "@/lib/error-record";

describe("a recorded server error", () => {
  it("keeps where and what, without private links, numbers or addresses", () => {
    const record = errorRecord(
      new Error("No row for +91 98765 43210 (asha@gmail.com)"),
      "/order/1b4e28ba-2fa1-11d2-883f-0016d3cca427?utr=123456789012",
    );
    expect(record).toEqual({ path: "/order/:id", message: "No row for :number (:email)" });
    expect(errorRecord("x".repeat(900), "/a".repeat(300))).toEqual({
      path: "/a".repeat(100),
      message: "x".repeat(500),
    });
    expect(errorRecord(new Error("no order 1b4e28ba-2fa1-11d2-883f-0016d3cca427"), "/").message).toBe("no order :id");
  });
});
