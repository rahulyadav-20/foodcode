"use client";

import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { placeOrder, previewCoupon } from "@/app/(site)/checkout/actions";
import { areaText, distanceM, formatKm, isPinCode, mapLink, type Place } from "@/lib/delivery";
import { discountOffPaise, oneDiscount } from "@/lib/discount";
import { formatPaise } from "@/lib/money";
import { newKey } from "@/lib/new-key";
import { summarize } from "@/lib/site/cart";
import type { Ordering } from "@/lib/site/data";
import { formatTime } from "@/lib/site/hours";
import { askToPayNow } from "@/lib/site/pay-now";
import { store, useStore } from "@/lib/site/store";
import { cn } from "@/lib/utils";
import { OrderLines } from "./order-lines";

const INPUT = "h-12 w-full rounded-2xl border border-ink/25 bg-white px-4 text-base aria-invalid:border-chili";
const CARD = "flex flex-col rounded-3xl bg-white p-4 shadow-sm sm:p-6";
const CHOICE =
  "flex min-h-14 flex-1 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-ink/15 bg-white px-3 text-center font-bold has-checked:border-ink has-checked:bg-ink has-checked:text-white has-disabled:cursor-not-allowed has-disabled:opacity-50 has-focus-visible:outline-3 has-focus-visible:outline-gold";

function Field({ label, error, children }: { label: string; error?: string[]; children: (props: object) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : undefined })}
      {error ? (
        <p id={`${id}-error`} className="text-sm font-semibold text-chili">
          {error.join(" ")}
        </p>
      ) : null}
    </div>
  );
}

