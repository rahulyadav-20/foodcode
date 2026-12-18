# FOODCODE build prompt

How to use this file:
1. Give the AI coding tool Part A (master prompt) once, at the start.
2. Give it one phase prompt from Part B at a time.
3. Check the "Done when" list before moving to the next phase.

---

# Part A: Master prompt

You are building a complete, working restaurant website and management system for FOODCODE, an Indian kitchen and bar. It must use a real database and real logic. Do not build fake buttons, fake data on screens, or features that only look finished.

## A1. Starting point
- The folder contains `index.html`, an earlier single-page design. Move it unchanged to `legacy/index.html` and keep it.
- Use its menu (23 dishes), 4 feasts, prices in rupees, plate drawings and text as the first real content.
- Its address, phone and email are samples. Treat them as placeholders.
- Design reference: https://foodievyntara.netlify.app/. Follow its section order, layout ideas and style of motion. Do not copy its source code, images, videos, text, name or logo. Use FOODCODE branding and our own or licensed media.

## A2. Technology
- Next.js (latest stable, App Router), React, TypeScript in strict mode
- Tailwind CSS, shadcn/ui
- Framer Motion for animation, React Three Fiber for the 3D table only
- Supabase: PostgreSQL, Auth, Realtime, Storage
- Zod for validation, Recharts for charts, `qrcode` for QR codes
- Resend for email, an SMS provider such as MSG91 behind a replaceable interface
- Vitest for logic tests, Playwright for browser tests
- Local development with the Supabase CLI and Docker; hosting on Vercel

## A3. Customer website
- **Home:** loading animation (about 1.5 seconds, first visit only), rotating table hero, feasts, kitchen section with video, gallery, drinks, offers, booking call to action, footer.
- **Set your table:** choose dishes and place them on a 3D table. Show a 2D version on weak devices or when WebGL is unavailable. It uses the same cart as the menu.
- **Menu:** search, categories, veg/non-veg filter, options and add-ons, sold-out state. The flip-book is an extra view; the normal list is the main way to order.
- **Checkout:** dine-in, takeaway or delivery, as a guest with name and phone. Buttons: "Place order" and "Order on WhatsApp".
- **Payment:** exact-amount UPI QR, "Pay with UPI app" link, copy UPI ID, UTR entry, optional screenshot.
- **Track order:** private link with an unguessable token, live status.
- **Book a table:** date, time, guests, floor plan with real availability, occasion, requests.
- **Table QR:** `/t/[code]` opens the menu with the table already selected.
- **Information:** contact, map, privacy, terms, refund policy.

## A4. Admin panel at `/admin`
- **Dashboard:** today's sales, live orders, bookings, payments to verify.
- **Orders:** accept, reject, cancel, record refund, assign rider, reply on WhatsApp, sound alert.
- **POS:** walk-in, phone and table orders, discount, split bill, print, UPI QR.
- **Kitchen screen:** new, preparing, ready, with timers and large touch targets.
- **Tables and bookings:** free, reserved, occupied, billing; confirm, cancel, arrived, no-show.
- **Menu:** categories, dishes, photos, prices, sizes, add-ons, feasts, sold out.
- **Customers:** order and booking history, total spend, notes, allergies.
- **Day closing:** expected cash against counted cash; UPI total to match with the bank.
- **Settings:** hours, tables, UPI ID and account name, GST, delivery area and charge, offers, alert numbers, alerts on/off, pause ordering.

## A5. Staff roles
| Role | Access |
|---|---|
| Owner | Everything, including staff and settings |
| Cashier | POS, orders, payments, bookings, customers, day closing |
| Kitchen | Kitchen screen only; no prices or customer contact details |

Check the role on the server for every admin action, not only by hiding buttons. Only the owner can create staff accounts; there is no public sign-up.

## A6. Order rules
- Delivery: `payment_pending → accepted → preparing → ready → out_for_delivery → completed`
- Pay at shop: `waiting → accepted → preparing → ready → completed`
- Dine-in and takeaway customers may choose UPI or cash at the shop. A dine-in or takeaway order paid online by UPI starts at `payment_pending`.
- Delivery is UPI only. There is no cash on delivery.
- Payment status is stored separately from order status. An order cannot be completed until it is paid.
- Orders may be rejected or cancelled only with a reason. Reject any other status change on the server.
- Save every status change with staff member and time.
- Save the dish name, options and price inside each order line, so old orders never change.
- Use an idempotency key so a double tap creates only one order.
- Refuse orders when the restaurant is closed or paused, a dish is sold out, or the address is outside the delivery area.

