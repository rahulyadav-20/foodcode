# FOOD CODE

Website and management system for the restaurant. The full specification is in
[FOODCODE_PROMPT.md](FOODCODE_PROMPT.md). The old sample page is kept unchanged
in [legacy/index.html](legacy/index.html).

**Built so far:** Phase 1 (staff sign-in and menu management), Phase 2 (the
public website), Phase 3 (orders and kitchen), Phase 4 (table booking), Phase 8
(inventory and expenses) and Phase 9 (reports and growth). Phases 5, 6 and 7 are
not built as phases: there is no online payment, invoice, delivery or SMS yet,
and no customer notes or allergies.

## Folders

| Folder      | Holds                                                               |
| ----------- | ------------------------------------------------------------------- |
| `frontend/` | The website: public pages and admin screens (Next.js)               |
| `backend/`  | The database (Supabase): tables, access rules, menu loading, tests  |
| `legacy/`   | The old sample page, not used by the new site                       |

The admin screens' server code stays in `frontend/`, because that is where
Next.js runs it. There is no separate API server.

## Run it on your computer

You need Node 24 and Docker Desktop (running). Run these from this folder.

```bash
npm install
npm run db:start    # local Supabase; the first run downloads it
npm run setup       # writes the .env.local files from the local database
npm run seed        # loads the menu; safe to run again
npm run create-owner -- --email you@example.com --name "Your Name"
npm run dev
```

- Website: <http://localhost:3000>
- Staff sign-in: <http://localhost:3000/admin>

`create-owner` prints a generated password once. To choose your own, set
`OWNER_PASSWORD` for that command. `npm run db:stop` stops the database.

## The website

| Page              | What is on it                                                   |
| ----------------- | --------------------------------------------------------------- |
| `/`               | Opening animation, spinning table, wok, menu sections, visit    |
| `/menu`           | Search, veg and non-veg filter, Half and Full, flip book        |
| `/set-your-table` | Dishes on a table for four in 3D, or flat on weaker devices     |
| `/checkout`       | Dine-in or takeaway, name and mobile, then "Place order"        |
| `/order/...`      | A private link that follows the order as it is cooked           |
| `/book`           | Date, time, guests and a floor plan to choose a table           |
| `/booking/...`    | A private link that shows whether the booking is confirmed      |
| `/stop/...`       | A private link a customer uses to stop receiving offers         |
| `/t/...`          | What a table's QR code opens: the menu, with the table chosen   |
| `/contact`        | Address, hours, phone, email and map                            |
| `/privacy`, `/terms`, `/refunds` | **Drafts** for the owner to review               |

On a phone, the main links sit in a bar at the bottom, and a second bar shows the
order and its total.

Under **Admin → Website** the owner adds the address, phone, email, opening hours,
seating note and offers. Opening hours are shown only after they are saved there.

These sections stay hidden until there is something real to show:

| Section | Appears when                                                        |
| ------- | ------------------------------------------------------------------- |
| Offers  | An offer is added under Admin → Website                             |
| Feasts  | A feast is added under Admin → Feasts                               |
| Drinks  | A menu section with "Drinks" (or "Lassi", "Juice"…) in its name has a dish |
| Gallery | A dish has a photo                                                  |

There is no kitchen video, so that section shows a drawn, animated wok.

## Orders

1. A customer adds dishes, opens checkout and presses **Place order**. They pay at
   the restaurant.
2. The order appears under **Admin → Orders** without a refresh. Press
   **Turn sound on** once on each staff device to hear new orders.
3. Press **Accept**. It appears on **Admin → Kitchen**, where the cook presses
   **Start cooking** and then **Ready**.
4. At the counter, press **Payment received** and then **Complete**. An order
   cannot be completed until it is paid. Rejecting or cancelling needs a reason.

**Admin → POS** bills walk-in, phone and table orders, with a discount if needed.
They go straight to the kitchen.

The server works out every price, so a changed price from a browser is ignored,
and a double tap makes one order.

- **Opening hours decide when the website takes orders.** Until you change them
  under Admin → Website, it refuses orders outside 12:00 to 23:30.
