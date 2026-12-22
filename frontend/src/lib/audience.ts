/*
 * Who gets an offer, and what the message says. Pure, so it can be tested.
 * Only people who agreed to offers are ever passed in here.
 */

export type Person = {
  id: string;
  name: string | null;
  phone: string;
  joined: string;
  /** Paid orders in the last 90 days. */
  orders90: number;
  ordersAll: number;
  lastOrder: string | null;
  spendPaise: number;
};

export const SEGMENTS = [
  { id: "all", label: "Everyone", about: "Everyone who agreed to offers." },
  { id: "new", label: "New", about: "Joined in the last 30 days." },
  { id: "regular", label: "Regulars", about: "3 or more paid orders in the last 90 days." },
  { id: "lapsed", label: "Not seen for a while", about: "Last order was over 30 days ago." },
  { id: "big", label: "Big spenders", about: "Spent ₹2,000 or more in all." },
] as const;

export type SegmentId = (typeof SEGMENTS)[number]["id"];

const DAY = 24 * 60 * 60 * 1000;
export const BIG_SPEND_PAISE = 200_000;

export function segmentId(value: string | undefined | null): SegmentId {
  return SEGMENTS.find((s) => s.id === value)?.id ?? "all";
}

export function inSegment(person: Person, segment: SegmentId, now = new Date()): boolean {
  switch (segment) {
    case "all":
      return true;
    case "new":
      return now.getTime() - new Date(person.joined).getTime() <= 30 * DAY;
    case "regular":
      return person.orders90 >= 3;
    case "lapsed":
      // Somebody who never ordered is not "lost": they are not in this list.
      return person.lastOrder !== null && now.getTime() - new Date(person.lastOrder).getTime() > 30 * DAY;
    case "big":
      return person.spendPaise >= BIG_SPEND_PAISE;
  }
}

export function countSegments(people: Person[], now = new Date()): Record<SegmentId, number> {
  const counts = { all: 0, new: 0, regular: 0, lapsed: 0, big: 0 } satisfies Record<SegmentId, number>;
  for (const person of people) for (const s of SEGMENTS) if (inSegment(person, s.id, now)) counts[s.id] += 1;
  return counts;
}

export type Template = { id: string; label: string; segment: SegmentId; title: string; message: string };

/** Starting points. The owner edits them before saving. {name} becomes the person's first name. */
export const TEMPLATES: readonly Template[] = [
  {
    id: "welcome",
    label: "Welcome",
    segment: "new",
    title: "Welcome",
    message: "Hi {name}, welcome to FOOD CODE! Thank you for ordering with us. Show this message on your next order and ask for a free drink.",
  },
  {
    id: "comeback",
    label: "We miss you",
    segment: "lapsed",
    title: "We miss you",
    message: "Hi {name}, we have not seen you for a while. Come back this week and get 10% off your bill. We would love to feed you again!",
  },
  {
    id: "thanks",
    label: "Thank you, regulars",
    segment: "regular",
    title: "Regulars thank you",
    message: "Hi {name}, you are one of our best guests. Thank you! Your next dessert is on us this week.",
  },
  {
    id: "weekend",
    label: "Weekend special",
    segment: "all",
    title: "Weekend special",
    message: "Hi {name}, this weekend we have a special on our best dishes. Order on our website or call us to book a table.",
  },
  {
    id: "review",
    label: "Ask for a review",
    segment: "regular",
    title: "Ask for a review",
    message: "Hi {name}, if you enjoyed your food, please take one minute to rate us on Google. It helps a small restaurant a lot. Thank you!",
  },
];

export function findTemplate(value: string | undefined | null): Template | undefined {
  return TEMPLATES.find((t) => t.id === value);
}

/** The first word of the name, or something friendly when there is none. */
export function firstName(name: string | null | undefined): string {
  const word = (name ?? "").trim().split(/\s+/)[0] ?? "";
  return word || "there";
}

/** Fills in {name}. Anything else in curly brackets is left as the owner wrote it. */
export function personalise(message: string, name: string | null | undefined): string {
  return message.replace(/\{name\}/gi, firstName(name));
}
