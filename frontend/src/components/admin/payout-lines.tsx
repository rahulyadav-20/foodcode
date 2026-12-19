import type { Payout } from "@/lib/app-payout";
import { formatPaise } from "@/lib/money";

/** From the order value down to what the app pays, one line each. */
export function PayoutLines({ payout, total = true }: { payout: Payout; total?: boolean }) {
  const taken: [string, number][] = [
    ["GST (the app pays it)", payout.gst],
    ["Commission", payout.commission],
    ["Payment fee", payout.paymentFee],
    ["GST on fees", payout.feeTax],
    ["TDS", payout.tds],
  ];
  return (
    <dl className="text-sm">
      <div className="flex justify-between gap-3">
        <dt>Order value</dt>
        <dd className="tabular-nums">{formatPaise(payout.itemTotal + payout.gst)}</dd>
      </div>
      {taken
        .filter(([, paise]) => paise > 0)
        .map(([label, paise]) => (
          <div key={label} className="flex justify-between gap-3 text-muted-foreground">
            <dt>{label}</dt>
            <dd className="tabular-nums">−{formatPaise(paise)}</dd>
          </div>
        ))}
      {total ? (
        <div className="mt-1 flex justify-between gap-3 border-t pt-1 text-base font-bold">
          <dt>You get</dt>
          <dd className="tabular-nums">{formatPaise(payout.payout)}</dd>
        </div>
      ) : null}
    </dl>
  );
}
