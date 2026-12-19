import { afterEach, describe, expect, it, vi } from "vitest";

import { addressFrom } from "@/lib/client-address";
import { createCounter } from "@/lib/flood";

describe("the request counter", () => {
  it("allows up to the limit, then refuses until the window passes", () => {
    const allow = createCounter(60_000);
    expect([1, 2, 3, 4].map(() => allow("a", 3, 0))).toEqual([true, true, true, false]);
    expect(allow("b", 3, 0)).toBe(true);
    expect(allow("a", 3, 59_999)).toBe(false);
    expect(allow("a", 3, 60_000)).toBe(true);
  });

  it("forgets old addresses rather than growing without end", () => {
    const allow = createCounter(60_000, 2);
    allow("a", 1, 0);
    allow("b", 1, 0);
    // No room, so the oldest makes way and starts again if it returns.
    expect(allow("c", 1, 1)).toBe(true);
    expect(allow("a", 1, 2)).toBe(true);
    expect(allow("c", 1, 3)).toBe(false);
  });
});

describe("the caller's address", () => {
  afterEach(() => vi.unstubAllEnvs());
  const headers = new Headers({ "x-forwarded-for": "6.6.6.6, 1.1.1.1", "cf-connecting-ip": "2.2.2.2" });

  it("is the first forwarded one, unless a header is named", () => {
    vi.stubEnv("CLIENT_IP_HEADER", "");
    expect(addressFrom(headers)).toBe("6.6.6.6");
    vi.stubEnv("CLIENT_IP_HEADER", "cf-connecting-ip");
    expect(addressFrom(headers)).toBe("2.2.2.2");
    expect(addressFrom(new Headers())).toBe("unknown");
  });
});
