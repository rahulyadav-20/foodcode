/*
 * Helpers for the Google Business Profile page. Everything here is plain text work:
 * the restaurant's own details go in, copy for the owner to paste into Google comes out.
 * Nothing is sent to Google (their API needs an approved application and the owner's sign-in).
 */

export type ReviewLink = { ok: true; url: string } | { ok: false; message: string };

const REVIEW_HOSTS = new Set(["g.page", "search.google.com", "www.google.com", "google.com", "maps.app.goo.gl", "goo.gl"]);

/**
 * Accepts what the owner can actually copy from Google: the "ask for reviews" link
 * from their Business Profile, or a Place ID (it begins with ChIJ).
 */
export function reviewLinkFrom(input: string): ReviewLink {
  const text = input.trim();
  if (!text) return { ok: false, message: "Paste the review link or the Place ID." };

  if (/^https?:\/\//i.test(text)) {
    let url: URL;
    try {
      url = new URL(text);
    } catch {
      return { ok: false, message: "This link does not look right." };
    }
    if (url.protocol !== "https:" || !REVIEW_HOSTS.has(url.hostname.toLowerCase())) {
      return { ok: false, message: "This is not a Google link. It should begin with https://g.page or https://search.google.com." };
    }
    return { ok: true, url: url.toString() };
  }

  if (/^[A-Za-z0-9_-]{20,200}$/.test(text)) {
    return { ok: true, url: `https://search.google.com/local/writereview?placeid=${encodeURIComponent(text)}` };
  }
  return { ok: false, message: "This is not a review link or a Place ID." };
}

/** The message staff send a guest after a good meal. */
export function reviewRequest(guest: string | null | undefined, link: string): string {
  const first = (guest ?? "").trim().split(/\s+/)[0];
  return [
    `Hi${first ? ` ${first}` : ""}, thank you for eating at FOOD CODE!`,
    "If you liked it, please give us a rating on Google. It takes one minute and helps us a lot:",
    link,
  ].join("\n");
}

export type Stars = 1 | 2 | 3 | 4 | 5;

/** A polite reply to start from. The owner reads it and changes it before posting. */
export function replyDraft(stars: Stars, guest: string | null | undefined, phone?: string | null): string {
  const first = (guest ?? "").trim().split(/\s+/)[0];
  const hello = first ? `Hi ${first},` : "Hello,";
  const call = phone?.trim() ? ` Please call us on ${phone.trim()}` : " Please contact us";
  if (stars >= 5) {
    return `${hello} thank you so much for the lovely rating! We are so happy you enjoyed your meal. We hope to see you again soon. – Team FOOD CODE`;
  }
  if (stars === 4) {
    return `${hello} thank you for your kind words and 4 stars! If there is anything we can do to make your next visit even better, please tell us. – Team FOOD CODE`;
  }
  if (stars === 3) {
    return `${hello} thank you for telling us about your visit. We are sorry it was not perfect.${call} and tell us what we can improve; we would like to make it right. – Team FOOD CODE`;
  }
  return `${hello} we are very sorry that your visit did not go well. This is not how we want our guests to feel.${call} so that we can understand what happened and put it right. – Team FOOD CODE`;
}

export type Facts = {
  address: string;
  phone: string;
  hours: { open?: string; close?: string } | null;
  website: string;
  /** Names of the menu sections, such as Soups or Rice. */
  sections: string[];
};

/** "10:00" to "10:00 am", "23:30" to "11:30 pm". */
export function clock(time: string | undefined): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(time ?? "");
  if (!match) return "";
  const hour = Number(match[1]);
  const suffix = hour >= 12 ? "pm" : "am";
  return `${hour % 12 || 12}:${match[2]} ${suffix}`;
}

export function hoursText(hours: Facts["hours"]): string {
  const open = clock(hours?.open);
  const close = clock(hours?.close);
  if (!open || !close) return "";
  // The same time twice, as the settings keep it for "always open", means all day.
  return open === close ? "open all day" : `open ${open} to ${close}`;
}

/** Google allows 750 characters in the business description. */
export const DESCRIPTION_LIMIT = 750;

export function profileDescription(facts: Facts): string {
  const sections = facts.sections.slice(0, 6);
  const parts = [
    "FOOD CODE serves freshly cooked food, made to order.",
    sections.length ? `Our menu has ${list(sections)} and more.` : "",
    "Dine in, take away, or order online for pickup and delivery.",
    facts.address.trim() ? `Find us at ${oneLine(facts.address)}.` : "",
    hoursText(facts.hours) ? `We are ${hoursText(facts.hours)}.` : "",
    facts.phone.trim() ? `Call ${facts.phone.trim()} to book a table.` : "Call us to book a table.",
    facts.website ? `Order online: ${facts.website}` : "",
  ];
  const text = parts.filter(Boolean).join(" ");
  return text.length <= DESCRIPTION_LIMIT ? text : `${text.slice(0, DESCRIPTION_LIMIT - 1).trimEnd()}…`;
}

function list(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

function oneLine(text: string): string {
  return text.replace(/[,\s]*\n\s*/g, ", ").replace(/\s+/g, " ").trim().replace(/[.,]+$/, "");
}

/** done is null when only the owner can tell, by looking at their Google profile. */
export type Check = { id: string; label: string; done: boolean | null; help: string };

/** What the owner can still do. The first four are known from what is saved here. */
export function checklist(facts: Facts, reviewLinkSaved: boolean): Check[] {
  return [
    { id: "address", label: "Address is saved", done: facts.address.trim().length > 0, help: "Add it on the Website screen. Use the same words as on Google." },
    { id: "phone", label: "Phone number is saved", done: facts.phone.trim().length > 0, help: "Add it on the Website screen. Use the same number as on Google." },
    { id: "hours", label: "Opening hours are saved", done: hoursText(facts.hours) !== "", help: "Add them on the Website screen. Keep them the same on Google." },
    { id: "review", label: "Review link is saved here", done: reviewLinkSaved, help: "Paste it in the box above. Then print the QR card for the tables." },
    { id: "claim", label: "Your restaurant is claimed on Google", done: null, help: "Search your restaurant on Google Maps and press “Claim this business”." },
    { id: "photos", label: "At least 10 photos added", done: null, help: "Add dishes, the inside, the outside and the menu. Fresh photos help." },
    { id: "menu", label: "Menu and website link added", done: null, help: "In your profile, add the menu link and the website link." },
    { id: "posts", label: "One post a week", done: null, help: "Post a dish or an offer. Google shows recent posts to people who search." },
    { id: "reply", label: "Every review has a reply", done: null, help: "Use the reply helper below. Reply to bad reviews politely and fast." },
  ];
}