- The owner can **Pause online orders** on the Orders screen.
- **Order on WhatsApp** appears at checkout once you add a WhatsApp number under
  Admin → Website. The order is saved first, then WhatsApp opens with the message
  typed; the customer still presses Send.
- **Delivery is not available yet.** It needs online payment (Phase 5). PIN codes
  and the charge can already be entered under Admin → Website.

## Table booking

1. A customer opens **Book**, picks the date, time and number of guests, chooses a
   free table and leaves a name and mobile number.
2. The booking appears under **Admin → Bookings** without a refresh, waiting for
   you to **Confirm** or cancel it. **Reply on WhatsApp** opens a typed message;
   you still press Send.
3. When the guests come, press **Arrived**. If they do not, press **No-show**.

- A booking holds its table for 2 hours. Change this under **Admin → Website →
  Booking length in minutes**.
- Two people can never book the same table for the same time; the database itself
  refuses the second.
- **Floor now** on the Bookings screen shows each table as free, reserved,
  occupied or billing. **Seat** a walk-in there, and **Free table** when they
  leave. Accepting a dine-in order also marks its table as occupied.
- Staff can take a phone booking with **Take a booking** on the same screen.
- Booking times follow your opening hours.
- Customers change or cancel a booking by calling or messaging you.

## The menu

47 dishes in 8 sections, typed from the printed menu card, each with a Half and a
Full price. Change prices, mark dishes sold out or add dishes under Admin → Dishes;
the website shows the change on its next load. `npm run seed` only adds what is
missing and never overwrites your changes.

Dishes show simple drawings until you add photos. Under **Admin → Dishes**, press
**Edit** on a dish. The **Photo** box is at the top: pick a picture, or take one
with the phone camera, then press **Upload photo**. JPEG, PNG and WebP work, and
large pictures are made smaller first.

## Tables

There is **one table, for 4 people**. Under **Admin → Tables** the owner can add
or rename tables, set where each one stands on the floor plan and print its QR
code. A code made while the site runs only on your computer points at your
computer, so print after the site is live.

## Inventory and expenses

1. **Admin → Inventory**: add each ingredient, in kg, litres or pieces, and the
   level to be warned at.
2. **Purchases**: enter what you buy and what it cost. This adds stock.
3. **Recipes**: say how much of each ingredient one plate needs. A Half left
   empty uses half of the Full amount.
4. When an order is accepted, its ingredients are taken from stock, once. On
   cancelling, staff choose to put them back or count them as wasted.
5. **Count and wastage**: record spoilt food, or type what is really on the shelf.

**Sell out by itself** (off at first) marks a dish sold out when there is not
enough stock for one plate. **Admin → Expenses** holds rent, gas, salaries and
other costs.

## Reports

**Admin → Reports** shows **1D, 3D, 7D and 30D**, each compared with the same
stretch just before. It covers sales by day, hour and order type, dishes,
ingredients, wastage, expenses, cancellations, bookings, coupons and attendance.
**Excel** and **CSV** download the same figures as the screen.

- A sale counts when **Payment received** is pressed.
- Profit is sales, less GST, ingredients used, wasted stock and expenses. It is
  only as good as what has been entered: an ingredient never entered as bought
  has no cost. Only the owner sees it.

## Coupons, points, feedback and campaigns

All under **Admin → Growth**.

- **Coupons:** percent or rupees off, with a smallest bill, a use limit and
  dates. Customers type the code at checkout; staff can type it in the POS.
- **Loyalty points:** **off until you turn them on**. The starting numbers
  (5 points for each ₹100, ₹1 a point, at least 50 to use) are examples to change.
  Points are used at the counter. The POS needs a 6-digit code first, which staff
  send from their WhatsApp and the customer reads back. Staff can see that code:
  an SMS sent by the system would be safer, and needs an SMS provider.
- **Feedback:** customers rate a completed order from their order link.
- **Campaigns:** write a message, then press **Send** beside each customer to
  open it in WhatsApp. Only customers who ticked the offers box at checkout or
  booking are listed, and every message ends with a link to stop. Nothing is
  sent by itself.

## Attendance

