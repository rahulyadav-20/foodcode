import { formatPaise } from "@/lib/money";
import { TYPE_LABELS, type OrderStatus, type OrderType } from "./status";

/** A normal WhatsApp link: the person still presses Send themselves. */
export function whatsappLink(number: string, text: string): string {
  return `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

export function orderMessage(order: {
  orderNo: number;
  type: OrderType;
  table: string | null;
  items: { quantity: number; name: string; options: string[]; linePaise: number }[];
  totalPaise: number;
  discountPaise?: number;
  deliveryPaise?: number;
  /** For a delivery: where to, and how it will be paid. */
  delivery?: { address: string; directions: string | null; cash: boolean };
  customer?: { name: string; phone: string };
  note?: string;
  trackingUrl: string;
}): string {
  return [
    `FOOD CODE order #${order.orderNo}`,
    [TYPE_LABELS[order.type], order.table].filter(Boolean).join(", "),
    ...order.items.map(
      (item) =>
        `${item.quantity} x ${item.name}${item.options.length ? ` (${item.options.join(", ")})` : ""} ${formatPaise(item.linePaise)}`,
    ),
    ...(order.discountPaise ? [`Discount ${formatPaise(order.discountPaise)}`] : []),
    ...(order.deliveryPaise ? [`Delivery charge ${formatPaise(order.deliveryPaise)}`] : []),
    `Total ${formatPaise(order.totalPaise)}`,
    ...(order.customer ? [`Name: ${order.customer.name}, ${order.customer.phone}`] : []),
    ...(order.delivery
      ? [
          `Deliver to: ${order.delivery.address}`,
          ...(order.delivery.directions ? [`Directions: ${order.delivery.directions}`] : []),
          order.delivery.cash ? "Payment: cash on delivery" : "Payment: UPI",
        ]
      : []),
    ...(order.note ? [`Note: ${order.note}`] : []),
    `Track: ${order.trackingUrl}`,
  ].join("\n");
}

/** What the delivery person needs: who, where, the way there and what to collect. */
export function riderMessage(order: {
  orderNo: number;
  customer: string;
  address: string;
  directions: string | null;
  duePaise: number;
  cash: boolean;
}): string {
  return [
    `FOOD CODE delivery #${order.orderNo}`,
    ...(order.customer ? [`Customer: ${order.customer}`] : []),
    `Address: ${order.address}`,
    ...(order.directions ? [`Directions: ${order.directions}`] : []),
    order.duePaise <= 0
      ? "Already paid. Collect nothing."
      : order.cash
        ? `Collect ${formatPaise(order.duePaise)} in cash.`
        : `Not paid yet: ${formatPaise(order.duePaise)}. Ask the restaurant.`,
  ].join("\n");
}

/** The ready-made message staff send, chosen by where the order is. */
export function staffReply(status: OrderStatus, orderNo: number, reason: string | null): string {
  const about = `FOOD CODE order #${orderNo}:`;
  switch (status) {
    case "waiting":
    case "payment_pending":
      return `${about} we have your order and will confirm it shortly.`;
    case "accepted":
    case "preparing":
      return `${about} accepted. We are preparing it now.`;
    case "ready":
      return `${about} ready for you.`;
    case "out_for_delivery":
      return `${about} on its way to you.`;
    case "completed":
      return `${about} thank you. Enjoy your meal!`;
    case "rejected":
    case "cancelled":
      return `${about} sorry, we cannot serve it${reason ? ` (${reason})` : ""}.`;
  }
}