## A7. UPI payment rules
- No payment gateway. Create the link in this form, with every value URL-encoded: `upi://pay?pa=<UPI ID>&pn=<name>&am=<amount>&cu=INR&tn=<order number>`
- The site cannot confirm a direct UPI payment by itself. Never mark an order paid because the customer says so, enters a UTR or uploads a screenshot.
- The customer enters a 12-digit UTR. Staff check the money in the UPI business app, then press "Payment received". Save who verified it and when.
- The database must block one UTR from being used for two payments.
- Unverified UPI orders never reach the kitchen. Remind staff after 15 minutes; do not cancel automatically.
- Refunds are sent by hand from the UPI app and recorded with amount, reference, reason and staff member.
- Keep payment code behind an interface, so a gateway can be added later.

## A8. WhatsApp
- Save the order first, then open `https://wa.me/<number>?text=<encoded message>` with the order number, items, total, order type and tracking link.
- If the customer does not press Send, the order must still be visible in admin.
- Staff replies use ready-made messages through the same kind of link. Do not use unofficial WhatsApp automation.

## A9. SMS and email
- Events: new order and new booking to the restaurant; accepted, ready or out for delivery, cancelled, and booking confirmed to the customer.
- Use a test mode that records messages without sending until provider keys and DLT-approved templates are added.
- Record each message as queued, sent, delivered or failed. Retry failures a limited number of times. Send only once per event.
- A failed message must never stop or undo an order.

## A10. Booking rules
- A booking lasts 2 hours by default; make this a setting.
- Prevent overlapping bookings for one table with a PostgreSQL exclusion constraint, not only with application code.
- Check guests against table seats, opening hours and past times.
- If a table was just taken, show a clear message and the remaining tables.

## A11. Bills and GST
- Store money as whole paise. Calculate prices, discounts, delivery charges and GST only on the server.
- The GST rate and whether prices include it are settings. Start with 5%, shown as CGST and SGST, marked for the owner's accountant to confirm.
- Invoice numbers are continuous in each Indian financial year and safe when two bills are made together.
- Invoices are never edited or deleted. A cancelled invoice keeps its number and reason.
- Print layouts for 58 mm and 80 mm thermal paper, including GSTIN and FSSAI number from settings.

## A12. Database
- Menu: `categories`, `menu_items`, `item_options`, `feasts`, `feast_items`
- Orders: `orders`, `order_items`, `order_status_history`, `payments`, `refunds`, `invoices`, `deliveries`
- Customers: `customers`, `addresses`, `customer_notes`
- Tables: `restaurant_tables`, `table_sessions`, `reservations`
- Management: `staff`, `settings`, `offers`, `notifications`, `cash_closings`, `activity_logs`
- Phase 8: `ingredients`, `recipes`, `stock_movements`, `suppliers`, `purchases`, `purchase_items`, `stock_counts`, `expenses`
- Phase 9: `coupons`, `loyalty_transactions`, `feedback`, `campaigns`, `attendance`

Make all changes through migration files. Create later tables only in their phase. Place an order, its lines and its first status in one transaction.

## A13. Security and privacy
- Enable Row Level Security on every table. Public visitors may read only the active menu and public settings. They create orders and bookings only through server routes.
- Keep the Supabase service key and provider keys on the server. Provide `.env.example`; never commit real keys.
- Validate all input with Zod. Rate-limit checkout, booking, UTR and login routes.
- Keep payment screenshots in a private storage bucket; check file type and size.
- Phone numbers are not verified, so never show saved customer history or addresses at checkout.
- Ask separately for permission to send marketing messages.
- Log payment approvals, refunds, discounts, price changes and setting changes.

## A14. Design and quality
- Mobile first; also check tablet and desktop. Simple English, prices in ₹, time zone Asia/Kolkata.
- Accessible: keyboard use, visible focus, labels, good contrast, reduced-motion support.
- Load 3D only when needed. Optimise images. Ordering must stay fast on a normal phone.
- Every screen needs loading, empty, error and success states.
- Add page titles, social preview, sitemap and restaurant structured data.

## A15. How to work
- Build only the phase you are given. First inspect the current code, then give a short plan.
- Mark missing business details clearly as placeholders and list them. Never invent a UPI ID, GSTIN, FSSAI number or phone number.
- A placeholder UPI ID must disable UPI payment and show a warning in admin.
- Run type checking, lint, tests and a production build at the end of each phase. Open the changed pages in a browser.
- Report what works, what failed and what was not tested. Do not call something finished if it was not checked.
- Ask before deploying, using a paid service, sending real messages or deleting data.

---

# Part B: Phase prompts

