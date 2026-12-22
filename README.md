# FOOD CODE

Website and management system for the restaurant. The full specification is in
[FOODCODE_PROMPT.md](FOODCODE_PROMPT.md). The old sample page is kept unchanged
in [legacy/index.html](legacy/index.html).

**Built so far:** Phase 1 (staff sign-in and menu management), Phase 2 (the
public website), Phase 3 (orders and kitchen), Phase 4 (table booking), Phase 5
(payments, bills and delivery), Phase 6 (customers and sales), Phase 8 (inventory
and expenses) and Phase 9 (reports and growth). Of Phase 7 (going live), backups,
the error list and the [staff guide](docs/staff-guide.md) are done; **the site is
not on the internet yet**. SMS and email are in test mode: nothing is really sent.

## Folders

| Folder      | Holds                                                               |
| ----------- | ------------------------------------------------------------------- |
| `frontend/` | The website: public pages and admin screens (Next.js)               |
| `backend/`  | The database (Supabase): tables, access rules, menu loading, tests  |
| `docs/`     | The staff guide                                                     |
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
npm run create-owner -- --email you@gmail.com --name "Your Name" --phone 98XXXXXXXX
npm run dev
```

- Website: <http://localhost:3000>
- Staff sign-in: <http://localhost:3000/admin>

`create-owner` prints a generated password once. To choose your own, set
`OWNER_PASSWORD` for that command. `npm run db:stop` stops the database.

### Keep the database to this computer

The local database uses keys and passwords that are the same on every computer,
and Docker opens it to the whole Wi-Fi unless told not to. Set this once:

1. Docker Desktop → **Settings → Resources → Network → Port binding behavior** →
   **Localhost only**, then apply and let Docker restart. This also applies to
   any other containers on the computer.
2. `npm run db:stop`, then `npm run db:start`. Your data stays.

Phones on the same Wi-Fi still use the website at this computer's address
(`http://192.168.x.x:3000`). They never talk to the database: their staff
screens ask the website for new orders every 4 seconds, while this computer hears
of them at once. To check, `http://192.168.x.x:54323` should not open on a phone.

## Online database (Supabase)

The website remembers what visitors see (menu, offers, shop open or closed) for
15 seconds, so pages open without waiting on the database. A change saved in
admin shows on the next visit. A change typed straight into Supabase shows a
little later. `SITE_CACHE_SECONDS` in `frontend/.env.local` sets the time; `0`
turns it off. On Vercel it is off.

The website can use a Supabase project online instead of the laptop. The three
values in `frontend/.env.local` and `backend/.env.local` decide which; the laptop
ones are kept in `.env.laptop` beside them. Restart `npm run dev` after changing.

To set up an empty project: `npx supabase login`, then in `backend`,
`npx supabase link --project-ref <ref>` and `npx supabase db push --linked`. Turn
off **Allow new users to sign up** under Authentication.

- `npm run backup` saves the database the website uses, with its photos. Online
  it needs the sign-in above and Docker running. Do it often.
- `npm run restore` only works on the laptop's database. Restoring into the
  online one is not built.
- Data added online is not copied back to the laptop.
- The tests run only on a local database and refuse an online one.

## The website

| Page              | What is on it                                                   |
| ----------------- | --------------------------------------------------------------- |
| `/`               | Opening animation, spinning table, wok, menu sections, visit    |
| `/menu`           | Search, veg and non-veg filter, Half and Full, flip book        |
| `/set-your-table` | Dishes on a table for four in 3D, or flat on weaker devices     |
| `/checkout`       | Dine-in, takeaway or delivery, name and mobile, then order      |
| `/order/...`      | A private link to pay by UPI and follow the order               |
| `/book`           | Date, time, guests and a floor plan to choose a table           |
| `/booking/...`    | A private link that shows whether the booking is confirmed      |
| `/stop/...`       | A private link a customer uses to stop receiving offers         |
| `/t/...`          | What a table's QR code opens: the menu, with the table chosen   |
| `/contact`        | Address, hours, phone, email and map                            |
| `/privacy`, `/terms`, `/refunds` | **Drafts** for the owner to review               |

