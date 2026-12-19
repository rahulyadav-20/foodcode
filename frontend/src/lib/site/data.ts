import "server-only";

import { connection } from "next/server";
import { cache } from "react";

import { placeTables } from "@/lib/booking/floor";
import { deliveryFrom, hasArea, type Delivery } from "@/lib/delivery";
import { hasActiveCoupons } from "@/lib/coupons";
import { discountFrom } from "@/lib/discount";
import { openAt } from "@/lib/orders/time";
import { upiFrom } from "@/lib/payments";
import type { FloorTable } from "@/lib/booking/status";
import { menuPhotoUrl } from "@/lib/menu-photos";
import { parsePlateArt } from "@/lib/plate-art";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";
import { remembered } from "./remember";
import type { Catalog, Offer, SiteInfo } from "./types";

/*
 * Everything the public pages read. Kept for a few seconds in memory (see
 * remember.ts), and forgotten by every change made in admin, so that shows at
 * once. Row level security limits it to what is public.
 */

const photo = (path: string | null) => (path ? menuPhotoUrl(path) : null);

/** Null when the menu cannot be read. */
export const getCatalog = cache(async (): Promise<Catalog | null> => {
  await connection();
  return remembered("catalog", readCatalog).catch((error: Error) => {
    console.error("The public menu could not be read:", error.message);
    return null;
  });
});

async function readCatalog(): Promise<Catalog> {
  const db = createPublicClient();
  const [menu, feasts, money] = await Promise.all([
    db
      .from("categories")
      .select(
        "id, slug, name, menu_items(id, name, description, price_paise, diet, tag, is_sold_out, art, photo_path, item_options(id, name, kind, price_paise, is_available, sort_order))",
      )
      .order("sort_order")
      .order("name")
      .order("sort_order", { referencedTable: "menu_items" }),
    db
      .from("feasts")
      .select(
        "id, name, serves, includes, price_paise, tag, is_sold_out, photo_path, feast_items(item_id, quantity, sort_order)",
      )
      .order("sort_order")
      .order("name"),
    db.from("settings").select("key, value").in("key", ["gst", "discount"]),
  ]);

  const error = menu.error ?? feasts.error ?? money.error;
  if (error || !menu.data || !feasts.data) throw new Error(error?.message ?? "No answer.");
  const setting = (key: string) => money.data?.find((row) => row.key === key)?.value;
  const tax = setting("gst") as { rate_percent?: number; prices_include_gst?: boolean } | undefined;

  return {
    taxIncluded: tax?.prices_include_gst === true,
    gstPercent: tax?.rate_percent ?? 0,
    discount: discountFrom(setting("discount")),
    categories: menu.data
      .filter((category) => category.menu_items.length > 0)
      .map((category) => ({
        id: category.id,
        slug: category.slug,
        name: category.name,
        veg: category.menu_items.every((dish) => dish.diet === "veg"),
        dishes: category.menu_items.map((dish) => {
          const extras = (kind: "size" | "addon") =>
            dish.item_options
              .filter((option) => option.kind === kind && option.is_available)
              .sort((a, b) => a.sort_order - b.sort_order || a.price_paise - b.price_paise)
              .map((option) => ({
                id: option.id,
                name: option.name,
                pricePaise: option.price_paise,
              }));
          return {
            id: dish.id,
            name: dish.name,
            description: dish.description,
            diet: dish.diet === "veg" ? ("veg" as const) : ("non_veg" as const),
            tag: dish.tag,
            soldOut: dish.is_sold_out,
            pricePaise: dish.price_paise,
            sizes: extras("size"),
            addons: extras("addon"),
            art: parsePlateArt(dish.art),
            photo: photo(dish.photo_path),
          };
        }),
      })),
    feasts: feasts.data.map((feast) => ({
      // A feast cannot be served if one of its dishes cannot.
      soldOut:
        feast.is_sold_out ||
        feast.feast_items.some((item) => {
          const dish = menu.data.flatMap((category) => category.menu_items).find((d) => d.id === item.item_id);
          return !dish || dish.is_sold_out;
        }),
      id: feast.id,
      name: feast.name,
      serves: feast.serves,
      includes: feast.includes,
      pricePaise: feast.price_paise,
      tag: feast.tag,
      photo: photo(feast.photo_path),
      items: [...feast.feast_items]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((item) => ({ dishId: item.item_id, quantity: item.quantity })),
    })),
  };
}

export const getSiteInfo = cache(async (): Promise<SiteInfo> => {
  await connection();
  return remembered("info", readSiteInfo).catch((error: Error) => {
    console.error("The restaurant details could not be read:", error.message);
    return { address: null, phone: null, email: null, seatingNote: null, hours: null };
  });
});

async function readSiteInfo(): Promise<SiteInfo> {
  const { data, error } = await createPublicClient()
    .from("settings")
    .select("key, value, updated_by");
  if (error) throw new Error(error.message);

  const row = (key: string) => data?.find((setting) => setting.key === key);
  const text = (key: string) => {
    const value = row(key)?.value;
    return typeof value === "string" && value.trim() ? value.trim() : null;
  };
  const hours = row("opening_hours");
  const value = hours?.value as { open?: string; close?: string } | null | undefined;

  return {
    address: text("address"),
    phone: text("phone"),
    email: text("email"),
    seatingNote: text("seating_note"),
    hours:
      hours?.updated_by && value?.open && value.close
        ? { open: value.open, close: value.close }
        : null,
  };
}

