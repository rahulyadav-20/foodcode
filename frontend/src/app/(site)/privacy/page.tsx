import type { Metadata } from "next";

import { Policy } from "@/components/site/policy";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <Policy title="Privacy">
      <h2>When you order</h2>
      <p>
        We keep your name, mobile number, what you ordered, your note to the kitchen and the time. Our staff see these to
        prepare your order and reach you about it. We do not take card or bank details.
      </p>
      <p>
        For a delivery we also keep the address and, the location you share: we use it to check the distance and give
        the delivery person directions. If you pay by UPI, we keep the UTR number you give us, and any payment
        screenshot you add is stored privately, where only our staff can see it. If you order on WhatsApp, the order,
        your name and number, and any delivery address are written into the message you send us.
      </p>
      <p>
        We send offers only if you tick the box for them. Every offer carries a link to stop them, or ask us and we will.
      </p>
      <p>
        We keep a record for each mobile number of its orders and any loyalty points. A coupon you use, and a rating or
        comment you leave about an order, are saved with that order.
      </p>
      <p>
        Your order has a private tracking link. Anyone you give it to can see what was ordered, but not your name or
        number.
      </p>
      <h2>When you book a table</h2>
      <p>
        We keep your name, mobile number, the date, time, number of guests, and any occasion or request you add. The
        booking’s private link shows the booking, but not your name or number.
      </p>
      <h2>What stays on your device</h2>
      <ul>
        <li>Your order list, so it is still there when you come back. “Clear the list” removes it.</li>
        <li>The link to your last order, and a scanned table number for a few hours.</li>
        <li>A note that you have seen the opening animation.</li>
      </ul>
      <h2>Allergies and preferences</h2>
      <p>
        If you tell us about an allergy or a preference, we may note it against your mobile number, so the kitchen can
        take care. Only our staff can see it.
      </p>
      <h2>Others involved</h2>
      <p>
        The company hosting this site keeps ordinary server records, such as IP addresses. When a map is shown on the
        Visit page, it comes from Google, under Google’s own privacy policy.
      </p>
      <h2>Staff</h2>
      <p>Restaurant staff sign in with an email address or mobile number and a password. Signing in uses cookies.</p>
      <h2>Changes</h2>
      <p>This page will be updated before any SMS or email service is connected.</p>
    </Policy>
  );
}
