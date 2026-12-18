import type { Metadata } from "next";

import { Policy } from "@/components/site/policy";

export const metadata: Metadata = { title: "Refunds" };

export default function RefundsPage() {
  return (
    <Policy title="Refunds">
      <p>Online orders are paid at the restaurant. This website takes no payments, so there is nothing to refund online.</p>
      <h2>Paying at the restaurant</h2>
      <p>If something is wrong with your food, please tell our staff while you are with us.</p>
      <h2>Still to be decided</h2>
      <p>The refund rules for online orders and UPI payments will be written here before online payment opens.</p>
    </Policy>
  );
}
