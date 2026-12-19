/**
 * A channel is where an order came from: its delivery app, or else how the food
 * is had. A report can be asked for some of them.
 */
import { APP_LABELS, TYPE_LABELS } from "@/lib/orders/status";

export const CHANNEL_LABELS = { ...TYPE_LABELS, ...APP_LABELS };
export type Channel = keyof typeof CHANNEL_LABELS;
export const CHANNELS = Object.keys(CHANNEL_LABELS) as Channel[];

/** From the address bar: "dine_in,swiggy". Nothing, or all of them, means all. */
export function channelsFrom(value: unknown): Channel[] {
  const asked = typeof value === "string" ? value.split(",") : [];
  const chosen = CHANNELS.filter((channel) => asked.includes(channel));
  return chosen.length === CHANNELS.length ? [] : chosen;
}

/** Adds the channel to the choice, or takes it out. */
export const toggleChannel = (chosen: Channel[], channel: Channel) =>
  channelsFrom(
    (chosen.includes(channel) ? chosen.filter((entry) => entry !== channel) : [...chosen, channel]).join(","),
  );

export const channelQuery = (chosen: Channel[]) => (chosen.length ? `&channels=${chosen.join(",")}` : "");
