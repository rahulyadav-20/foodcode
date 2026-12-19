"use server";

import { z } from "zod";

import { directionsLink } from "@/lib/delivery";
import { sendWaitingMessages } from "@/lib/notify/send";
import { orderError } from "@/lib/orders/status";
import { orderMessage, whatsappLink } from "@/lib/orders/whatsapp";
import { withinRateLimit } from "@/lib/rate-limit";
import { clientIp, requestOrigin } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { webOrderSchema } from "@/lib/validation";
import { orderQueueFull } from "@/lib/web-queue";

export type PlaceResult =
  | { ok: true; token: string; orderNo: number; whatsapp: string | null }
  | { ok: false; message: string; fieldErrors?: Record<string, string[] | undefined> };

const refuse = (message: string): PlaceResult => ({ ok: false, message });

/**
 * A website order. Only what was chosen is read from the browser: the database
 * works out every price.
 */
export async function placeOrder(input: unknown): Promise<PlaceResult> {
  const parsed = webOrderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the marked fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }
  const order = parsed.data;

  const allowed =
    (await withinRateLimit(`checkout:ip:${await clientIp()}`, 20, 600)) &&
    (await withinRateLimit(`checkout:phone:${order.phone}`, 8, 600));
  if (!allowed) return refuse("Too many orders in a short time. Please wait a few minutes.");
  const full = await orderQueueFull(order.phone, order.key);
  if (full) return refuse(full);

  // Only a delivery is ordered on WhatsApp.
  const viaWhatsapp = order.type === "delivery" && order.whatsapp;
  const db = createAdminClient();
  let tableCode: string | null = null;
  if (order.type === "dine_in") {
    const table = await db.from("restaurant_tables").select("code").eq("id", order.tableId ?? "").maybeSingle();
    if (!table.data) return refuse(orderError("bad_table"));
    tableCode = table.data.code;
  }

  const { data, error } = await db.rpc("place_order", {
    p_order: {
      idempotency_key: order.key,
      type: order.type,
      table_code: tableCode,
      name: order.name,
      phone: order.phone,
      note: order.note,
      marketing_ok: order.marketing,
      coupon: order.coupon,
      payment_method: order.payment,
      whatsapp: viaWhatsapp,
      ...(order.type === "delivery"
        ? { address: order.address, pincode: order.pincode, lat: order.lat, lng: order.lng }
        : {}),
    },
    p_lines: order.lines,
  });
  if (error) {
    if (error.code !== "P0001") console.error("Order could not be placed:", error.message);
    return refuse(orderError(error.message, error.details));
  }
  const placed = data as { id: string; order_no: number; token: string; total_paise: number };
  sendWaitingMessages();

  const number = viaWhatsapp
    ? (await db.from("settings").select("value").eq("key", "whatsapp_number").maybeSingle()).data?.value
    : null;
  let whatsapp: string | null = null;
  if (typeof number === "string" && number) {
    const saved = await db
      .from("orders")
      .select("type, table_name, total_paise, discount_paise, delivery_paise, payment_method, order_items(name, options, quantity, line_paise, sort_order)")
      .eq("id", placed.id)
      .order("sort_order", { referencedTable: "order_items" })
      .single();
    if (saved.data) {
      whatsapp = whatsappLink(
        number,
        orderMessage({
          orderNo: placed.order_no,
          type: saved.data.type,
          table: saved.data.table_name,
          items: saved.data.order_items.map((item) => ({ ...item, linePaise: item.line_paise })),
          totalPaise: saved.data.total_paise,
          discountPaise: saved.data.discount_paise,
          deliveryPaise: saved.data.delivery_paise,
          customer: { name: order.name, phone: order.phone },
          delivery:
            saved.data.type === "delivery"
              ? {
                  address: [order.address, order.pincode].filter(Boolean).join(", "),
                  directions:
                    order.lat !== null && order.lng !== null ? directionsLink({ lat: order.lat, lng: order.lng }) : null,
                  cash: saved.data.payment_method === "shop",
                }
              : undefined,
          note: order.note,
          trackingUrl: `${await requestOrigin()}/order/${placed.token}`,
        }),
      );
    }
  }
  return { ok: true, token: placed.token, orderNo: placed.order_no, whatsapp };
}

/**
 * What a code would take off, shown before ordering. It never says whether a
 * number has used it before; the order itself checks that.
 */
export async function previewCoupon(code: string, subtotalPaise: number) {
  if (!(await withinRateLimit(`coupon:ip:${await clientIp()}`, 20, 600))) {
    return { ok: false as const, message: "Too many tries. Please wait a few minutes." };
  }
  const { data, error } = await createAdminClient().rpc("coupon_discount", {
    p_code: String(code).slice(0, 20),
    p_subtotal: Math.max(0, Math.trunc(Number(subtotalPaise) || 0)),
    p_phone: null as unknown as string,
    p_check_phone: false,
  });
  if (error) return { ok: false as const, message: orderError(error.message, error.details) };
  return { ok: true as const, offPaise: data };
}
