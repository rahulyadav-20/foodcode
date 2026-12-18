"use client";

import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { placeOrder, previewCoupon } from "@/app/(site)/checkout/actions";
import { formatPaise } from "@/lib/money";
import { newKey } from "@/lib/new-key";
import { summarize } from "@/lib/site/cart";
import type { Ordering } from "@/lib/site/data";
import { formatTime } from "@/lib/site/hours";
import { store, useStore } from "@/lib/site/store";
import { cn } from "@/lib/utils";
import { OrderLines } from "./order-lines";

const INPUT = "h-12 w-full rounded-2xl border border-ink/25 bg-white px-4 text-base aria-invalid:border-chili";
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
  const [chosenType, setType] = useState<"dine_in" | "takeaway" | null>(null);
  const [chosenTable, setTable] = useState<string | null>(null);
  // One key for one list, so a double tap or a retry cannot order twice.
  const attempt = useRef<{ signature: string; key: string } | null>(null);
  const [coupon, setCoupon] = useState("");
  // What the code was worth, and for which code and list.
  const [quote, setQuote] = useState<{ code: string; base: number; off?: number; problem?: string } | null>(null);
  const [checking, startCheck] = useTransition();

  // Next.js keeps this page, hidden, after you leave. Start afresh next time.
  useLayoutEffect(
    () => () => {
      setSent(false);
      setProblem(null);
    },
    [],
  );

  const scanned = ordering.tables.find((entry) => entry.id === table?.id);
  const type = chosenType ?? (scanned ? "dine_in" : "takeaway");
  const tableId = chosenTable ?? scanned?.id ?? ordering.tables[0]?.id ?? null;
  const summary = catalog ? summarize(lines, catalog) : null;
  const base = summary?.totalPaise ?? 0;
  const quoted = quote && quote.code === coupon.trim() && quote.base === base ? quote : null;
  const couponOff = quoted?.off ?? 0;
  // The server works out the real figure; this matches it for display.
  const after = base - couponOff + (catalog && !catalog.taxIncluded ? Math.round(((base - couponOff) * catalog.gstPercent) / 100) : 0);
  const apply = () => {
    const code = coupon.trim();
    startCheck(async () => {
      const answer = await previewCoupon(code, base).catch(() => null);
      setQuote({ code, base, ...(answer?.ok ? { off: answer.offPaise } : { problem: answer?.message ?? "Try again." }) });
    });
  };
  const blocked = ordering.paused || !ordering.open;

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
    const signature = JSON.stringify([orderLines, type, tableId, coupon.trim()]);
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
          coupon,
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
          router.push(tracking);
        }
      } catch {
        setProblem({ message: "The order could not be sent. Check your connection and try again." });
      }
    });
  };

  return (
    <form
      noValidate
      className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
      onSubmit={(event) => {
        event.preventDefault();
        const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        submit(event.currentTarget, button?.value === "whatsapp");
      }}
    >
      {blocked ? (
        // At the top, before anyone fills in the form.
        <p role="alert" className="rounded-2xl bg-chili/10 p-4 font-semibold text-chili lg:col-span-2">
          {ordering.paused
            ? "Online ordering is paused for now. Please order at the counter."
            : `We are closed right now.${ordering.opensAt ? ` We open at ${formatTime(ordering.opensAt)}.` : ""}`}
        </p>
      ) : null}
      <div className="flex flex-col gap-5 rounded-3xl bg-white p-4 shadow-sm sm:p-6">
        <fieldset>
          <legend className="mb-2 font-display text-xl font-bold uppercase">How will you have it?</legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["dine_in", "Dine-in", ordering.tables.length === 0],
                ["takeaway", "Takeaway", false],
                ["delivery", "Delivery", true],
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
                  onChange={() => value !== "delivery" && setType(value)}
                />
                {label}
                {value === "delivery" ? <span className="text-xs font-normal">Not yet available</span> : null}
              </label>
            ))}
          </div>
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
        <Field label="Note for the kitchen (optional)" error={problem?.fields?.note}>
          {(props) => <textarea {...props} className={cn(INPUT, "h-20 py-3")} name="note" maxLength={200} />}
        </Field>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" name="marketing" className="size-5 shrink-0 accent-leaf" />
          Send me offers from FOOD CODE (optional)
        </label>
      </div>

      <div className="flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-sm sm:p-6 lg:sticky lg:top-28">
        <h2 className="font-display text-xl font-bold uppercase">Your order</h2>
        <OrderLines checkout={false} />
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
            {quoted.problem ?? `Coupon takes off ${formatPaise(couponOff)}. You pay ${formatPaise(after)}.`}
          </p>
        ) : null}
        <p className="rounded-2xl bg-cream p-3 text-sm font-semibold">
          Pay at the restaurant. We confirm every order before cooking it.
        </p>
        <p role="alert" className="font-semibold text-chili empty:hidden">
          {pending ? "" : problem?.message}
        </p>
        <button
          type="submit"
          value="place"
          disabled={pending || blocked || !summary || summary.count === 0}
          className="min-h-14 rounded-full bg-leaf text-lg font-bold text-ink uppercase hover:bg-gold disabled:opacity-50"
        >
          {pending ? "Sending…" : `Place order${summary ? ` · ${formatPaise(couponOff ? after : summary.totalPaise)}` : ""}`}
        </button>
        {ordering.whatsapp ? (
          <button
            type="submit"
            value="whatsapp"
            disabled={pending || blocked || !summary || summary.count === 0}
            className="flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-[#128c4b] font-bold text-[#0b6b38] disabled:opacity-50"
          >
            <MessageCircle aria-hidden="true" className="size-5" />
            Order on WhatsApp
          </button>
        ) : null}
      </div>
    </form>
  );
}