On a phone, the main links sit in a bar at the bottom, and a second bar shows the
order and its total.

Under **Admin → Settings → Website** the owner adds the address, phone, email, opening hours,
seating note and offers. Opening hours are shown only after they are saved there.

These sections stay hidden until there is something real to show:

| Section | Appears when                                                        |
| ------- | ------------------------------------------------------------------- |
| Offers  | An offer is added under Admin → Settings → Website                             |
| Feasts  | A feast is added under Admin → Feasts                               |
| Drinks  | A menu section with "Drinks" (or "Lassi", "Juice"…) in its name has a dish |
| Gallery | A dish has a photo                                                  |

There is no kitchen video, so that section shows a drawn, animated wok.

## Orders

1. A customer adds dishes, opens checkout and presses **Place order**. They pay at
   the restaurant, or by UPI once you have saved a UPI ID.
2. The order appears under **Admin → Orders** without a refresh. Press
   **Turn sound on** once on each staff device to hear new orders. A new order
   sets off a siren: ordinary for 5 seconds, then loud, until someone deals with
   it or presses **Stop siren**. An Android phone also vibrates once the siren is
   loud; iPhones do not allow websites to vibrate. Keep the screen awake and the volume up: a web
   page cannot ring a locked phone.
3. Press **Accept**. It appears on **Admin → Kitchen**, where the cook presses
   **Start cooking** and then **Ready**.

   Each order has a **cooking time of 10 minutes**. The cook changes it with
   **−5 min** and **+5 min**, before or while cooking. A countdown starts with
   **Start cooking** and turns red when the time is up; the kitchen also rings if
   **Turn sound on** was pressed. Adding time to a late order counts from now.
   The customer's order page shows the waiting time as a large countdown, and
   the counter and rider screens show it too.
4. At the counter, press **Payment received** and then **Complete**. An order
   cannot be completed until it is paid. Rejecting or cancelling needs a reason.

**Admin → Counter** bills walk-in, phone and table orders, with a discount if needed.
They go straight to the kitchen.

The server works out every price, so a changed price from a browser is ignored,
and a double tap makes one order.

- **Open shop and Close shop** are on Overview and Orders, for the owner and
  manager. Closed means the website takes no orders. Counter orders still work.
- The button decides: opening hours are only shown, and used for table booking.
  To also stop website orders outside those hours, tick **Also stop website orders
  outside these hours** under Admin → Settings → Website.
- **Order on WhatsApp** is for delivery only. It appears once you add a WhatsApp
  number under Admin → Settings → Website. The order is saved first, then WhatsApp opens with
  the message typed; the customer still presses Send. Dine-in and takeaway orders
  are placed on the website.
- A customer who picks UPI on a phone is sent to their UPI app after ordering.
  **Use a business (merchant) UPI ID**: GPay, PhonePe and Paytm often refuse a
  payment started by a link to a personal ID. The page also shows a QR code and
  **Copy UPI ID**; a computer is shown only those two. The site cannot tell that
  money arrived: check it in your bank app, then press **Payment received**.

## Counter: speaking, bill only and kitchen tickets

- **Speak order** (Counter screen) listens through the browser's microphone and turns
  what it hears into dishes: "2 chicken fried rice, 1 half veg hakka noodles", in
  English, Hinglish or Hindi. You check the list, then press **Add to the bill**.
  Anything it is not sure of is marked, with the closest dishes to pick from. You can
  also type the words and press **Read**, which works in any browser. The microphone
  needs Chrome or Edge (or a recent Safari). **Chrome sends the sound to Google to turn it into words.** The
  words are matched to your menu on this website, nothing else is kept.
- **Print KOT** (kitchen order ticket) appears after **Send to kitchen**, and as a **KOT**
  button on each order in Orders. It prints on the 58 or 80 mm roll chosen in
  Settings, with no prices, and shows the table, the allergy and the note.
  The Kitchen screen still shows every order, as before.
