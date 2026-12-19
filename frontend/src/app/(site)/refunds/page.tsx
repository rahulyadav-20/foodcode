import type { Metadata } from "next";

import { Policy } from "@/components/site/policy";

export const metadata: Metadata = { title: "Refunds" };

export default function RefundsPage() {
  return (
    <Policy title="Refunds">
      <h2>Paying by UPI</h2>
      <p>
        If we reject or cancel an order you have paid for, we send the money back by hand through UPI. Contact us if it
        has not reached you.
      </p>
      <h2>Paying at the restaurant or on delivery</h2>
      <p>If something is wrong with your food, please tell our staff as soon as you can.</p>
      <h2>Still to be decided</h2>
      <p>How long a refund takes, and when part of a bill is returned, will be written here by the restaurant.</p>
    </Policy>
  );
}