export const getOffers = cache(async (): Promise<Offer[]> => {
  await connection();
  return remembered("offers", readOffers).catch((error: Error) => {
    console.error("The offers could not be read:", error.message);
    return [];
  });
});

async function readOffers(): Promise<Offer[]> {
  const { data, error } = await createPublicClient()
    .from("offers")
    .select("id, title, body")
    .eq("is_active", true)
    .order("sort_order")
    .order("created_at");
  if (error) throw new Error(error.message);
  return data;
}

export const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

export type Ordering = {
  open: boolean;
  paused: boolean;
  /** Shown only once the owner has confirmed the hours. */
  opensAt: string | null;
  whatsapp: string | null;
  tables: { id: string; name: string }[];
  /** Some code could be used today, so checkout asks for one. */
  coupons: boolean;
  /** Whether the owner has set up online payment. */
  upi: boolean;
  /** Null when delivery is off. */
  delivery: Delivery | null;
  deliveryStopped: boolean;
};

/** Whether orders can be taken now. The database checks again when one is sent. */
export const getOrdering = cache(async (): Promise<Ordering> => {
  await connection();
  const { byClock, ...ordering } = await remembered("ordering", readOrdering);
  // Worked out on each visit, not remembered: it changes with the clock.
  return { ...ordering, open: openAt(byClock) };
});

/** `byClock` holds the hours, when the owner wants them to decide too. */
async function readOrdering(): Promise<Omit<Ordering, "open"> & { byClock: { open: string; close: string } | null }> {
  // Table links are private, so tables are read by the server alone.
  const db = createAdminClient();
  const [settings, tables, coupons] = await Promise.all([
    db
      .from("settings")
      .select("key, value, updated_by")
      .in("key", ["ordering_paused", "delivery_paused", "opening_hours", "whatsapp_number", "upi_vpa", "upi_payee_name", "delivery"]),
    db.from("restaurant_tables").select("id, name").eq("is_active", true).order("name"),
    hasActiveCoupons(db),
  ]);
  if (settings.error || tables.error) throw new Error("Ordering details could not be read.");
  const row = (key: string) => settings.data.find((setting) => setting.key === key);
  const hours = row("opening_hours");
  const number = row("whatsapp_number")?.value;
  const whatsapp = typeof number === "string" && number ? number : null;
  const upi = upiFrom(settings.data) !== null;
  const delivery = deliveryFrom(row("delivery")?.value);
  // Each way of ordering needs what it depends on.
  delivery.whatsapp &&= whatsapp !== null;
  delivery.website &&= upi || delivery.cash;
  const delivers = hasArea(delivery) && (delivery.website || delivery.whatsapp);
  const stopped = row("delivery_paused")?.value === true;
  // The Open and Close buttons decide, unless the owner also wants the hours to.
  const stored = hours?.value as { open: string; close: string; enforce?: boolean } | null | undefined;
  const byClock = stored?.enforce === true ? { open: stored.open, close: stored.close } : null;

  return {
    byClock,
    paused: row("ordering_paused")?.value === true,
    opensAt: hours?.updated_by ? ((hours.value as { open?: string } | null)?.open ?? null) : null,
    whatsapp,
    tables: tables.data,
    coupons,
    upi,
    delivery: delivers && !stopped ? delivery : null,
    /** Delivery exists, but the owner has stopped it for now. */
    deliveryStopped: delivers && stopped,
  };
}

export type Booking = {
  hours: { open: string; close: string } | null;
  minutes: number;
  /** The most seats at any one table. */
  maxGuests: number;
  whatsapp: string | null;
};

export const getBooking = cache(async (): Promise<Booking> => {
  await connection();
  return remembered("booking", readBooking);
});

async function readBooking(): Promise<Booking> {
  const db = createAdminClient();
  const [settings, tables] = await Promise.all([
    db.from("settings").select("key, value").in("key", ["opening_hours", "booking_minutes", "whatsapp_number"]),
    db.from("restaurant_tables").select("seats").eq("is_active", true).order("seats", { ascending: false }).limit(1),
  ]);
  if (settings.error || tables.error) throw new Error("Booking details could not be read.");
  const value = (key: string) => settings.data.find((setting) => setting.key === key)?.value;

  return {
    hours: (value("opening_hours") as { open: string; close: string } | null) ?? null,
    minutes: Number(value("booking_minutes") ?? 120),
    maxGuests: tables.data[0]?.seats ?? 0,
    whatsapp: (value("whatsapp_number") as string | null) || null,
  };
}

/** The floor plan for one time. It says only whether each table can be had. */
export async function getFloor(startsAt: string, guests: number): Promise<FloorTable[]> {
  await connection();
  const { data, error } = await createAdminClient().rpc("table_availability", {
    p_starts: startsAt,
    p_guests: guests,
  });
  if (error) throw new Error("The tables could not be checked.");
  return placeTables(data as unknown as FloorTable[]);
}