- **Bill only, no kitchen** (walk-in and phone orders) is for drinks and packed food:
  it is paid at once, finished at once, never reaches the kitchen and has no KOT.
  It still gets a bill number and takes stock off like any sale. It cannot be used
  for table, app or delivery orders.

## Kitchen tickets that print by themselves (Printer screen)

Every order that reaches the kitchen is printed as a KOT on its own, with no print window:
a counter order, an app order, and a website order once it is accepted. A bill-only sale
has no KOT. Each computer or phone has its own setting, because each has its own printer:
**Admin → Settings → Printer** (owner, manager, cashier and kitchen). Keep this website open on the
device that has the printer. Its top bar shows a printer button, green when all is well and
red when something needs doing. A ticket is taken by one device at a time and marked done
once printed (table `kot_prints`), so two devices never print the same ticket. Orders
accepted in the last 45 minutes and not yet printed are printed when a printer is first
switched on. The paper width (58 or 80 mm) is in Settings.

Four ways to reach the printer. Choose one on the Printer screen, then press **Print a test
ticket**:

- **Print window.** Uses a printer installed on the computer. Silent when Chrome is started
  with `--kiosk-printing` (steps on the Printer screen, for Windows and Mac).
- **USB printer, straight from Chrome** (WebUSB), **Serial printer** (Web Serial: a COM-port
  printer, or a Bluetooth printer paired to the computer) and **Bluetooth printer (Low
  Energy)**. Chrome sends the ticket itself, in ESC/POS. Chrome or Edge only. On Windows a
  USB printer is usually held by Windows' own driver, which Chrome cannot take over:
  use Print window, or give it a WinUSB driver (the free Zadig program). The browser asks
  once to allow the printer; after a reload a Bluetooth printer is connected again with
  one tap on the red printer button (browsers insist on a tap).
- **Network (Wi-Fi or cable) printer.** A website cannot reach a printer on your network,
  so a small helper, [frontend/public/foodcode-printer.mjs](frontend/public/foodcode-printer.mjs)
  (Node.js 18 or newer, nothing else to install), runs on one computer that stays on.
  The owner makes a key on the Printer screen (shown once; only its hash is kept), then
  runs `node foodcode-printer.mjs --site https://your-site --key fcp_… --printer 192.168.1.50`.
  It sends tickets to port 9100. `--test` prints a test slip, `--once` checks once.
  A new key ends the old one; **Turn it off** removes it. Wrong keys are limited to 30
  per 10 minutes per address.

Tickets show no prices. Letters outside plain English are shown as their nearest plain
letters, because cheap printers cannot print Hindi or accents.

## The counter without internet

