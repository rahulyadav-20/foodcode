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
    `Total ${formatPaise(order.totalPaise)}`,
    `Track: ${order.trackingUrl}`,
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
