"use client";

import { Minus, Plus } from "lucide-react";
import { useLayoutEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { newKey } from "@/lib/new-key";
import { addChoice, lineKey, setQty, summarize, type CartLine, type Choice } from "@/lib/site/cart";
import type { Catalog, Dish } from "@/lib/site/types";
import { cn } from "@/lib/utils";
import { placeCounterOrder, quoteCounterCoupon } from "./actions";
import { LoyaltyPanel } from "./loyalty-panel";

export type CounterLoyalty = { paisePerPoint: number; minPoints: number };

const KINDS = [
  ["walk_in", "Walk-in"],
  ["phone", "Phone"],
  ["table", "Table"],
] as const;
type Kind = (typeof KINDS)[number][0];

const EMPTY = { name: "", phone: "", note: "", discount: "", coupon: "", points: "", paid: false };

function DishRow({ dish, add }: { dish: Dish; add: (choice: Choice) => void }) {
  const [addonIds, setAddons] = useState<string[]>([]);
  const sizes = [
    ...dish.sizes,
    { id: null, name: dish.sizes.length ? "Full" : "Add", pricePaise: dish.pricePaise },
  ];
  return (
    <li className="flex flex-col gap-1 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 font-semibold">
          {dish.name}
          {dish.soldOut ? <span className="ml-2 text-destructive">Sold out</span> : null}
        </span>
        {sizes.map((size) => (
          <Button
            key={size.id ?? "full"}
            type="button"
            variant="outline"
            size="sm"
            disabled={dish.soldOut}
            aria-label={`${size.name === "Add" ? "" : `${size.name} `}${dish.name}, ${formatPaise(size.pricePaise)}`}
            onClick={() => {
              add({ type: "dish", id: dish.id, sizeId: size.id, addonIds });
              setAddons([]);
            }}
          >
            {size.name} {formatPaise(size.pricePaise)}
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
  loyalty,
}: {
  catalog: Catalog;
  tables: { id: string; name: string }[];
  /** Null when points are turned off. */
  loyalty: CounterLoyalty | null;
}) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [kind, setKind] = useState<Kind>("walk_in");
  const [tableId, setTableId] = useState<string | null>(null);
  const [fields, setFields] = useState(EMPTY);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  // What the coupon was worth, and for which code and bill.
  const [quote, setQuote] = useState<{ code: string; base: number; off?: number; problem?: string } | null>(null);
  const [checking, startCheck] = useTransition();
  const [pending, startTransition] = useTransition();
  const attempt = useRef<{ signature: string; key: string } | null>(null);

  // Next.js keeps this page, hidden, after you leave. An old message must go.
  useLayoutEffect(() => () => setResult(null), []);

  const add = (choice: Choice) => {
    setResult(null);
    setLines((current) => addChoice(current, choice));
  };
  const summary = summarize(lines, catalog);
  const discount = Math.min(rupeesToPaise(fields.discount.trim() || "0") ?? 0, summary.totalPaise);
  const base = summary.totalPaise - discount;
  const quoted = quote && quote.code === fields.coupon.trim() && quote.base === base ? quote : null;
  const couponOff = quoted?.off ?? 0;
  const points = loyalty && fields.phone.trim() ? Math.max(0, Math.trunc(Number(fields.points) || 0)) : 0;
  const pointsOff = loyalty ? points * loyalty.paisePerPoint : 0;
  const taxable = Math.max(0, base - couponOff - pointsOff);
  const total = catalog.taxIncluded ? taxable : taxable + Math.round((taxable * catalog.gstPercent) / 100);
  const table = tableId ?? tables[0]?.id ?? null;

  const query = search.trim().toLowerCase();
  const categories = catalog.categories
    .filter((entry) => query || !category || entry.id === category)
    .map((entry) => ({ ...entry, dishes: entry.dishes.filter((dish) => dish.name.toLowerCase().includes(query)) }))
    .filter((entry) => entry.dishes.length);
  const feasts = category && !query ? [] : catalog.feasts.filter((feast) => feast.name.toLowerCase().includes(query));

  const submit = () => {
    const signature = JSON.stringify([lines, kind, table, fields]);
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: newKey() };
    setResult(null);
    startTransition(async () => {
      try {
        const saved = await placeCounterOrder({
          key: attempt.current!.key,
          kind,
          tableId: kind === "table" ? table : null,
          ...fields,
          points,
          lines,
        });
        if (!saved.ok) {
          setResult({ ok: false, message: saved.message });
          return;
        }
        attempt.current = null;
        setQuote(null);
        setLines([]);
        setFields(EMPTY);
        setResult({ ok: true, message: `Order #${saved.orderNo} sent to the kitchen · ${formatPaise(saved.totalPaise)}` });
      } catch {
        setResult({ ok: false, message: "Not sent. Check the connection and press the button again." });
      }
    });
  };

  const checkCoupon = () => {
    const code = fields.coupon.trim();
    startCheck(async () => {
      const answer = await quoteCounterCoupon(code, base, fields.phone).catch(() => null);
      setQuote({ code, base, ...(answer?.ok ? { off: answer.offPaise } : { problem: answer?.message ?? "Try again." }) });
    });
  };

  const field = (name: "name" | "phone" | "note" | "discount" | "coupon", label: string, props: object = {}) => (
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
        <div className="max-h-[60vh] overflow-y-auto rounded-xl border px-3">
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
      </section>

      <form
        aria-label="Bill"
        noValidate
        className="flex flex-col gap-3 rounded-xl border bg-card p-3 lg:sticky lg:top-16"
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

        <fieldset className="flex gap-2">
          <legend className="sr-only">Kind of order</legend>
          {KINDS.map(([value, label]) => (
            <label
              key={value}
              className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg border font-semibold has-checked:bg-primary has-checked:text-primary-foreground has-disabled:opacity-50 has-focus-visible:ring-3 has-focus-visible:ring-ring"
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
        <div className="grid gap-2 sm:grid-cols-2">
          {field("name", "Customer name", { maxLength: 60 })}
          {field("phone", kind === "phone" ? "Mobile number" : "Mobile (optional)", { type: "tel", maxLength: 20 })}
        </div>
        {field("note", "Note for the kitchen", { maxLength: 200 })}
        {field("discount", "Discount in ₹", { inputMode: "decimal", maxLength: 9 })}
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">{field("coupon", "Coupon code", { maxLength: 20, autoCapitalize: "characters" })}</div>
          <Button type="button" variant="outline" disabled={checking || !fields.coupon.trim() || summary.count === 0} onClick={checkCoupon}>
            Check code
          </Button>
        </div>
        {quoted ? (
          <p role="status" className={cn("text-sm font-semibold", quoted.problem && "text-destructive")}>
            {quoted.problem ?? `Coupon takes off ${formatPaise(couponOff)}.`}
          </p>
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
        <p className="flex justify-between border-t pt-2 text-lg font-bold">
          <span>Total</span>
          <span data-testid="pos-total" className="tabular-nums">
            {formatPaise(total)}
          </span>
        </p>
        <p
          role={result && !result.ok ? "alert" : "status"}
          className={cn("font-semibold empty:hidden", result && !result.ok && "text-destructive")}
        >
          {pending ? "" : result?.message}
        </p>
        <Button type="submit" disabled={pending || summary.count === 0}>
          {pending ? "Sending…" : "Send to kitchen"}
        </Button>
      </form>
    </div>
  );
}