When the internet drops, the Counter screen keeps taking orders (production site only: it
needs the browser's service worker, [frontend/public/foodcode-sw.js](frontend/public/foodcode-sw.js)):

- The Counter page and its files are kept in the browser after the first visit while online,
  so the page opens even with no internet. The kept copy is only used when the website
  cannot be reached, and it is cleared when the sign-in screen is shown.
- **Send to kitchen** or **Bill only** then saves the order on that device with a
  temporary number (`OFF-1`, `OFF-2`…) and clears the bill for the next customer. If this
  device has a printer set up, the kitchen slip prints at once with that number, and the
  order is marked printed so it is not printed again later.
- A banner lists the saved orders. They are sent oldest first as soon as the website
  answers (immediately when the internet returns, otherwise every 15 seconds, or press
  **Send now**). The same key is used each time, so an order that did arrive the first
  time is never made twice. The order note says where it came from ("Taken offline as
  OFF-3, slip already printed").
- If the website refuses a saved order (a dish sold out meanwhile, for example), it is set
  aside with the reason, for a person to **Try again** or **Delete**.

What it cannot do: **coupons and points need the internet**, so an order with either is not
saved (the bill stays on screen). A real order number, the bill number and the kitchen
screen only exist after the order is sent: with no printer on this device, tell the
kitchen yourself. If the connection hangs after the order has already arrived, the slip
can come out twice (the order itself never does). Saved orders live in that browser:
clearing the browser's data, or a different computer, loses them. Up to 200 can be saved.
Reports and stock count an order only after it is sent.

## Discount

Under **Admin → Discounts**, tick **Discount is on**, type a percentage and press
**Save discount**. You can also set:

- **Most taken off in ₹**, the discount cap. Empty means no limit.
- **Only on bills of at least ₹**. Empty means every bill.

While it is on:

- The home page and the menu show it, and it comes off the bill by itself. No
  code is needed. While it is off, nothing about it is shown.
- It applies to website, WhatsApp and counter orders. It is not taken off Swiggy,
  Zomato or Toing orders, or off the delivery charge.
- **A bill gets one discount.** If a customer types a coupon code, they get the
  code or this discount, whichever saves more. A code that loses is not used up.
- A cashier can still type an extra amount at the counter. It is recorded in the
  activity log.
- GST is counted on the price after the discount.
- Orders already placed keep their price.

## Swiggy, Zomato and Toing orders

There is no automatic link: staff type each order in from the partner tablet.

1. **Admin → Counter**: add the dishes, then choose **Swiggy**, **Zomato** or
   **Toing**.
2. Type the **order number** and the **Order value** shown in that app (what the
   customer paid, with GST).
3. The bill shows what the app takes and **what you get**. Press **Send to
   kitchen**. Stock comes down and the kitchen sees the app's name and number.

The sum, starting from the order value:

| Taken off | Swiggy | Toing |
| --- | --- | --- |
| GST on food, kept by the app | 5% | 5% |
| Commission | 26% of the order value | 15% of the item total |
| Payment fee | none | 2% of the item total |
| GST on those two fees | 18% | 18% |
| TDS | 0.1% of the item total | 0.1% of the item total |

"Item total" is the order value without the 5% GST. On a ₹375.90 Swiggy order
you get ₹242.32; on a ₹325.25 Toing order, ₹247.31.

- These rates come from one payout screen of each app. Check them against more
  orders, and change them under **Admin → Settings → Delivery apps** if an app
  changes them. Zomato's are empty until you enter them.
- It is an expected figure. Complaint charges, cancellation charges, ads and other
  deductions are not predicted.
- An order keeps the sum worked out when it was typed in.
- It counts as paid through the app, so it is not in your cash or UPI totals.
- No GST of yours is counted and no bill is made, because the app bills its
  customer. Please confirm this with your accountant.
- If the app cancels the order, cancel it here too.
- Do not also add the app's commission under **Expenses**: it is already taken off.

## Settings

**Admin → Settings** holds the UPI ID (owner only), GSTIN, FSSAI number, GST rate,
bill paper size, delivery, delivery app rates and alerts. A row of tabs at the top
takes you to the other things set up once: **Printer**, **Website** and **Tables**.
Each person sees the tabs they may open (the kitchen and cashier see only Printer).

## Delivery riders

Make a login for each rider under **Admin → Staff**, with the role **Delivery
rider**. On their phone they sign in at `/admin` and get one screen,
**Deliveries**:

- **Being cooked**, **Ready to pick up** and **On the way**, with the address,
  **Directions**, the dishes and the cash to collect.
- A delivery shows on every rider's screen until one presses **Picked up**. Then
  it is theirs alone, and they see the customer's name and a **Call** button. To
  give it to one rider from the start, open **Assign a rider** on the order.
- **Delivered** finishes the order. For cash on delivery the button says how much,
  and records that the rider took it. The top of the screen adds up today's cash,
  so collect it from them before you close the day.
- Press **Turn sound on** to hear when food is ready.

For someone without a login, type their name and number under **Assign a rider**
and press **Send to rider on WhatsApp**: the message has the customer, the
address, the directions and what to collect. You press Send in WhatsApp.

The owner and manager can open **Deliveries** too, and see every rider's.

## Delivery

An address is accepted if **either** of these is true:

- it is inside a circle around the restaurant, **3.5 km** unless you change it, or
- its **PIN code** is on your list.

- **Admin → Settings → Delivery** holds the restaurant's place on the map, the
  distance, the PIN codes, the delivery charge and a smallest food total. Delivery
  is off until there is a place or a PIN code.
- Every delivery order needs the customer to press **Share my location**, so the
  delivery person can be given directions. Then it is accepted if they are near
  enough or their PIN code is listed. The distance is a straight line, not the
  road. A customer who blocks location can still choose takeaway.
- A PIN code is only what the customer types, so a far address can use a listed
  one. Read the address before you accept.
- The order shows how far it is and a **Directions** link. See **Delivery
  riders** below for how it reaches the rider.
- **Stop delivery** and **Start delivery** are beside the shop buttons.
- **A phone shares its location only with a secure (https) site.** Until the site
  is published, delivery can be ordered only from this computer.
- The location comes from the customer's device and can be faked. Check the
  address before you accept.

Choose how customers order:

| Choice              | What the customer does                                      |
| ------------------- | ----------------------------------------------------------- |
| "Place order"       | Orders on the website and pays by UPI                       |
| "Order on WhatsApp" | WhatsApp opens with every dish, the total and the address   |

You can turn on one or both. A WhatsApp order is saved in Admin → Orders first, so
it is not lost if the customer never presses Send. **Cash on delivery** is a
separate tick box, off at first (the specification says delivery is UPI only).

With no UPI ID saved, only WhatsApp orders (or cash, if allowed) work: send your
payment details in the chat, then press **Payment received**.

## Payments, bills and day closing

- **UPI.** The customer sees a QR code for the exact amount and can send the
  12-digit UTR number and a screenshot. **Check the money in your own UPI app**,
  then press **Payment received**. Until then the order does not reach the kitchen.
  The same UTR cannot be used twice. A payment waiting over 15 minutes is marked
  on the Orders screen; nothing is cancelled by itself.
- **Split payment.** On an order, open **Split or pay another way** to record part
  in cash and part by UPI.
- **Refunds.** Send the money from your UPI app or the cash drawer, then press
  **Refund** and record the amount and reason.
- **Bills.** A bill gets its number when an order is paid, or when you press
  **Bill**. Numbers run on through each April-to-March year. Bills cannot be
  changed or deleted; a cancelled order's bill is marked cancelled. Print on 58 mm
  or 80 mm paper.
- **Day closing.** **Admin → Closing** shows the cash that should be in the drawer
  and the UPI money to match with your bank. Count the cash and press **Close day**.
- **A day ends at 3 in the morning**, India time, because you are open until then.
  Money taken at 1 am counts with the evening before: in day closing, reports, the
  Overview, today's lists, attendance, a coupon's dates and the rider's cash. A
  table is still booked for the date on the calendar.

## Customers

**Admin → Customers** lists everyone who has ordered or booked with a mobile
number. +91 98765 43210 and 9876543210 are one person. Open someone to see what
they have spent (money received less refunds), their orders and bookings, and to
save **Allergies** and **Notes**. Search by name or number.

An allergy shows in red on the kitchen ticket and on the order at the counter,
for every order from that number. Notes are not shown in the kitchen. It depends
on the number: an order without one, or from another phone, shows no warning, so
staff should still ask. The website never shows a customer their saved history.

## SMS and email alerts

Turn on **Write alerts** under **Admin → Settings**. The system then writes a
message for you when a web order or booking arrives, and for the customer when an
order is accepted, ready, on its way or cancelled, or a booking is confirmed. The
list on the same screen shows them as **Test only, not sent**. Real sending needs
an SMS or email provider and DLT-approved templates.

## Table booking

1. A customer opens **Book**, picks the date, time and number of guests, chooses a
   free table and leaves a name and mobile number.
2. The booking appears under **Admin → Bookings** without a refresh, waiting for
   you to **Confirm** or cancel it. **Reply on WhatsApp** opens a typed message;
   you still press Send.
3. When the guests come, press **Arrived**. If they do not, press **No-show**.

- A booking holds its table for 2 hours. Change this under **Admin → Settings → Website →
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

### Import a menu

**Admin → Dishes → Import a menu** adds many dishes at once.

- **CSV file** (works with nothing extra). Columns: `Category, Name, Diet, Half,
  Full`. Diet and Half may be left out. **Download an example CSV** on the screen
  shows the shape. A spreadsheet can be saved as CSV.
- **Photo or PDF of a menu** is read by Claude. It needs `ANTHROPIC_API_KEY` in
  the website's settings (Vercel → Environment Variables, and `frontend/.env.local`
  on this computer). Without it, the screen says so and only CSV works. It costs a
  few rupees for each picture and is limited to 8 pictures an hour for each person.
  `ANTHROPIC_MENU_MODEL` can name a different model. Pictures can be up to 3.5 MB.
- You always see the list first. Take out or change any dish, then press **Add**.
  Dishes already on the menu (same name) are never changed. New sections are made.
  Check the prices: a photo can be misread.

Dishes show simple drawings until you add photos. Under **Admin → Dishes**, press
a dish's name. The **Photo** box is at the top: pick a picture, or take one
with the phone camera, then press **Upload photo**. JPEG, PNG and WebP work, and
large pictures are made smaller first.

## Tables

There is **one table, for 4 people**. Under **Admin → Settings → Tables** the owner can add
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
other costs. Purchases count there too, without typing them again.

The staff screens can be white or dark. They follow the computer until
**White screen** or **Dark screen** at the top is pressed, and that device keeps
the choice.

## Reports

**Admin → Reports** shows **1D, 3D, 7D and 30D**, each compared with the same
stretch just before. It covers sales by channel, day, hour and order type, each
delivery app's deductions, dishes, ingredients, wastage, inventory purchases (by
day and by item), expenses, cancellations, bookings, coupons and attendance. **Excel** and **CSV** download the same figures
as the screen.