Staff press **Check in** and **Check out** under **Admin → Attendance**. The owner
and manager can see everyone's times and correct them.

## Staff roles

| Role         | Can use                                              |
| ------------ | ---------------------------------------------------- |
| Owner        | Everything                                           |
| Manager      | Everything except staff accounts and profit          |
| Cashier      | Overview, orders, POS, payments and bookings         |
| Kitchen      | Kitchen screen only: no prices or customer details   |
| Store keeper | Inventory only                                       |

Everyone records their own attendance.

Permissions are checked twice: by the server on every page and action
([frontend/src/lib/auth](frontend/src/lib/auth)), and by Row Level Security in
the database ([backend/supabase/migrations](backend/supabase/migrations)). Price,
staff and setting changes are logged by the database itself.

## Checks

```bash
npm run typecheck
npm run lint
npm test            # logic and database rules; needs the local database
npm run test:e2e    # builds, then drives Chrome through the screens
```

The browser tests use the Google Chrome installed on your computer. Tests that
write data refuse to run against a hosted database, and remove what they create.
They change a few settings while they run and then put them back, so **do not run
them while the restaurant is using the same database**.

Money is stored as whole paise. After changing a migration, run
`npm run db:reset` (this empties the local database) and `npm run db:types`.

## Put it on the internet

These steps have **not been tried yet**: they need your own accounts.

Before you start:

- Vercel's free plan is for non-commercial use only, so a restaurant needs a paid
  plan.
- A free Supabase project pauses when it is not used for a while.
- Customers could order, book a table and pay at the restaurant, but not pay
  online or get delivery yet.
- Reports do not subtract refunds: refunds come with Phase 5.
- Check the opening hours, and print table QR codes only after it is live.

Steps:

1. Create a project at supabase.com (the Mumbai region is closest).
2. Send the database structure to it:

   ```bash
   cd backend
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   ```

3. In the Supabase dashboard, turn **off** "Allow new users to sign up" and set
   the minimum password length to 10. `backend/supabase/config.jsonc` only
   applies to your computer.
4. Put the hosted project's URL and keys in `backend/.env.local`, then run
   `npm run seed` and `npm run create-owner` from the main folder. Both print
   which database they write to. Afterwards, delete `backend/.env.local` and run
   `npm run setup` to point back at your computer.
5. From the main folder, run `npx vercel login` and then `npx vercel`. When asked
   where the code is, answer `./frontend`.
6. In the Vercel project, add the variables listed in
   [frontend/.env.example](frontend/.env.example), then run `npx vercel --prod`.
   Never share the service role key.

The sign-in limit counts attempts made through this site. Also review Supabase's
own rate limits, which cover calls made to it directly.

## Details still needed

**8850819170** is saved as the WhatsApp number and as the number for SMS alerts
in the database on this computer, and the menu loader sets it on a new one. **No
SMS is sent yet**: that is Phase 5 and needs an SMS provider. It is not shown as
the number to call.

These are left empty, not invented: address, phone, email, delivery area and
charge (add them under Admin → Website), UPI ID and account name, GSTIN, FSSAI
number, printer size, domain name, logo and photos. UPI payment stays off until a
UPI ID exists. There is no screen yet for the payment and tax details.

## Please confirm

- **Egg rice prices.** As printed, egg rice costs more than chicken rice: Egg
  Fried Rice ₹150 (chicken ₹130), Egg Schezwan Rice ₹170 (₹140), Egg Trippel
  Rice ₹200 (chicken ₹180). Is that right?
- **Spelling.** "Egg Trippel Rice" is as printed; elsewhere it is "Tripple".
- **Name.** The menu card says "FOOD CODE"; the specification says "FOODCODE
  Kitchen & Bar". The site uses "FOOD CODE".
- **Opening hours.** 12:00 to 23:30 came from the old sample page, so the site
  says "to be confirmed" until you save the hours under Admin → Website.
- **GST.** Prices include tax, as the card says. The 5% rate needs your
  accountant's confirmation.

## Known small issue

Just after a dish is deleted, a screen reader announces the deleted dish's name
once instead of the new page title. This comes from Next.js's page announcer.
