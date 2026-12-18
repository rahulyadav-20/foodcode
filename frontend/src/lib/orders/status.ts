import type { Database } from "@/lib/supabase/database.types";

export type OrderStatus = Database["public"]["Enums"]["order_status"];
export type OrderType = Database["public"]["Enums"]["order_type"];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  payment_pending: "Waiting for payment",
  waiting: "Waiting for the restaurant",
  accepted: "Accepted",
  preparing: "Being cooked",
  ready: "Ready",
  out_for_delivery: "Out for delivery",
  completed: "Completed",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export const TYPE_LABELS: Record<OrderType, string> = {
  dine_in: "Dine-in",
  takeaway: "Takeaway",
  delivery: "Delivery",
};

export const FINAL: readonly OrderStatus[] = ["completed", "rejected", "cancelled"];
export const isFinal = (status: OrderStatus) => FINAL.includes(status);

/** The steps a customer watches their order go through. */
export function trackingSteps(type: OrderType, online: boolean): OrderStatus[] {
  return [
    online ? "payment_pending" : "waiting",
    "accepted",
    "preparing",
    "ready",
    ...(type === "delivery" ? (["out_for_delivery"] as const) : []),
    "completed",
  ];
}

/** Turns a refusal from the database into words for a person. */
export function orderError(code: string, detail?: string | null): string {
  const dish = detail || "A dish in your list";
  const messages: Record<string, string> = {
    sold_out: `${dish} has just sold out. Remove it and try again.`,
    unavailable: `${dish} is no longer on the menu as you chose it. Remove it and add it again.`,
    empty_order: "Your list is empty.",
    bad_quantity: "Check the quantities in your list.",
    ordering_paused: "Online ordering is paused for now. Please order at the counter.",
    closed: "We are closed right now, so we cannot take online orders.",
    delivery_unavailable: "Delivery and online payment are not available yet.",
    outside_delivery_area: "That PIN code is outside our delivery area.",
    contact_required: "Enter your name and phone number.",
    bad_table: "That table is not available. Choose another, or pick takeaway.",
    bad_discount: "The discount cannot be more than the bill.",
    invalid_status_change: "The order has already moved on. Check its status.",
    reason_required: "Give a reason.",
    not_paid: "Take the payment before completing this order.",
    already_paid: "This order is already paid.",
    cannot_take_payment: "Payment cannot be recorded for this order here.",
    not_allowed: "You do not have permission to do this.",
    not_found: "This order can no longer be changed. Refresh the page.",
    stock_choice_required: "Say what happens to the ingredients.",
    bad_coupon: "That coupon code cannot be used for this order.",
    coupon_min: `That coupon needs a bill of at least ₹${detail}.`,
    coupon_phone: "That coupon needs the customer's mobile number.",
    points_off: "Loyalty points are turned off.",
    not_enough_points: "That is more points than can be used.",
    phone_not_verified: "Check the customer's code first.",
    too_many_points: "Those points are worth more than the bill.",
  };
  return messages[code] ?? "Something went wrong. Please try again.";
}
