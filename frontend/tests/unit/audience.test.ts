import { describe, expect, it } from "vitest";

import { countSegments, findTemplate, firstName, inSegment, personalise, segmentId, TEMPLATES, type Person } from "@/lib/audience";

const NOW = new Date("2026-12-22T10:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

const person = (extra: Partial<Person> = {}): Person => ({
  id: "1",
  name: "Asha Rao",
  phone: "+919876500001",
  joined: daysAgo(200),
  orders90: 0,
  ordersAll: 0,
  lastOrder: null,
  spendPaise: 0,
  ...extra,
});

describe("segments", () => {
  it("everyone is in the everyone group", () => {
    expect(inSegment(person(), "all", NOW)).toBe(true);
  });

  it("new means joined in the last 30 days", () => {
    expect(inSegment(person({ joined: daysAgo(5) }), "new", NOW)).toBe(true);
    expect(inSegment(person({ joined: daysAgo(31) }), "new", NOW)).toBe(false);
  });

  it("regulars have 3 or more paid orders in 90 days", () => {
    expect(inSegment(person({ orders90: 3 }), "regular", NOW)).toBe(true);
    expect(inSegment(person({ orders90: 2 }), "regular", NOW)).toBe(false);
  });

  it("not seen for a while: ordered once, but not in the last 30 days", () => {
    expect(inSegment(person({ lastOrder: daysAgo(45) }), "lapsed", NOW)).toBe(true);
    expect(inSegment(person({ lastOrder: daysAgo(10) }), "lapsed", NOW)).toBe(false);
    // Never ordered: nothing to come back to.
    expect(inSegment(person({ lastOrder: null }), "lapsed", NOW)).toBe(false);
  });

  it("big spenders have spent Rs 2,000 or more", () => {
    expect(inSegment(person({ spendPaise: 200_000 }), "big", NOW)).toBe(true);
    expect(inSegment(person({ spendPaise: 199_900 }), "big", NOW)).toBe(false);
  });

  it("counts every group in one go", () => {
    const people = [
      person({ id: "a", joined: daysAgo(2) }),
      person({ id: "b", orders90: 4, lastOrder: daysAgo(3), spendPaise: 500_000 }),
      person({ id: "c", orders90: 0, lastOrder: daysAgo(60) }),
    ];
    expect(countSegments(people, NOW)).toEqual({ all: 3, new: 1, regular: 1, lapsed: 1, big: 1 });
  });

  it("an unknown group name means everyone", () => {
    expect(segmentId("lapsed")).toBe("lapsed");
    expect(segmentId("nonsense")).toBe("all");
    expect(segmentId(undefined)).toBe("all");
  });
});

describe("messages", () => {
  it("uses the first name, or 'there' when there is no name", () => {
    expect(firstName("Asha Rao")).toBe("Asha");
    expect(firstName("  Ravi ")).toBe("Ravi");
    expect(firstName(null)).toBe("there");
    expect(firstName("   ")).toBe("there");
  });

  it("fills in {name} everywhere and leaves other words alone", () => {
    expect(personalise("Hi {name}! {name}, come back {soon}.", "Asha Rao")).toBe("Hi Asha! Asha, come back {soon}.");
    expect(personalise("Hi {NAME}", null)).toBe("Hi there");
  });

  it("every ready-made message fits the limits and points at a real group", () => {
    const ids = new Set<string>();
    for (const t of TEMPLATES) {
      expect(ids.has(t.id)).toBe(false);
      ids.add(t.id);
      expect(t.title.length).toBeLessThanOrEqual(80);
      expect(t.message.length).toBeLessThanOrEqual(600);
      expect(t.message).toContain("{name}");
      expect(segmentId(t.segment)).toBe(t.segment);
      expect(findTemplate(t.id)).toBe(t);
    }
    expect(findTemplate("nope")).toBeUndefined();
  });
});