Under the period, choose **All orders** or any mix of **Dine-in, Takeaway,
Delivery, Swiggy, Zomato and Toing**. Takeaway means your own takeaway orders, not
the apps'. For a choice of channels, expenses, purchases, bookings and attendance
are left out, because they belong to the whole restaurant.

- A sale counts when **Payment received** is pressed.
- Profit is sales, less refunds, GST, delivery app deductions and expenses.
  Expenses include inventory purchases, counted on the day they are bought, so a
  big shopping day can show a loss. Only the owner sees profit. For a choice of
  channels it is called "Left after food and app fees", and takes off the
  ingredients those orders used instead: an ingredient never entered as bought
  has no cost there.

## Coupons, points, feedback and campaigns

All under **Admin → Discounts**, with the discount above.

- **Coupons:** percent or rupees off, with a smallest bill, a use limit and
  dates. Customers type the code at checkout; staff can type it at the Counter. The
  code box is shown only while some code can be used.
- **Loyalty points:** **off until you turn them on**. The starting numbers
  (5 points for each ₹100, ₹1 a point, at least 50 to use) are examples to change.
  Points are used at the counter. The Counter screen needs a 6-digit code first, which staff
  send from their WhatsApp and the customer reads back. Staff can see that code:
  an SMS sent by the system would be safer, and needs an SMS provider.
