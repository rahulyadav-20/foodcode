import { describe, expect, it } from "vitest";

import { checklist, clock, DESCRIPTION_LIMIT, hoursText, profileDescription, replyDraft, reviewLinkFrom, reviewRequest, type Facts } from "@/lib/google";

const facts = (extra: Partial<Facts> = {}): Facts => ({
  address: "12 Park Road,\nJaipur",
  phone: "+91 98765 00000",
  hours: { open: "10:00", close: "23:30" },
  website: "https://foodcode.example",
  sections: ["Soups", "Rice", "Noodles"],
  ...extra,
});

describe("review link", () => {
  it("keeps a Google link", () => {
    expect(reviewLinkFrom(" https://g.page/r/ABC123/review ")).toEqual({ ok: true, url: "https://g.page/r/ABC123/review" });
  });

  it("builds the link from a Place ID", () => {
    expect(reviewLinkFrom("ChIJN1t_tDeuEmsRUsoyG83frY4")).toEqual({
      ok: true,
      url: "https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4",
    });
  });

  it("refuses other websites, plain http, and nonsense", () => {
    for (const bad of ["https://evil.example/review", "http://g.page/r/x", "javascript:alert(1)", "hello there", "", "ChIJ short"]) {
      expect(reviewLinkFrom(bad).ok, bad).toBe(false);
    }
    // A look-alike host must not pass.
    expect(reviewLinkFrom("https://g.page.evil.example/r/x").ok).toBe(false);
  });
});

describe("messages", () => {
  it("asks a guest for a review, with the link", () => {
    const text = reviewRequest("Asha Rao", "https://g.page/r/x/review");
    expect(text).toContain("Hi Asha,");
    expect(text).toContain("https://g.page/r/x/review");
    expect(reviewRequest("", "https://g.page/r/x/review")).toMatch(/^Hi, thank you/);
  });

  it("replies kindly, and asks an unhappy guest to call", () => {
    expect(replyDraft(5, "Ravi")).toContain("Hi Ravi,");
    expect(replyDraft(4, null)).toContain("Hello,");
    const bad = replyDraft(1, "Ravi", "+91 98765 00000");
    expect(bad).toContain("sorry");
    expect(bad).toContain("+91 98765 00000");
    expect(replyDraft(2, null, "")).toContain("Please contact us");
  });
});

describe("profile text", () => {
  it("reads times the way people say them", () => {
    expect(clock("10:00")).toBe("10:00 am");
    expect(clock("23:30")).toBe("11:30 pm");
    expect(clock("00:15")).toBe("12:15 am");
    expect(clock("12:00")).toBe("12:00 pm");
    expect(clock("")).toBe("");
    expect(hoursText({ open: "10:00", close: "23:30" })).toBe("open 10:00 am to 11:30 pm");
    expect(hoursText({ open: "00:00", close: "00:00" })).toBe("open all day");
    expect(hoursText(null)).toBe("");
  });

  it("writes a description from the real details and stays within Google's limit", () => {
    const text = profileDescription(facts());
    expect(text).toContain("Soups, Rice and Noodles");
    expect(text).toContain("12 Park Road, Jaipur");
    expect(text).toContain("open 10:00 am to 11:30 pm");
    expect(text).toContain("+91 98765 00000");
    expect(text).toContain("https://foodcode.example");
    expect(text.length).toBeLessThanOrEqual(DESCRIPTION_LIMIT);

    const long = profileDescription(facts({ address: "x".repeat(2000) }));
    expect(long.length).toBeLessThanOrEqual(DESCRIPTION_LIMIT);
  });

  it("leaves out what is missing instead of making it up", () => {
    const text = profileDescription(facts({ address: "", hours: null, sections: [], phone: "" }));
    expect(text).not.toContain("Find us at");
    expect(text).not.toContain("We are open");
    expect(text).not.toContain("Our menu has");
    expect(text).toContain("Call us to book a table.");
  });
});

describe("checklist", () => {
  it("marks what is saved, and leaves the Google-side steps for the owner", () => {
    const done = checklist(facts(), true);
    expect(done.filter((c) => c.done === true).map((c) => c.id)).toEqual(["address", "phone", "hours", "review"]);
    expect(done.filter((c) => c.done === null).length).toBe(5);

    const empty = checklist(facts({ address: "", phone: "", hours: null }), false);
    expect(empty.filter((c) => c.done === false).map((c) => c.id)).toEqual(["address", "phone", "hours", "review"]);
  });
});
