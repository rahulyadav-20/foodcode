# FOODCODE Kitchen & Bar

Website and management system for the restaurant. The full specification is in
[FOODCODE_PROMPT.md](FOODCODE_PROMPT.md), and the original one-page design is kept
unchanged in [legacy/index.html](legacy/index.html).

**Built so far: Phase 1** (foundation and menu management). The customer website,
orders, bookings, payments and reports are not built yet.

## Run it on your computer

You need Node 24 and Docker Desktop (running).

```bash
npm install
npm run db:start    # local Supabase; the first run downloads it
npm run setup       # writes .env.local from the local database
npm run seed        # imports the 23 dishes and 4 feasts; safe to run again
npm run create-owner -- --email you@example.com --name "Your Name"
npm run dev         # then open http://localhost:3000/admin
```

`create-owner` prints a generated password once. To choose your own, set
`OWNER_PASSWORD` for that command. `npm run db:stop` stops the database.

## Checks

```bash
npm run typecheck
npm run lint
npm test            # logic and database rules; needs the local database
npm run test:e2e    # builds, then drives Chrome through the admin screens
```

The browser tests use the Google Chrome installed on your computer. All tests
refuse to run against a hosted database, and remove what they create.

## Staff roles

| Role    | Can use in Phase 1                                        |
| ------- | --------------------------------------------------------- |
| Owner   | Everything: dishes, categories, feasts, photos, staff     |
| Cashier | Overview only (billing and orders come in later phases)   |
| Kitchen | Kitchen screen only (it fills with orders in Phase 3)     |

Permissions are checked twice: by the server on every page and action
([src/lib/auth](src/lib/auth)), and by Row Level Security in the database
([supabase/migrations](supabase/migrations)). Price, staff and setting changes are
logged by database triggers, so they cannot be skipped or edited.

## Where things are

| Folder                 | Holds                                        |
| ---------------------- | -------------------------------------------- |
| `src/app/admin`        | Admin screens and their server actions       |
| `src/lib`              | Permissions, money, validation, database     |
| `supabase/migrations`  | Every change to the database                 |
| `scripts`              | Seed, first owner, local environment file    |
| `tests`                | `unit`, `integration` (database), `e2e`      |

Money is stored as whole paise. After changing a migration, run
`npm run db:reset` (this empties the local database) and `npm run db:types`.

## Details still needed

These are left empty, not invented: WhatsApp number, SMS alert numbers, UPI ID and
account name, address, phone, email, delivery area and charge, GSTIN, FSSAI number,
printer size, domain name, logo, photos and the final menu. UPI payment stays off
until a UPI ID exists. There is no screen for editing these settings yet.

## Please confirm

These came from reading the old page, which did not state them outright:

- **Veg / non-veg.** Non-veg: chicken tikka, Chicken 65, butter chicken, mutton
  rogan josh and Hyderabadi chicken biryani. Everything else is marked veg.
- **What each feast contains.** Check the dishes and quantities under Admin → Feasts,
  for example whether "Gulab jamun for three" is one plate.
- **Opening hours** 12:00 to 23:30, and **GST** 5% added on top of prices (the GST
  rate needs your accountant's confirmation).

## Before going live

- In the hosted Supabase project, turn off **Allow new users to sign up**. The
  setting in `supabase/config.jsonc` applies to the local database only.
- Set the three variables from [.env.example](.env.example) on the host. Keep the
  service role key secret.
- The login limit counts attempts made through this site. Also review Supabase
  Auth's own rate limits, which cover calls made to it directly.

## Known small issue

Just after a dish is deleted, a screen reader announces the deleted dish's name
once instead of the new page title. This comes from Next.js's page announcer.
