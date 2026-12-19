import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { AutoRefresh } from "@/components/site/auto-refresh";
import { FeedbackForm } from "@/components/site/feedback-form";
import { PageLoading } from "@/components/site/loading";
import { PayPanel } from "@/components/site/pay-panel";
import { WaitTime } from "@/components/site/wait-time";
import { formatPaise } from "@/lib/money";
import { orderByToken, upiRequest } from "@/lib/orders/load";
import { isFinal, STATUS_LABELS, trackingSteps, TYPE_LABELS } from "@/lib/orders/status";
import { cookingLeft, readyIn } from "@/lib/orders/time";
import { getSiteInfo } from "@/lib/site/data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Your order",
  robots: { index: false, follow: false },
  // The link is private: do not send it to sites linked from this page.
  referrer: "no-referrer",
};

async function Order({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!z.uuid().safeParse(token).success) notFound();
  const [order, info] = await Promise.all([orderByToken(token), getSiteInfo()]);
  if (!order) notFound();

  const stopped = order.status === "rejected" || order.status === "cancelled";
  const steps = trackingSteps(order.type, order.payment_method === "upi");
  const reached = steps.indexOf(order.status);
  const unpaid = order.payment_status !== "paid";
  const online = order.payment_method === "upi" && unpaid && !isFinal(order.status);
  const upi = online ? await upiRequest(order.order_no, order.duePaise) : null;
  const cooking =
    order.status === "accepted"
      ? `Cooking takes about ${order.cook_minutes} minutes.`
      : order.status === "preparing" && order.cooking_started_at
        ? readyIn(order.cooking_started_at, order.cook_minutes)
        : null;
  const left =
    order.status === "preparing" && order.cooking_started_at
      ? cookingLeft(order.cooking_started_at, order.cook_minutes)
      : null;

  return (
    <div className="flex flex-col gap-4">
      {isFinal(order.status) ? null : <AutoRefresh seconds={5} />}
      <header className="rounded-3xl bg-ink p-6 text-center text-white">
        <p className="text-sm font-bold tracking-[0.3em] text-leaf uppercase">Order #{order.order_no}</p>
        <h1 aria-live="polite" className="mt-1 font-display text-3xl font-bold uppercase sm:text-5xl">
          {STATUS_LABELS[order.status]}
        </h1>
        <p className="mt-2 text-white/80">{[TYPE_LABELS[order.type], order.table_name].filter(Boolean).join(" · ")}</p>
        {cooking ? (
          <>
            <WaitTime key={left} minutes={order.cook_minutes} left={left} />
            <p className="mt-2 text-lg font-bold text-gold">{cooking}</p>
          </>
        ) : null}
        {order.status === "waiting" ? (
          <p className="mt-2 text-white/80">Your waiting time shows here once the restaurant accepts.</p>
        ) : null}
        {stopped && order.reason ? <p className="mt-2 font-semibold text-gold">Reason: {order.reason}</p> : null}
      </header>

      {upi ? <PayPanel token={token} duePaise={order.duePaise} utrEnding={order.utrEnding} upi={upi} /> : null}
      {online && !upi ? (
        <p role="status" className="rounded-3xl bg-white p-4 text-center font-bold">
          We will send you the payment details on WhatsApp.
        </p>
      ) : null}

      {stopped ? null : (
        <ol aria-label="Progress" className="rounded-3xl bg-white p-4 sm:p-6">
          {steps.map((step, i) => {
            const done = i < reached || order.status === "completed";
            const current = i === reached && order.status !== "completed";
            return (
              <li key={step} aria-current={current ? "step" : undefined} className="flex gap-3 pb-4 last:pb-0">
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-full border-2 border-ink/20",
                    done && "border-leaf bg-leaf",
                    current && "animate-pulse border-leaf bg-leaf/30 motion-reduce:animate-none",
                  )}
                >
                  {done ? <Check className="size-4" /> : null}
                </span>
                <span className={cn("pt-1", current ? "font-bold" : !done && "text-ink/60")}>
                  {step === "waiting" && !current ? "Received" : STATUS_LABELS[step]}
                  <span className="sr-only">{done ? ", done" : current ? ", now" : ", to come"}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <section aria-label="What you ordered" className="rounded-3xl bg-white p-4 sm:p-6">
        <ul className="divide-y divide-ink/10">
          {order.order_items.map((item) => (
            <li key={item.id} className="flex justify-between gap-3 py-2">
              <span className="min-w-0">
                {item.quantity} × {item.name}
                {item.options.length ? <span className="block text-sm text-ink/70">{item.options.join(", ")}</span> : null}
              </span>
              <span className="shrink-0 font-bold tabular-nums">{formatPaise(item.line_paise)}</span>
            </li>
          ))}
        </ul>
        {order.delivery_paise ? (
          <p className="flex justify-between gap-3 border-t border-ink/10 py-2">
            <span>Delivery charge</span>
            <span className="font-bold tabular-nums">{formatPaise(order.delivery_paise)}</span>
          </p>
        ) : null}
        {order.discount_paise ? (
          <p className="flex justify-between gap-3 border-t border-ink/10 py-2">
            <span>Discount{order.coupon_code ? ` (${order.coupon_code})` : ""}</span>
            <span className="font-bold tabular-nums">−{formatPaise(order.discount_paise)}</span>
          </p>
        ) : null}
        <p className="mt-2 flex justify-between border-t-2 border-ink/20 pt-3 text-lg font-bold">
          <span>Total</span>
          <span className="tabular-nums">{formatPaise(order.total_paise)}</span>
        </p>
        <p className="mt-1 text-sm font-semibold">
          {!unpaid
            ? stopped
              ? "You paid for this order. We will return the money."
              : "Paid. Thank you."
            : stopped
              ? "Nothing to pay."
              : order.payment_method === "upi"
                ? "To be paid by UPI."
                : order.type === "delivery"
                  ? "Pay in cash when it arrives."
                  : "Pay at the restaurant."}
        </p>
      </section>

      {order.status === "completed" ? <FeedbackForm token={token} rating={order.rating} /> : null}

      <p className="text-center text-sm">
        Keep this page to follow your order.
        {info.phone ? (
          <>
            {" "}
            Need help?{" "}
            <a className="font-bold underline" href={`tel:${info.phone.replace(/[^+\d]/g, "")}`}>
              Call {info.phone}
            </a>
          </>
        ) : null}
      </p>
      <Link href="/menu" className="mx-auto inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-bold text-white uppercase">
        Order something more
      </Link>
    </div>
  );
}

export default function OrderPage({ params }: PageProps<"/order/[token]">) {
  return (
    <div className="min-h-[70vh] bg-cream text-ink">
      <div className="mx-auto max-w-xl px-3 py-6 sm:px-4">
        <Suspense fallback={<PageLoading />}>
          <Order params={params} />
        </Suspense>
      </div>
    </div>
  );
}
