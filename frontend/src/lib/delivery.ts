/** What the owner has chosen for delivery. */
export type Delivery = {
  /** Where the restaurant is. Null until the owner gives it. */
  shop: Place | null;
  /** How far from the restaurant we deliver, in a straight line. */
  radiusKm: number;
  /** PIN codes we deliver to, however far away. */
  pincodes: string[];
  chargePaise: number;
  /** The smallest food total that is delivered. */
  minPaise: number;
  /** Customers may order with "Place order", on WhatsApp, or both. */
  website: boolean;
  whatsapp: boolean;
  cash: boolean;
};

export type Place = { lat: number; lng: number };

/** Delivery needs a way to tell who is near enough: a place to measure from, or PIN codes. */
export const hasArea = (delivery: Delivery) => delivery.shop !== null || delivery.pincodes.length > 0;

/** "within 3.5 km of the restaurant, or to PIN code 400708". Needs hasArea. */
export function areaText({ shop, radiusKm, pincodes }: Delivery): string {
  return [
    shop ? `within ${radiusKm} km of the restaurant` : null,
    pincodes.length ? `to PIN ${pincodes.length === 1 ? "code" : "codes"} ${pincodes.join(", ")}` : null,
  ]
    .filter(Boolean)
    .join(", or ");
}

export const isPinCode = (value: string) => /^[1-9]\d{5}$/.test(value);

export const DEFAULT_RADIUS_KM = 3.5;

export function deliveryFrom(value: unknown): Delivery {
  const saved = (value ?? {}) as Record<string, unknown>;
  const { lat, lng } = saved;
  return {
    shop: typeof lat === "number" && typeof lng === "number" ? { lat, lng } : null,
    radiusKm: Number(saved.radius_km ?? DEFAULT_RADIUS_KM),
    pincodes: Array.isArray(saved.pincodes) ? saved.pincodes.map(String) : [],
    chargePaise: Number(saved.charge_paise ?? 0),
    minPaise: Number(saved.min_paise ?? 0),
    website: saved.website !== false,
    whatsapp: saved.whatsapp !== false,
    cash: saved.cash === true,
  };
}

/** Straight-line metres between two places. The database checks the same way. */
export function distanceM(from: Place, to: Place): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const half =
    Math.sin(rad(to.lat - from.lat) / 2) ** 2 +
    Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(rad(to.lng - from.lng) / 2) ** 2;
  return Math.round(2 * 6_371_008.8 * Math.asin(Math.sqrt(half)));
}

/** Rounded up, so a place just outside never reads as the limit itself. */
export const formatKm = (metres: number) => `${(Math.ceil(metres / 100) / 10).toFixed(1)} km`;

export const mapLink = ({ lat, lng }: Place) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
/** Opens Google Maps with the way there, from wherever the phone is. */
export const directionsLink = ({ lat, lng }: Place) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
