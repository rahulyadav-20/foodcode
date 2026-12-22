"use client";

import { CircleCheck, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";

import { PayoutLines } from "@/components/admin/payout-lines";
import { VoiceOrder } from "@/components/admin/voice-order";
import { DishPicture } from "@/components/site/dish-picture";
import { VegMark } from "@/components/site/veg-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { appPayout, type AppRates } from "@/lib/app-payout";
import { discountLabel, discountOffPaise, oneDiscount } from "@/lib/discount";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { newKey } from "@/lib/new-key";
import { browserStore } from "@/lib/offline/browser";
import { enqueue, markPrinted, withTimeout } from "@/lib/offline/queue";
import { APP_LABELS, isApp, TYPE_LABELS } from "@/lib/orders/status";
import { useDevice } from "@/lib/print/device";
import { printTicket } from "@/lib/print/run";
import type { Ticket } from "@/lib/print/ticket";
import { addChoice, addChoiceTimes, lineKey, setQty, summarize, type CartLine, type Choice } from "@/lib/site/cart";
import type { Catalog, Dish } from "@/lib/site/types";
import { cn } from "@/lib/utils";
import { placeBillOnly, placeCounterOrder, quoteCounterCoupon } from "./actions";
import { LoyaltyPanel } from "./loyalty-panel";

export type CounterLoyalty = { paisePerPoint: number; minPoints: number };

const KINDS = [
  ["walk_in", "Walk-in"],
  ["phone", "Phone"],
  ["table", "Table"],
  ["swiggy", APP_LABELS.swiggy],
  ["zomato", APP_LABELS.zomato],
  ["toing", APP_LABELS.toing],
] as const;
type Kind = (typeof KINDS)[number][0];

const EMPTY = { name: "", phone: "", note: "", discount: "", coupon: "", points: "", paid: false, appRef: "", appTotal: "" };

function DishRow({ dish, add }: { dish: Dish; add: (choice: Choice) => void }) {
  const [addonIds, setAddons] = useState<string[]>([]);
  const sizes = [
    ...dish.sizes,
    { id: null, name: dish.sizes.length ? "Full" : "Add", pricePaise: dish.pricePaise },
  ];
  return (
    <li className="flex flex-col gap-1 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <DishPicture photo={dish.photo} art={dish.art} size={96} className="size-12 shrink-0 max-sm:size-9" />
        {/* The mark sits in the first line of text, so a long name keeps the full width. */}
        <span className="min-w-0 flex-1 font-semibold">
          <VegMark diet={dish.diet} className="mr-1.5 align-[-3px]" />
          <span>{dish.name}</span>
          {dish.soldOut ? <span className="ml-2 text-destructive">Sold out</span> : null}
        </span>
        {sizes.map((size) => (
          <Button
            key={size.id ?? "full"}
            type="button"
            variant="outline"
            size="sm"
            // On a phone the price goes under the size, to leave room for the name.
            className="max-sm:h-11 max-sm:min-w-13 max-sm:flex-col max-sm:gap-0 max-sm:px-1.5 max-sm:leading-tight"
            disabled={dish.soldOut}
            aria-label={`${size.name === "Add" ? "" : `${size.name} `}${dish.name}, ${formatPaise(size.pricePaise)}`}
            onClick={() => {
              add({ type: "dish", id: dish.id, sizeId: size.id, addonIds });
              setAddons([]);
            }}
          >
            <span className="max-sm:text-xs max-sm:font-medium">{size.name}</span> <span>{formatPaise(size.pricePaise)}</span>
          </Button>
        ))}
      </div>
      {dish.addons.length ? (
        <div className="flex flex-wrap gap-x-3">
          {dish.addons.map((addon) => (
            <label key={addon.id} className="flex min-h-10 items-center gap-1 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={addonIds.includes(addon.id)}
                onChange={(event) =>
                  setAddons((ids) => (event.target.checked ? [...ids, addon.id] : ids.filter((id) => id !== addon.id)))
                }
              />
              {addon.name} +{formatPaise(addon.pricePaise)}
            </label>
          ))}
        </div>
      ) : null}
    </li>
  );
}

export function PosForm({
  catalog,
  tables,
  coupons,
  loyalty,
  rates,
  paperWidthMm = 80,
}: {
  catalog: Catalog;
  tables: { id: string; name: string }[];
  /** Whether any coupon could be used today. */
  coupons: boolean;
  /** Null when points are turned off. */
  loyalty: CounterLoyalty | null;
  /** What each delivery app keeps. */
  rates: AppRates;
  /** The kitchen printer's paper, for slips printed without internet. */
  paperWidthMm?: 58 | 80;
}) {
  const device = useDevice();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [kind, setKind] = useState<Kind>("walk_in");
  const [tableId, setTableId] = useState<string | null>(null);
  const [fields, setFields] = useState(EMPTY);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  // "orderId" is there once an order is saved, for the links to its slip or bill.
  // "kept" is an order saved on this device because the internet was down.
  const [result, setResult] = useState<{ ok: boolean; message: string; orderId?: string; billOnly?: boolean; kept?: boolean } | null>(null);
  // What the coupon was worth, and for which code and bill.
  const [quote, setQuote] = useState<{ code: string; base: number; off?: number; problem?: string } | null>(null);
  const [checking, startCheck] = useTransition();
  const [pending, startTransition] = useTransition();
  const attempt = useRef<{ signature: string; key: string } | null>(null);
  const bill = useRef<HTMLFormElement>(null);

  // Next.js keeps this page, hidden, after you leave. An old message must go.
  useLayoutEffect(() => () => setResult(null), []);
  // "Sent" lies over the screen, so it leaves by itself.
  useEffect(() => {
    if (!result?.ok) return;
    const timer = setTimeout(() => setResult(null), result.orderId || result.kept ? 15000 : 8000);
    return () => clearTimeout(timer);
  }, [result]);

  const add = (choice: Choice) => {
    setResult(null);
    setLines((current) => addChoice(current, choice));
  };
  const summary = summarize(lines, catalog);
  const app = isApp(kind) ? APP_LABELS[kind] : null;
  // The restaurant's own discount, not on what was ordered through an app.
  const ownOff = app ? 0 : discountOffPaise(summary.totalPaise, catalog.discount);
  // What the cashier gives on top of it.
  const extra = Math.min(rupeesToPaise(fields.discount.trim() || "0") ?? 0, summary.totalPaise - ownOff);
  // A code is measured on the food less the cashier's discount.
  const couponBase = summary.totalPaise - extra;
  const quoted = quote && quote.code === fields.coupon.trim() && quote.base === couponBase ? quote : null;
  const couponOff = quoted?.off ?? 0;
  const off = oneDiscount(ownOff, couponOff);
  const base = summary.totalPaise - off.ownPaise - off.couponPaise - extra;
  const points = loyalty && fields.phone.trim() ? Math.max(0, Math.trunc(Number(fields.points) || 0)) : 0;
  const pointsOff = loyalty ? points * loyalty.paisePerPoint : 0;
  const taxable = Math.max(0, base - pointsOff);
  const counterTotal = catalog.taxIncluded ? taxable : taxable + Math.round((taxable * catalog.gstPercent) / 100);
  // An app order is worth what the app says, with no GST of ours on top.
  const appValue = app ? rupeesToPaise(fields.appTotal.trim()) || 0 : 0;
  const payout = isApp(kind) && appValue ? appPayout(kind, appValue, rates) : null;
  const total = app ? appValue || summary.totalPaise : counterTotal;
  const table = tableId ?? tables[0]?.id ?? null;

  const query = search.trim().toLowerCase();
  const categories = catalog.categories
    .filter((entry) => query || !category || entry.id === category)
    .map((entry) => ({ ...entry, dishes: entry.dishes.filter((dish) => dish.name.toLowerCase().includes(query)) }))
    .filter((entry) => entry.dishes.length);
  const feasts = category && !query ? [] : catalog.feasts.filter((feast) => feast.name.toLowerCase().includes(query));

  /** The internet is down: keeps the order on this device, prints its slip if this device can, and carries on. */
  const keepOffline = async (input: Record<string, unknown>, key: string, billOnly: boolean) => {
    if (input.coupon || Number(input.points) > 0) {
      setResult({
        ok: false,
        message: "The website cannot be reached, and coupons and points need it. Clear the coupon and points to save this order on this device, or wait for the internet.",
      });
      return;
    }
    let saved = null;
    try {
      saved = enqueue(browserStore, {
        id: key,
        billOnly,
        input,
        summary: `${summary.count} ${summary.count === 1 ? "item" : "items"}, ${formatPaise(total)}, ${app ?? KINDS.find(([value]) => value === kind)![1]}`,
        kotPrinted: false,
      });
    } catch {
      // The browser would not keep it: say so, never pretend.
    }
    if (!saved) {
      setResult({ ok: false, message: "Not sent, and this device could not keep it. Check the connection and press the button again." });
      return;
    }
    let slip = false;
    if (!billOnly && device.method !== "off" && device.auto) {
      const ticket: Ticket = {
        number: saved.number,
        where: app ? `${app} · ${fields.appRef.trim()}` : kind === "table" ? (tables.find((entry) => entry.id === table)?.name ?? TYPE_LABELS.dine_in) : TYPE_LABELS.takeaway,
        at: new Date().toISOString(),
        items: summary.lines.map((line) => ({ qty: line.line.qty, name: line.name, options: line.detail ? line.detail.split(", ") : [] })),
        allergy: null,
        note: fields.note.trim() || null,
        cookMinutes: null,
        widthMm: paperWidthMm,
      };
      try {
        await printTicket(ticket, device);
        markPrinted(browserStore, saved.id);
        slip = true;
      } catch {
        // No slip: the message below tells the cashier to walk the order to the kitchen.
      }
    }
    attempt.current = null;
    setQuote(null);
    setLines([]);
    setFields(EMPTY);
    setResult({
      ok: true,
      kept: true,
      message: `${navigator.onLine ? "The website did not answer." : "No internet."} Saved as ${saved.number} · ${formatPaise(total)}. ${
        billOnly ? "It is sent when the internet is back." : slip ? "Slip printed. It is sent when the internet is back." : "No slip came out, so tell the kitchen yourself."
      }`,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = (billOnly = false) => {
    const signature = JSON.stringify([lines, kind, table, fields, billOnly]);
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: newKey() };
    const key = attempt.current.key;
    setResult(null);
    startTransition(async () => {
      const input = {
        key,
        kind,
        tableId: kind === "table" ? table : null,
        ...fields,
        // A code that loses to the discount is not sent.
        coupon: quoted && !quoted.problem && !off.couponPaise ? "" : fields.coupon,
        points,
        // Boxes that are hidden for an app order must not stop it.
        ...(app ? { phone: "", discount: "", coupon: "", points: 0, paid: false } : {}),
        lines,
      };
      let saved: Awaited<ReturnType<typeof placeCounterOrder>>;
      try {
        if (!navigator.onLine) throw new Error("offline");
        // A connection that hangs is as good as none.
        saved = await withTimeout((billOnly ? placeBillOnly : placeCounterOrder)(input), 12_000);
      } catch {
        await keepOffline(input, key, billOnly);
        return;
      }
      if (!saved.ok) {
        setResult({ ok: false, message: saved.message });
        return;
      }
      attempt.current = null;
      setQuote(null);
      setLines([]);
      setFields(EMPTY);
      const share = saved.payoutPaise === null ? "" : ` · you get ${formatPaise(saved.payoutPaise)}`;
      setResult({
        ok: true,
        orderId: saved.orderId,
        billOnly,
        message: billOnly
          ? `Bill #${saved.orderNo} paid · ${formatPaise(saved.totalPaise)} · not sent to the kitchen`
          : `Order #${saved.orderNo} sent to the kitchen · ${formatPaise(saved.totalPaise)}${share}`,
      });
      // The printer, if this device has one, need not wait for its next round.
      if (!billOnly) window.dispatchEvent(new Event("fc-print-now"));
      // Back to the dishes, ready for the next customer.
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  };

  const checkCoupon = () => {
    const code = fields.coupon.trim();
    startCheck(async () => {
      const answer = await quoteCounterCoupon(code, couponBase, fields.phone).catch(() => null);
      setQuote({ code, base: couponBase, ...(answer?.ok ? { off: answer.offPaise } : { problem: answer?.message ?? "Try again." }) });
    });
  };

  const field = (name: "name" | "phone" | "note" | "discount" | "coupon" | "appRef" | "appTotal", label: string, props: object = {}) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`pos-${name}`}>{label}</Label>
      <Input
        id={`pos-${name}`}
        value={fields[name]}
        onChange={(event) => setFields((current) => ({ ...current, [name]: event.target.value }))}
        {...props}
      />
    </div>
  );
  const chip = (id: string | null, label: string) => (
    <button
      key={id ?? "all"}
      type="button"
      aria-pressed={category === id}
      onClick={() => setCategory(id)}
      className={cn(
        "min-h-10 shrink-0 rounded-full border px-3 text-sm font-semibold",
        category === id && "bg-primary text-primary-foreground",
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section aria-label="Dishes" className="flex min-w-0 flex-col gap-3">
        <VoiceOrder
          catalog={catalog}
          onAdd={(entries) => {
            setResult(null);
            setLines((current) => entries.reduce((all, entry) => addChoiceTimes(all, entry.choice, entry.qty), current));
          }}
        />
        <Input
          type="search"
          aria-label="Search dishes"
          placeholder="Search dishes"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className="flex gap-2 overflow-x-auto pb-1">
          {chip(null, "All")}
          {catalog.categories.map((entry) => chip(entry.id, entry.name))}
        </div>
        <div className="max-h-[60vh] overflow-y-auto rounded-xl border px-2 sm:px-3">
          {feasts.length ? (
            <ul className="divide-y">
              {feasts.map((feast) => (
                <li key={feast.id} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 font-semibold">{feast.name}</span>
                  <Button type="button" variant="outline" size="sm" disabled={feast.soldOut} onClick={() => add({ type: "feast", id: feast.id })}>
                    {feast.soldOut ? "Sold out" : `Add ${formatPaise(feast.pricePaise)}`}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          {categories.map((entry) => (
            <div key={entry.id}>
              <h2 className="pt-3 font-heading text-sm font-extrabold">{entry.name}</h2>
              <ul className="divide-y">
                {entry.dishes.map((dish) => (
                  <DishRow key={dish.id} dish={dish} add={add} />
                ))}
              </ul>
            </div>
          ))}
          {categories.length === 0 && feasts.length === 0 ? <p className="py-4">No dish matches.</p> : null}
        </div>
        {/* It rides the bottom of a phone's screen until the bill itself comes up. */}
        {summary.count > 0 ? (
          <button
            type="button"
            onClick={() => bill.current?.scrollIntoView({ behavior: "smooth" })}
            className="sticky bottom-3 z-20 flex min-h-14 items-center justify-between gap-3 rounded-xl bg-primary px-4 font-bold text-primary-foreground shadow-lg lg:hidden"
          >
            <span className="tabular-nums">
              {summary.count} {summary.count === 1 ? "item" : "items"} · {formatPaise(total)}
            </span>
            <span>See the bill ↓</span>
          </button>
        ) : null}
      </section>

      <form
        ref={bill}
        aria-label="Bill"
        noValidate
        className="flex scroll-mt-20 flex-col gap-3 rounded-xl border bg-card p-3 lg:sticky lg:top-16"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <h2 className="font-heading text-lg font-extrabold">Bill</h2>
        {summary.lines.length === 0 ? <p className="text-muted-foreground">Tap a dish to add it.</p> : null}
        <ul className="divide-y">
          {summary.lines.map((line) => (
            <li key={line.key} className="flex items-center gap-2 py-1">
              <span className="min-w-0 flex-1">
                {line.name}
                {line.detail ? <span className="block text-sm text-muted-foreground">{line.detail}</span> : null}
                {line.problem ? <span className="block text-sm text-destructive">Not available</span> : null}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`One less ${line.name}`}
                onClick={() => setLines((current) => setQty(current, lineKey(line.line), line.line.qty - 1))}
              >
                <Minus />
              </Button>
              <span className="w-6 text-center font-bold tabular-nums">{line.line.qty}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`One more ${line.name}`}
                onClick={() => setLines((current) => setQty(current, lineKey(line.line), line.line.qty + 1))}
              >
                <Plus />
              </Button>
              <span className="w-20 text-right tabular-nums">{formatPaise(line.totalPaise)}</span>
            </li>
          ))}
        </ul>

        {/* Three ways of ordering here, then the three apps below them. */}
        <fieldset className="grid grid-cols-6 gap-2">
          <legend className="sr-only">Kind of order</legend>
          {KINDS.map(([value, label]) => (
            <label
              key={value}
              className={cn(
                "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border font-semibold has-checked:bg-primary has-checked:text-primary-foreground has-disabled:opacity-50 has-focus-visible:ring-3 has-focus-visible:ring-ring",
                "col-span-2",
              )}
            >
              <input
                type="radio"
                name="kind"
                className="sr-only"
                checked={kind === value}
                disabled={value === "table" && tables.length === 0}
                onChange={() => setKind(value)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        {kind === "table" ? (
          <div className="flex flex-col gap-1">
            <Label htmlFor="pos-table">Table</Label>
            <NativeSelect id="pos-table" className="w-full" value={table ?? ""} onChange={(event) => setTableId(event.target.value)}>
              {tables.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        ) : null}
        {app ? (
          <>
            {field("appRef", `Order number in ${app}`, { maxLength: 40 })}
            {field("appTotal", `Order value in ${app} ₹`, { inputMode: "decimal", maxLength: 9, placeholder: "With GST, as the app shows it" })}
            {field("name", "Customer name (optional)", { maxLength: 60 })}
          </>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {field("name", "Customer name (optional)", { maxLength: 60 })}
            {field("phone", kind === "phone" ? "Mobile number" : "Mobile (optional)", { type: "tel", maxLength: 20 })}
          </div>
        )}
        {field("note", "Note for the kitchen", { maxLength: 200 })}
        {app ? (
          <p className="text-sm text-muted-foreground">Paid through {app}. No GST or bill from you.</p>
        ) : (
          <>
            {field("discount", ownOff ? "Extra discount in ₹" : "Discount in ₹", { inputMode: "decimal", maxLength: 9 })}
            {coupons ? (
              <>
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">{field("coupon", "Coupon code", { maxLength: 20, autoCapitalize: "characters" })}</div>
                <Button type="button" variant="outline" disabled={checking || !fields.coupon.trim() || summary.count === 0} onClick={checkCoupon}>
                  Check code
                </Button>
              </div>
              {quoted ? (
                <p role="status" className={cn("text-sm font-semibold", quoted.problem && "text-destructive")}>
                  {quoted.problem ??
                    (off.couponPaise
                      ? `Coupon takes off ${formatPaise(couponOff)}${ownOff ? " in place of the discount" : ""}.`
                      : "The discount saves more than this code, so the code is not used.")}
                </p>
              ) : null}
              </>
            ) : null}
            {loyalty && fields.phone.trim().length >= 10 ? (
              <LoyaltyPanel
                key={fields.phone.trim()}
                phone={fields.phone}
                minPoints={loyalty.minPoints}
                points={fields.points}
                onPoints={(value) => setFields((current) => ({ ...current, points: value }))}
              />
            ) : null}
            <label className="flex min-h-11 items-center gap-2 font-medium">
              <input
                type="checkbox"
                className="size-5 accent-primary"
                checked={fields.paid}
                onChange={(event) => setFields((current) => ({ ...current, paid: event.target.checked }))}
              />
              Paid now (cash or card machine)
            </label>
          </>
        )}
        {off.ownPaise || off.couponPaise ? (
          <p className="flex justify-between border-t pt-2 font-semibold">
            <span>{off.couponPaise ? `Coupon ${fields.coupon.trim().toUpperCase()}` : discountLabel(catalog.discount)}</span>
            <span data-testid="pos-discount" className="tabular-nums">
              −{formatPaise(off.ownPaise || off.couponPaise)}
            </span>
          </p>
        ) : null}
        {payout ? (
          <section aria-label={`What ${app} pays`} className="rounded-lg bg-muted p-2">
            <PayoutLines payout={payout} />
          </section>
        ) : app && appValue && !payout ? (
          <p className="text-sm font-semibold">{app}’s rates are not set, so your share is not worked out. Set them in Settings.</p>
        ) : null}
        <p className="flex justify-between border-t pt-2 text-lg font-bold">
          <span>{app && !appValue ? "Total at menu prices" : "Total"}</span>
          <span data-testid="pos-total" className="tabular-nums">
            {formatPaise(total)}
          </span>
        </p>
        <p
          role={result && !result.ok ? "alert" : "status"}
          className={cn(
            "font-semibold empty:hidden",
            result && !result.ok && "text-destructive",
            // Big, and where the eye is, wherever the screen has been scrolled to.
            result?.ok && !pending && "fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-md items-center gap-3 rounded-xl bg-[#1d7a34] p-4 text-lg text-white shadow-lg",
          )}
        >
          {result?.ok && !pending ? <CircleCheck aria-hidden="true" className="size-8 shrink-0" /> : null}
          {pending ? "" : result?.message}
          {result?.ok && !pending && result.orderId ? (
            <Link
              href={`/admin/orders/${result.orderId}/${result.billOnly ? "bill" : "kot"}`}
              target="_blank"
              rel="noopener"
              className="ml-auto shrink-0 text-base font-semibold underline underline-offset-4"
            >
              {result.billOnly ? "Print bill" : "Print KOT"}
            </Link>
          ) : null}
        </p>
        <Button type="submit" disabled={pending || summary.count === 0}>
          {pending ? "Sending…" : "Send to kitchen"}
        </Button>
        {/* Drinks and packed food: paid now, finished now, no kitchen ticket. */}
        {kind === "walk_in" || kind === "phone" ? (
          <>
            <Button type="button" variant="outline" disabled={pending || summary.count === 0} onClick={() => submit(true)}>
              Bill only, no kitchen
            </Button>
            <p className="text-sm text-muted-foreground">
              Bill only means paid now and finished: nothing goes to the kitchen. Use it for drinks and packed food.
            </p>
          </>
        ) : null}
      </form>
    </div>
  );
}
