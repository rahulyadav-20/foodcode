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

/** Delivery apps whose orders staff type in by hand. */
export const APP_LABELS = { swiggy: "Swiggy", zomato: "Zomato", toing: "Toing" } as const;
export type DeliveryApp = keyof typeof APP_LABELS;
export const isApp = (value: string): value is DeliveryApp => Object.hasOwn(APP_LABELS, value);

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
    ordering_paused: "We are closed right now, so we cannot take online orders.",
    closed: "We are closed right now, so we cannot take online orders.",
    delivery_unavailable: "Delivery is not available this way right now.",
    upi_unavailable: "Online payment is not available right now.",
    cash_unavailable: "Cash on delivery is not available. Choose UPI.",
    delivery_minimum: `Delivery needs food worth at least ₹${detail}.`,
    bad_utr: "The UTR number has 12 digits.",
    utr_used: "That UTR number has already been used. Check it in your UPI app.",
    bad_amount: "Check the amount: it cannot be more than what is left.",
    app_amount_required: "Enter the order value shown in the app.",
    cannot_bill: "A stopped order has no bill.",
    outside_delivery_area: "That address is outside our delivery area.",
    location_required: "Press “Share my location” so we can deliver to you.",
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
    app_ref_required: "Enter the order number from the app.",
    app_ref_used: "That order number is already entered. Look for it on the Orders screen.",
    app_refund: "The app gives this customer's money back, not you.",
    app_bill: "The app gives this customer the bill.",
    not_yours: "Another rider has this order.",
  };
  return messages[code] ?? "Something went wrong. Please try again.";
}