## Phase 1: Foundation and menu management
Following the master prompt, build Phase 1. Move the old page to `legacy/`. Create the Next.js project, Git repository, local Supabase setup and first migrations for staff, settings, menu and activity logs. Import the dishes and feasts from the old page with a repeatable seed script. Build staff login, the three roles, the admin layout, and full management of categories, dishes, photos, options, feasts and sold-out state.

**Done when**
- The owner can log in, change a price and still see it after a refresh.
- The kitchen role cannot open or call menu management.
- All 23 dishes and 4 feasts are in the database.

## Phase 2: Website design
Build the customer website using the database menu: home page, rotating hero, menu with search and filters, flip-book, set-your-table in 3D and 2D, gallery, drinks, offers, contact and policy pages. Build the shared cart. Mark policy text as a draft for the owner to review.

**Done when**
- A price changed in admin appears on the website.
- A sold-out dish cannot be added.
- The site works on a 360 px wide phone, with reduced motion, and without WebGL.

## Phase 3: Orders and kitchen
Build checkout, order creation, the private tracking page, "Order on WhatsApp", table QR codes, live admin orders with sound, POS, kitchen screen, delivery area check and rider assignment. Build the status rules from A6. Add the payment status fields now. Until Phase 5, offer only pay-at-shop orders on the website, and show delivery as not yet available.

**Done when**
- An order from a phone appears in admin without a refresh and then on the kitchen screen.
- A changed price sent from the browser is ignored by the server.
- A double tap creates one order, and invalid status changes are refused.

## Phase 4: Table booking
Build table setup, the customer floor plan, booking, and the admin booking list and live floor plan. Connect walk-in table sessions, so an occupied table is not offered for the current time.

**Done when**
- Two requests for the same table and time, sent together, create only one booking.
- Staff can confirm, cancel, mark arrived and mark no-show.

## Phase 5: Payment, bills and alerts
Build UPI payment and verification from A7, cash payment at the shop, split payment, refund records, GST invoices, thermal printing, day closing, and SMS and email alerts in test mode. Turn on delivery orders.

**Done when**
- A UPI order does not reach the kitchen until staff verify it.
- A repeated UTR is refused.
- Two bills made together receive different, continuous numbers.
- A failed SMS does not affect the order.
- Day closing matches the day's test orders.

## Phase 6: Customers and dashboard
Build customer profiles from phone numbers, with history, spend, notes and allergies. Build the sales dashboard: sales by day, hour, dish, order type and payment type, with date filters. Count only paid orders and subtract refunds.

**Done when**
- Dashboard totals match a manual calculation from the test orders.
- The same phone written with or without +91 creates one customer.

## Phase 7: Testing and launch
Run browser tests for ordering, payment verification, booking and roles. Review security rules, speed and accessibility. Prepare the live Supabase and Vercel projects, domain, backups, error monitoring, and a short staff guide. Test restoring a backup. List every placeholder still left. Ask the owner before deploying.

**Done when**
- All tests and the production build pass.
- No placeholder or test data is visible on the live website.
- The owner completes one small real UPI order, one cash order and one booking on the live website.

## Phase 8: Inventory and expenses
Build ingredients with units, recipes, suppliers, purchases, wastage, stock counts and expenses. Deduct ingredients once, when an order is accepted. On cancellation, staff choose to return the stock or record wastage. Record every change in `stock_movements`. Add low-stock alerts and an optional automatic sold-out setting.

**Done when**
- One accepted order reduces the correct ingredients exactly once.
- Current stock equals the total of its movements.

## Phase 9: Analytics and growth
Build reports for profit, ingredient cost, menu performance, returning customers, preparation time, cancellations, no-shows and wastage, with CSV and Excel export. Add coupons, loyalty points, feedback, campaigns, attendance, and the manager and store-keeper roles. The manager gets everything except staff accounts and profit reports; the store keeper gets inventory only. Require phone verification before loyalty points are used. Send campaigns only to customers who agreed, with a way to stop.

**Done when**
- Exported totals match the screen.
- A customer without permission never receives a campaign.
- Loyalty points cannot be used twice.

---

# Part C: Details the owner must fill in

| Detail | Value |
|---|---|
| WhatsApp order number | |
| SMS alert numbers | |
| Business UPI ID | |
| UPI account name | |
| Address, phone, email | |
| Opening hours | |
| Tables and seats | |
| Delivery area and charge | |
| GSTIN | |
| FSSAI number | |
| Bill printer size (58 or 80 mm) | |
| Domain name | |

Also provide the logo, food and restaurant photos, and the final menu with prices. Never write passwords or secret keys in this file.