- **Feedback:** customers rate a completed order from their order link.
- **Campaigns:** write a message (or start from a ready-made one), choose who gets
  it, then press **Send next** to open WhatsApp for one customer after another, or
  **Send on WhatsApp** beside a name. Groups: **Everyone**, **New** (joined in the
  last 30 days), **Regulars** (3 or more paid orders in 90 days), **Not seen for a
  while** (last order over 30 days ago) and **Big spenders** (₹2,000 or more in all).
  `{name}` in the message becomes the customer's first name. Only customers who
  ticked the offers box at checkout or booking are listed, and every message ends
  with a link to stop. Nothing is sent by itself: you press Send in WhatsApp each time.
  This is the free way. Sending to everyone at once needs the paid WhatsApp Business
  API (about ₹0.86 a message plus a provider's fee, and approved templates).
- **Google** (Admin → Google): save the link guests use to review you on Google, then
  print its QR code, send a guest the review message on WhatsApp, draft a reply to
  a review (by stars), and copy ready words for your Google profile description. It
  does not change your Google profile for you: Google's API needs an approved
  application and your sign-in, so you paste the text there yourself.

## Protection against bots

- One address may open 600 pages and send 90 forms a minute, and everyone
  together 3000 requests; after that the answer is "Too many requests" (429).
  Orders, bookings, coupons and sign-in have tighter limits of their own.
- At most 3 website orders from one number and 25 in all can wait for staff, and
  3 and 15 unconfirmed bookings. Past that the customer is asked to call. The
  numbers are in [frontend/src/lib/web-queue.ts](frontend/src/lib/web-queue.ts).
- Visitors cannot write to the database directly.

A large attack (DDoS) cannot be stopped by the website itself: it has to be
filtered before it arrives, by Cloudflare or the hosting company. Behind
Cloudflare, set `CLIENT_IP_HEADER=cf-connecting-ip`.

## Attendance

Staff press **Check in** and **Check out** under **Admin → Attendance**. The owner
and manager can see everyone's times and correct them.

## The Database screen (owner only)

**Admin → Database** shows what is stored, for the owner alone.

- **Tables:** open a table, search it, open a row, then **Save changes** or
  **Delete row**. Before a delete it says what else goes with the row; deleting an
  order also removes its items, payments and refunds, so day and report totals
  change.
- **Query:** ready questions, or your own SQL, with **Download CSV**. A query can
  only read: the database runs it as a role with no right to write. Logins and
  passwords are out of its reach.
- **History:** every edit and delete made there, with the values from before.
  There is no undo button; a backup puts everything back.
- Bills, the activity log and staff accounts can only be looked at. The usual
  rules still apply, such as an order's amounts never changing.

Use the normal screens when they can do the job: they also keep stock, bills and
totals in step, and this screen does not. Keep the owner signed out on shared
devices.

## Backups

```bash
npm run backup                              # makes backups/<date and time>/
npm run restore -- backups/<name> --yes     # REPLACES everything with that backup
```

A backup holds the data, the staff logins and the photos. **Keep it private**: it
has customers' details. Git ignores `backups/`. Copy it off this computer now and
then, or a broken computer takes the backups with it. Nothing makes backups by
itself.

To restore on a new computer, run `npm install`, `npm run db:start` and
`npm run setup` first. Sign in again afterwards.

These two commands work only with the database on your computer. Once it is hosted,
check what backups your Supabase plan includes.

## Errors

If the server runs into an error, the **owner's Overview** shows a red box with
the last day's errors: when, which page, and what. Numbers, email addresses and
private links are removed, and they are deleted after 30 days. Nothing is sent to
your phone, and errors inside a visitor's browser, or a server that is completely
down, are not noticed. Once live, add a free uptime checker to be told when the
site is down.

## Staff roles

| Role         | Can use                                              |
| ------------ | ---------------------------------------------------- |
| Owner        | Everything, the Database screen included             |
| Manager      | All but staff accounts, profit and the Database      |
| Cashier      | Overview, orders, counter, bookings, customers, closing, printer |
| Kitchen      | Kitchen screen and the Printer screen: no prices or customer details |
| Store keeper | Inventory only                                       |
| Delivery rider | Deliveries screen only                             |

Everyone records their own attendance.

**Accounts.** Only an owner can add an account, change its role, turn it off, or
change what it signs in with. Nobody can change their own role or access from the
website, the owner included: do that in the database (Supabase Studio, `staff`
table). There is no public sign-up. Staff sign in with their
email or mobile number, and their password; no code is sent by SMS. New accounts
need a Gmail address and a mobile number. Accounts made earlier with another
address keep working.

The admin menu shows each person only the screens their role can open, with what
is used most first: **Daily work**, **Menu and stock**, **Money and growth**,
**Setup** and **Team**. On a computer it is down the left side. On a tablet the
daily screens are in a row, on a phone the first four, and the rest are under
**More**. The groups are in
[frontend/src/lib/auth/menu.ts](frontend/src/lib/auth/menu.ts).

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

**Run `npm test` and `npm run test:e2e` only on a database you can throw away.**
They make bills, which cannot be deleted, so your bill numbers would move on and
test bills would stay. They also change settings while they run. Tests that write
data refuse to run against a hosted database. The browser tests use the Google
Chrome installed on your computer.

Money is stored as whole paise. After changing a migration, run
`npm run db:reset` (this empties the local database) and `npm run db:types`.

## Put it on the internet

The website is online at <https://foodcode.codequore.in> (since 2026-12-20). The
address is an `A` record at the owner's domain provider pointing to Vercel
(`foodcode` → `216.198.79.1`), and `NEXT_PUBLIC_SITE_URL` in the Vercel project
must be the same address, for table QR codes and search engines.
Vercel publishes it from the **`prod`** branch. Work happens on
`build/phases-2-9`, and pushing there changes nothing live (Vercel builds
nothing for it). To publish what is there, once the checks pass:

```bash
git push origin build/phases-2-9:prod
```

If a publish goes wrong, open the project on vercel.com and use **Instant
Rollback** to go back to the one before. `frontend/vercel.json` runs the website
in Mumbai, next to the database. The steps below are for setting it up again.

Before you start:

- Vercel's free plan is for non-commercial use only, so a restaurant needs a paid
  plan.
- A free Supabase project pauses when it is not used for a while.
- SMS and email are not sent yet.
- UPI has not been tried with a real payment, nor bills on a real printer. Try
  both with a small amount first.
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

## Before going live

- [ ] UPI ID, then a small real payment to try it
- [ ] Phone, email and opening hours under Admin → Settings → Website
- [ ] FSSAI number, and GSTIN and GST rate as your accountant says
- [ ] A photo for each dish
- [ ] Delivery: the charge, the PIN codes, and turn it on
- [ ] Zomato rates, if you use it
- [ ] Read the privacy, terms and refunds drafts
- [ ] Domain name and logo
- [ ] A login for each staff member, and read them the [staff guide](docs/staff-guide.md)
- [ ] A test print on your bill printer
- [ ] A backup copied off this computer

## Details still needed

**8850819170** is saved as the WhatsApp number and as the number for SMS alerts
in the database on this computer, and the menu loader sets it on a new one. **No
SMS is sent yet**: that needs an SMS provider. It is not shown as the number to
call.

These are left empty, not invented:

- **Admin → Settings:** UPI ID and account name, delivery place and charge,
  GSTIN and FSSAI number. UPI stays off until a UPI ID exists. The bill paper size
  starts at 80 mm.
- **Admin → Settings → Website:** phone and email.
- Domain name, logo and photos.

## Please confirm

- **PIN code.** The address you gave ends in 400701. Public listings give 400708
  for Sector 8A, Airoli. Both are accepted for delivery for now.
- **Egg rice prices.** As printed, egg rice costs more than chicken rice: Egg
  Fried Rice ₹150 (chicken ₹130), Egg Schezwan Rice ₹170 (₹140), Egg Trippel
  Rice ₹200 (chicken ₹180). Is that right?
- **Spelling.** "Egg Trippel Rice" is as printed; elsewhere it is "Tripple".
- **Name.** The menu card says "FOOD CODE"; the specification says "FOODCODE
  Kitchen & Bar". The site uses "FOOD CODE".
- **Opening hours.** 12:00 to 23:30 came from the old sample page, so the site
  says "to be confirmed" until you save the hours under Admin → Settings → Website.
- **GST.** Prices include tax, as the card says. The 5% rate needs your
  accountant's confirmation.

## Known small issue

Just after a dish is deleted, a screen reader announces the deleted dish's name
once instead of the new page title. This comes from Next.js's page announcer.
