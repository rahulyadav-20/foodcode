import type { Discount } from "@/lib/discount";

import type { PlateArtSpec } from "@/lib/plate-art";

/* What the public website knows about the menu. Safe to send to the browser. */

export type Extra = { id: string; name: string; pricePaise: number };

export type Dish = {
  id: string;
  name: string;
  description: string;
  diet: "veg" | "non_veg";
  tag: string | null;
  soldOut: boolean;
  /** The full plate. */
  pricePaise: number;
  /** Smaller or other sizes, cheapest first. */
  sizes: Extra[];
  addons: Extra[];
  art: PlateArtSpec | null;
  photo: string | null;
};

export type Category = { id: string; slug: string; name: string; veg: boolean; dishes: Dish[] };

export type Feast = {
  id: string;
  name: string;
  serves: string;
  includes: string[];
  pricePaise: number;
  tag: string | null;
  soldOut: boolean;
  photo: string | null;
  items: { dishId: string; quantity: number }[];
};

export type Catalog = {
  categories: Category[];
  feasts: Feast[];
  taxIncluded: boolean;
  gstPercent: number;
  discount: Discount;
};

export type SiteInfo = {
  address: string | null;
  phone: string | null;
  email: string | null;
  seatingNote: string | null;
  /** Null until the owner has saved them: unconfirmed hours are not shown. */
  hours: { open: string; close: string } | null;
};

export type Offer = { id: string; title: string; body: string };
