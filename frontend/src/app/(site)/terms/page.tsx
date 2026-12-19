import type { Metadata } from "next";

import { Policy } from "@/components/site/policy";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <Policy title="Terms">
      <h2>The menu</h2>
      <p>
        Prices are in Indian rupees. Dishes can sell out, and prices can change. The price at the restaurant when you
        order is the one that applies.
      </p>
      <h2>Online orders</h2>
      <p>
        An order placed here is a request until we accept it. We may refuse or cancel it, for example if a dish has run
        out, and will give a reason. You pay at the restaurant, or by UPI where we offer it. An order paid by UPI is
        cooked only after we have checked that the money arrived. Ordering does not hold a table.
      </p>
      <h2>Delivery</h2>
      <p>
        Where we deliver, it is only within the distance from our restaurant, or to the PIN codes, shown at checkout. The delivery charge is shown before you order.
      </p>
      <h2>Coupons and points</h2>
      <p>
        A coupon works only within its dates and conditions, and cannot be exchanged for money. Loyalty points, when we
        run them, are used at the counter after we check a code sent to your phone.
      </p>
      <h2>Table bookings</h2>
      <p>
        A booking is a request until we confirm it. A table is held for a set time. Please tell us if you will be late
        or cannot come.
      </p>
      <h2>Allergies</h2>
      <p>Please tell our staff about any food allergy before you order.</p>
      <h2>Pictures</h2>
      <p>Drawings on this site show the kind of dish, not exactly how it is served.</p>
    </Policy>
  );
}