export function CheckoutForm({ ordering }: { ordering: Ordering }) {
  const router = useRouter();
  const { lines, catalog, table } = useStore();
  const [pending, startTransition] = useTransition();
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<{ message: string; fields?: Record<string, string[] | undefined> } | null>(null);
  const [chosenType, setType] = useState<"dine_in" | "takeaway" | "delivery" | null>(null);
  const [chosenPayment, setPayment] = useState<"shop" | "upi" | null>(null);
  const [chosenTable, setTable] = useState<string | null>(null);
  // Where the customer is, once they have shared it.
  const [place, setPlace] = useState<(Place & { roughM: number }) | null>(null);
  const [placeProblem, setPlaceProblem] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [pin, setPin] = useState("");
  // One key for one list, so a double tap or a retry cannot order twice.
  const attempt = useRef<{ signature: string; key: string } | null>(null);
  const [coupon, setCoupon] = useState("");
  // What the code was worth, and for which code and list.
  const [quote, setQuote] = useState<{ code: string; base: number; off?: number; problem?: string } | null>(null);
  const [checking, startCheck] = useTransition();

  const formRef = useRef<HTMLFormElement>(null);

  // The button can be pressed from far down the screen: show the field that is wrong.
  useEffect(() => {
    const wrong = problem?.fields && formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!wrong) return;
    wrong.focus({ preventScroll: true });
    wrong.scrollIntoView({ block: "center" });
  }, [problem]);

  // Next.js keeps this page, hidden, after you leave. Start afresh next time.
  useLayoutEffect(
    () => () => {
      setSent(false);
      setProblem(null);
    },
    [],
  );

  const scanned = ordering.tables.find((entry) => entry.id === table?.id);
  // Delivery may be stopped while the page is open.
  const picked = chosenType === "delivery" && !ordering.delivery ? null : chosenType;
  const type = picked ?? (scanned ? "dine_in" : "takeaway");
  const tableId = chosenTable ?? scanned?.id ?? ordering.tables[0]?.id ?? null;
  const summary = catalog ? summarize(lines, catalog) : null;
  const base = summary?.totalPaise ?? 0;
  const quoted = quote && quote.code === coupon.trim() && quote.base === base ? quote : null;
  const couponOff = quoted?.off ?? 0;
  // A bill gets one discount: the restaurant's own, or a code that saves more.
  const ownOff = catalog ? discountOffPaise(base, catalog.discount) : 0;
  const off = oneDiscount(ownOff, couponOff);
  const delivery = type === "delivery" ? ordering.delivery : null;
  // The server works out the real figure; this matches it for display.
  const taxable = base - off.ownPaise - off.couponPaise + (delivery?.chargePaise ?? 0);
  const after = taxable + (catalog && !catalog.taxIncluded ? Math.round((taxable * catalog.gstPercent) / 100) : 0);
  const tooSmall = delivery !== null && base < delivery.minPaise;
  const distance = delivery?.shop && place ? distanceM(delivery.shop, place) : null;
  const near = delivery !== null && distance !== null && distance <= delivery.radiusKm * 1000;
  const listed = delivery !== null && delivery.pincodes.includes(pin);
  // Near enough or a listed PIN code, and always a location for directions. The
  // server checks all of it again.
  const inArea = near || listed;
  const needsPlace = delivery !== null && (!place || !inArea);
  const refused = delivery !== null && !inArea && (distance !== null || (!delivery.shop && isPinCode(pin)));
  const areaNews =
    placeProblem ??
    (!place
      ? "Share it from the place where the food should come."
      : near
        ? `You are ${formatKm(distance!)} from us. We deliver here.`
        : listed
          ? `We deliver to PIN code ${pin}.`
          : distance !== null
            ? `You are ${formatKm(distance)} from us, too far for delivery.${isPinCode(pin) ? ` PIN code ${pin} is not on our list either.` : ""}`
            : isPinCode(pin)
              ? `We do not deliver to PIN code ${pin}.`
              : "Enter your PIN code too.");

  // Ways to pay for this kind of order. Delivery is paid by UPI unless the owner allows cash.
  const ways = delivery
    ? ([...(ordering.upi ? ["upi"] : []), ...(delivery.cash ? ["shop"] : [])] as ("shop" | "upi")[])
    : ordering.upi
      ? (["shop", "upi"] as const)
      : (["shop"] as const);
  // With no way to pay on the website, staff send the details on WhatsApp.
  const payment = chosenPayment && (ways as readonly string[]).includes(chosenPayment) ? chosenPayment : (ways[0] ?? "upi");
  const payLabel = { shop: delivery ? "Cash on delivery" : "Pay at the restaurant", upi: delivery ? "UPI" : "Pay now by UPI" };
  const byWebsite = !delivery || delivery.website;
  // WhatsApp ordering is for delivery alone; the table and takeaway order on the website.
  const byWhatsapp = Boolean(ordering.whatsapp && delivery?.whatsapp);
  const apply = () => {
    const code = coupon.trim();
    startCheck(async () => {
      const answer = await previewCoupon(code, base).catch(() => null);
      setQuote({ code, base, ...(answer?.ok ? { off: answer.offPaise } : { problem: answer?.message ?? "Try again." }) });
    });
  };
  const blocked = ordering.paused || !ordering.open;

  const locate = () => {
    setPlaceProblem(null);
    if (!navigator.geolocation) {
      setPlaceProblem("This browser cannot share your location. Choose Takeaway.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        setPlace({ lat: coords.latitude, lng: coords.longitude, roughM: coords.accuracy });
      },
      (error) => {
        setLocating(false);
        setPlaceProblem(
          error.code === error.PERMISSION_DENIED
            ? "Location is blocked. Allow it for this site in your browser, or choose Takeaway."
            : "Your location could not be found. Check that GPS is on and try again.",
        );
      },
      // A fresh reading each press: the customer may have moved.
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  };

  if (sent) {
    return (
      <p role="status" className="py-24 text-center text-lg font-bold">
        Order sent. Opening your order…
      </p>
    );
  }
  if (lines.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="text-lg">Your list is empty.</p>
        <Link href="/menu" className="inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-bold text-white uppercase">
          See the menu
        </Link>
      </div>
    );
  }

  const submit = (form: HTMLFormElement, viaWhatsapp: boolean) => {
    const data = new FormData(form);
    const orderLines = lines.filter((_, i) => !summary?.lines[i].problem);
    const signature = JSON.stringify([
      orderLines, type, tableId, coupon.trim(), payment, viaWhatsapp, data.get("address"), pin, place,
    ]);
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: newKey() };
    setProblem(null);

    startTransition(async () => {
      try {
        const result = await placeOrder({
          key: attempt.current!.key,
          type,
          tableId: type === "dine_in" ? tableId : null,
          name: String(data.get("name") ?? ""),
          phone: String(data.get("phone") ?? ""),
          note: String(data.get("note") ?? ""),
          marketing: data.get("marketing") === "on",
          // A code that loses to the discount is not sent, so it can be used another day.
          coupon: quoted && !quoted.problem && !off.couponPaise ? "" : coupon,
          payment,
          whatsapp: viaWhatsapp,
          address: String(data.get("address") ?? ""),
          pincode: delivery ? pin : "",
          lat: delivery ? (place?.lat ?? null) : null,
          lng: delivery ? (place?.lng ?? null) : null,
          lines: orderLines,
        });
        if (!result.ok) {
          setProblem({ message: result.message, fields: result.fieldErrors });
          // The menu may have changed under us.
          router.refresh();
          return;
        }
        setSent(true);
        attempt.current = null;
        store.placed({ token: result.token, orderNo: result.orderNo });
        const tracking = `/order/${result.token}`;
        if (viaWhatsapp && result.whatsapp) {
          // The order is saved. Coming back from WhatsApp shows its progress.
          window.history.replaceState(null, "", tracking);
          window.location.assign(result.whatsapp);
        } else {
          if (payment === "upi") askToPayNow(result.token);
          router.push(tracking);
        }
      } catch {
        setProblem({ message: "The order could not be sent. Check your connection and try again." });
      }
    });
  };

  return (
    <form
      ref={formRef}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        submit(event.currentTarget, button?.value === "whatsapp");
      }}
    >
      {blocked ? (
        // At the top, before anyone fills in the form.
        <p role="alert" className="rounded-2xl bg-chili/10 p-4 font-semibold text-chili">
          {ordering.paused
            ? "We are closed right now, so we cannot take online orders."
            : `We are closed right now.${ordering.opensAt ? ` We open at ${formatTime(ordering.opensAt)}.` : ""}`}
        </p>
      ) : null}
      {/* One column on a narrow screen: the parts then sit in the form itself, so the buttons can stick to its foot. */}
      <div className="grid items-start gap-4 max-lg:contents lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_auto_1fr]">
      <div className={cn(CARD, "gap-3 lg:col-start-2 lg:row-start-1")}>
        <h2 className="font-display text-xl font-bold uppercase">Your order</h2>
        <OrderLines checkout={false} coupon={off.couponPaise ? { code: coupon.trim().toUpperCase(), offPaise: off.couponPaise } : undefined} />
        {ordering.coupons ? (
          <>
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Field label="Coupon code (optional)">
                  {(props) => (
                    <input
                      {...props}
                      className={cn(INPUT, "uppercase")}
                      value={coupon}
                      maxLength={20}
                      autoCapitalize="characters"
                      onChange={(event) => setCoupon(event.target.value)}
                      onKeyDown={(event) => {
                        // Enter applies the code; it must not place the order.
                        if (event.key === "Enter") {
                          event.preventDefault();
                          apply();
                        }
                      }}
                    />
                  )}
                </Field>
              </div>
              <button
                type="button"
                onClick={apply}
                disabled={checking || !coupon.trim() || !summary?.count}
                className="h-12 rounded-full border-2 border-ink px-5 font-bold uppercase disabled:opacity-50"
              >
                Apply
              </button>
            </div>
            {quoted ? (
              <p role="status" className={cn("text-sm font-semibold", quoted.problem ? "text-chili" : "text-[#2f6b0c]")}>
                {quoted.problem ??
                  (off.couponPaise
                    ? `Coupon takes off ${formatPaise(couponOff)}${ownOff ? " in place of the discount" : ""}. You pay ${formatPaise(after)}.`
                    : `The discount on your bill saves more (${formatPaise(ownOff)}), so it is kept and the code is not used.`)}
              </p>
            ) : null}
          </>
        ) : null}
      </div>

      <div className={cn(CARD, "gap-5 lg:col-start-1 lg:row-span-3 lg:row-start-1")}>
        <fieldset>
          <legend className="mb-2 font-display text-xl font-bold uppercase">How will you have it?</legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["dine_in", "Dine-in", ordering.tables.length === 0],
                ["takeaway", "Takeaway", false],
                ...(ordering.delivery || ordering.deliveryStopped
                  ? ([["delivery", "Delivery", ordering.deliveryStopped]] as const)
                  : []),
              ] as const
            ).map(([value, label, disabled]) => (
              <label key={value} className={CHOICE}>
                <input
                  type="radio"
                  name="type"
                  value={value}
                  className="sr-only"
                  checked={type === value}
                  disabled={disabled}
                  onChange={() => setType(value)}
                />
                {label}
              </label>
            ))}
          </div>
          {ordering.deliveryStopped ? <p className="mt-2 text-sm font-semibold">Delivery is off right now.</p> : null}
        </fieldset>

        {type === "dine_in" ? (
          <Field label="Table">
            {(props) => (
              <select {...props} className={INPUT} value={tableId ?? ""} onChange={(event) => setTable(event.target.value)}>
                {ordering.tables.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Your name" error={problem?.fields?.name}>
            {(props) => <input {...props} className={INPUT} name="name" autoComplete="name" maxLength={60} required />}
          </Field>
          <Field label="Mobile number" error={problem?.fields?.phone}>
            {(props) => (
              <input {...props} className={INPUT} name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} required />
            )}
          </Field>
        </div>
        {delivery ? (
          <>
            <div role="group" aria-label="Delivery check" className="flex flex-col gap-2 rounded-2xl bg-cream p-3">
              <p className="text-sm font-bold">We deliver {areaText(delivery)}.</p>
              {delivery.pincodes.length ? (
                <Field label="PIN code" error={problem?.fields?.pincode}>
                  {(props) => (
                    <input
                      {...props}
                      className={INPUT}
                      name="pincode"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      maxLength={6}
                      value={pin}
                      onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))}
                    />
                  )}
                </Field>
              ) : null}
              <button
                type="button"
                onClick={locate}
                disabled={locating}
                className="min-h-12 rounded-full bg-ink px-5 font-bold text-white disabled:opacity-60"
              >
                {locating ? "Finding you…" : place ? "Share my location again" : "Share my location"}
              </button>
              <p
                role="status"
                className={cn("text-sm font-semibold", place && inArea && !placeProblem && "text-[#2f6b0c]", (refused || placeProblem) && "text-chili")}
              >
                {areaNews}
              </p>
              {place ? (
                <a className="self-start text-sm font-semibold underline" href={mapLink(place)} target="_blank" rel="noreferrer">
                  Check the spot on the map
                </a>
              ) : null}
              {place && place.roughM > 500 ? (
                <p className="text-sm">Your location is only roughly known. Turn on GPS and share it again.</p>
              ) : null}
              {problem?.fields?.location ? <p className="text-sm font-semibold text-chili">{problem.fields.location.join(" ")}</p> : null}
            </div>
            <Field label="Delivery address" error={problem?.fields?.address}>
              {(props) => (
                <textarea
                  {...props}
                  className={cn(INPUT, "h-20 py-3")}
                  name="address"
                  autoComplete="street-address"
                  maxLength={300}
                  placeholder="Flat, building and landmark"
                  required
                />
              )}
            </Field>
          </>
        ) : null}
        <Field label="Note for the kitchen (optional)" error={problem?.fields?.note}>
          {(props) => <textarea {...props} className={cn(INPUT, "h-20 py-3")} name="note" maxLength={200} />}
        </Field>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" name="marketing" className="size-5 shrink-0 accent-leaf" />
          Send me offers from FOOD CODE (optional)
        </label>
      </div>

      <div className={cn(CARD, "gap-3 lg:col-start-2 lg:row-start-2 lg:rounded-b-none lg:pb-4 lg:shadow-none")}>
        {delivery ? (
          <dl className="flex flex-col gap-1 text-sm font-semibold">
            <div className="flex justify-between gap-3">
              <dt>Delivery charge</dt>
              <dd className="tabular-nums">{formatPaise(delivery.chargePaise)}</dd>
            </div>
            <div className="flex justify-between gap-3 text-base font-bold">
              <dt>Total with delivery</dt>
              <dd className="tabular-nums">{formatPaise(after)}</dd>
            </div>
          </dl>
        ) : null}
        {ways.length > 1 ? (
          <fieldset>
            <legend className="mb-2 text-sm font-bold">How will you pay?</legend>
            <div className="flex flex-wrap gap-2">
              {ways.map((way) => (
                <label key={way} className={cn(CHOICE, "min-h-12 text-sm")}>
                  <input
                    type="radio"
                    name="payment"
                    value={way}
                    className="sr-only"
                    checked={payment === way}
                    onChange={() => setPayment(way)}
                  />
                  {payLabel[way]}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}
        <p className="rounded-2xl bg-cream p-3 text-sm font-semibold">
          {ways.length === 0
            ? "Order on WhatsApp. We will send you the payment details there."
            : payment === "upi"
              ? "After ordering you will see a UPI QR code. We cook once we have checked the payment."
              : delivery
                ? "Pay in cash when the food arrives."
                : "Pay at the restaurant. We confirm every order before cooking it."}
        </p>
      </div>

      {/* Kept on a phone's screen; on a wide one it is the foot of the card above. */}
      <div className="flex flex-col gap-2 max-lg:sticky max-lg:bottom-0 max-lg:z-20 max-lg:-mx-3 max-lg:border-t max-lg:border-ink/10 max-lg:bg-white max-lg:px-3 max-lg:py-2 max-lg:shadow-[0_-6px_16px_rgb(0_0_0/0.08)] max-md:bottom-[calc(4rem+env(safe-area-inset-bottom))] sm:max-lg:-mx-4 sm:max-lg:px-4 lg:col-start-2 lg:row-start-3 lg:-mt-4 lg:rounded-b-3xl lg:bg-white lg:px-6 lg:pb-6 lg:shadow-sm">
        {tooSmall ? (
          <p role="status" className="text-sm font-semibold text-chili">
            Delivery needs food worth at least {formatPaise(delivery.minPaise)}.
          </p>
        ) : null}
        {needsPlace ? (
          <p className="text-sm font-semibold">
            {refused ? "This address is outside our delivery area." : "Share your location to order delivery."}
          </p>
        ) : null}
        <p role="alert" className="font-semibold text-chili empty:hidden">
          {pending ? "" : problem?.message}
        </p>
        <div className={cn("flex gap-2", !(byWebsite && byWhatsapp) && "flex-col", byWebsite && byWhatsapp && "lg:flex-col")}>
          {byWebsite ? (
            <button
              type="submit"
              value="place"
              disabled={pending || blocked || tooSmall || needsPlace || !summary || summary.count === 0}
              className="min-h-14 flex-1 rounded-full bg-leaf px-4 text-lg font-bold text-ink uppercase hover:bg-gold disabled:opacity-50"
            >
              {pending ? "Sending…" : `Place order${summary ? ` · ${formatPaise(after)}` : ""}`}
            </button>
          ) : null}
          {byWhatsapp ? (
            <button
              type="submit"
              value="whatsapp"
              disabled={pending || blocked || tooSmall || needsPlace || !summary || summary.count === 0}
              className="flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-[#128c4b] px-4 font-bold text-[#0b6b38] disabled:opacity-50"
            >
              <MessageCircle aria-hidden="true" className="size-5" />
              <span>
                {/* Beside the other button there is room for one word. */}
                <span className={cn(byWebsite && "max-lg:sr-only")}>Order on </span>WhatsApp
              </span>
            </button>
          ) : null}
        </div>
      </div>
      </div>
    </form>
  );
}
