"use client";

import { Copy } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { submitPayment } from "@/app/(site)/order/[token]/actions";
import { IDLE } from "@/lib/action-state";
import { formatPaise } from "@/lib/money";
import { shrinkImage } from "@/lib/shrink-image";
import { onPhone, takePayNow } from "@/lib/site/pay-now";

const never = () => () => {};

type Props = {
  token: string;
  duePaise: number;
  /** The last digits of the number already sent. */
  utrEnding: string | null;
  upi: { vpa: string; name: string; link: string; qr: string };
};

export function PayPanel({ token, duePaise, utrEnding, upi }: Props) {
  const [state, send, pending] = useActionState(submitPayment, IDLE);
  const [copied, setCopied] = useState(false);

  // Unknown until the page is in the browser.
  const phone = useSyncExternalStore(never, onPhone, () => false);
  // Straight from checkout on a phone, open the UPI app.
  const appLink = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (phone && takePayNow(token)) appLink.current?.click();
  }, [phone, token]);

  return (
    <section aria-label="Pay by UPI" className="flex flex-col items-center gap-3 rounded-3xl bg-white p-4 text-center sm:p-6">
      <h2 className="font-display text-2xl font-bold uppercase">Pay {formatPaise(duePaise)} by UPI</h2>
      {/* eslint-disable-next-line @next/next/no-img-element -- made on the server, nothing to optimise */}
      <img src={upi.qr} alt={`UPI QR code to pay ${formatPaise(duePaise)} to ${upi.name}`} width={240} height={240} />
      <p className="text-sm">
        To <span className="font-bold">{upi.name}</span>
        <br />
        <span className="break-all">{upi.vpa}</span>
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {/* Without a UPI app to open, a browser can stop answering taps after this link. */}
        {phone ? (
          <a ref={appLink} href={upi.link} className="inline-flex min-h-12 items-center rounded-full bg-leaf px-6 font-bold text-ink uppercase">
            Pay with UPI app
          </a>
        ) : null}
        <button
          type="button"
          className="inline-flex min-h-12 items-center gap-2 rounded-full border-2 border-ink px-5 font-bold uppercase"
          onClick={() => navigator.clipboard.writeText(upi.vpa).then(() => setCopied(true), () => {})}
        >
          <Copy aria-hidden="true" className="size-4" />
          {copied ? "Copied" : "Copy UPI ID"}
        </button>
      </div>

      <p className="text-sm">
        App says the payment is declined? Copy the UPI ID and send {formatPaise(duePaise)} from inside your app.
      </p>

      {utrEnding ? (
        <p role="status" className="w-full rounded-2xl bg-cream p-3 font-semibold">
          We have your UTR number ending {utrEnding}. We are checking the payment.
        </p>
      ) : null}
      <form
        aria-label="Tell us you have paid"
        className="flex w-full flex-col gap-3 border-t border-ink/10 pt-3 text-left"
        action={send}
        onSubmit={async (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const file = data.get("proof");
          if (file instanceof File && file.size > 0) data.set("proof", await shrinkImage(file));
          startTransition(() => send(data));
        }}
      >
        <input type="hidden" name="token" value={token} />
        <label className="flex flex-col gap-1 text-sm font-bold">
          {utrEnding ? "Wrong number? Enter the UTR again" : "After paying, enter the 12-digit UTR number"}
          <input
            name="utr"
            inputMode="numeric"
            maxLength={14}
            required
            autoComplete="off"
            className="h-12 rounded-2xl border border-ink/25 px-4 text-base font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold">
          Screenshot of the payment (optional)
          <input name="proof" type="file" accept="image/jpeg,image/png,image/webp" className="text-sm font-normal" />
        </label>
        <p role="alert" className="text-sm font-semibold empty:hidden">
          {pending ? "" : state.message}
        </p>
        <button type="submit" disabled={pending} className="min-h-12 rounded-full bg-ink font-bold text-white uppercase disabled:opacity-50">
          {pending ? "Sending…" : "Send UTR number"}
        </button>
      </form>
    </section>
  );
}
