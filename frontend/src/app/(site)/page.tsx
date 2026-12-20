import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import tablePicture from "@/assets/scenes/table.webp";
import { ArtIcon } from "@/components/admin/art-icon";
import { AddDish } from "@/components/site/add-dish";
import { DiscountBanner } from "@/components/site/discount-banner";
import { DishPicture } from "@/components/site/dish-picture";
import { FeastButton } from "@/components/site/feast-button";
import { FlipBook } from "@/components/site/flip-book";
import { HeroTable } from "@/components/site/hero-table";
import { MenuUnavailable, PageLoading } from "@/components/site/loading";
import { Reveal } from "@/components/site/motion";
import { SyncCatalog } from "@/components/site/sync-catalog";
import { Ticker } from "@/components/site/ticker";
import { Wok } from "@/components/site/wok";
import type { Art } from "@/lib/art";
import { areaText } from "@/lib/delivery";
import { formatPaise } from "@/lib/money";
import { getCatalog, getOffers, getOrdering, getSiteInfo, siteUrl } from "@/lib/site/data";
import { formatTime } from "@/lib/site/hours";
import type { Dish } from "@/lib/site/types";

const HEADING = "text-balance font-display text-4xl leading-none font-bold uppercase sm:text-6xl";
const BUTTON = "inline-flex min-h-12 items-center rounded-full px-6 font-bold uppercase";
const SECTION = "mx-auto max-w-6xl px-4 py-14 sm:py-20";
const DRINKS = /drink|beverage|cooler|shake|juice|lassi/i;

const INVITE =
  "flex h-full flex-col items-center gap-4 rounded-[2rem] border border-white/15 p-8 text-center text-white shadow-[0_30px_60px_-30px_rgb(0_0_0/0.9),inset_0_1px_0_rgb(255_255_255/0.14)] sm:p-12";
const INVITE_HEADING = "text-balance font-display text-4xl leading-none font-bold uppercase sm:text-5xl";

function Way({ art, title, text }: { art: Art; title: string; text: string }) {
  return (
    <li className="group flex items-center gap-4 rounded-3xl border border-white/10 bg-linear-to-br from-white/10 to-white/[0.03] p-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] transition hover:-translate-y-0.5 hover:border-leaf/50 sm:p-5">
      <span className="grid size-24 shrink-0 place-items-center rounded-2xl bg-radial from-white to-[#e9e4d4] shadow-lg">
        <ArtIcon art={art} size={80} className="transition duration-300 group-hover:scale-110" />
      </span>
      <div>
        <h2 className="font-display text-2xl font-bold uppercase">{title}</h2>
        <p className="text-white/75">{text}</p>
      </div>
    </li>
  );
}

/** Only while delivery is on. */
async function DeliveryWay() {
  const ordering = await getOrdering().catch(() => null);
  if (!ordering?.delivery) return null;
  return <Way art="scooter" title="Delivery" text={`We deliver ${areaText(ordering.delivery)}.`} />;
}

function DishCards({ dishes }: { dishes: Dish[] }) {
  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {dishes.map((dish, i) => (
        <li key={dish.id}>
          <Reveal delay={(i % 4) * 0.08} className="flex h-full flex-col items-center gap-3 rounded-3xl bg-white p-4 text-center text-ink shadow-xl">
            <DishPicture photo={dish.photo} art={dish.art} size={220} className="w-3/4" />
            <h3 className="font-display text-xl font-bold uppercase">{dish.name}</h3>
            <AddDish dish={dish} className="mt-auto items-center" />
          </Reveal>
        </li>
      ))}
    </ul>
  );
}

async function HomeContent() {
  const [catalog, info, offers] = await Promise.all([getCatalog(), getSiteInfo(), getOffers()]);
  if (!catalog) return <MenuUnavailable />;

  const food = catalog.categories.filter((category) => !DRINKS.test(category.name));
  const drinks = catalog.categories.filter((category) => DRINKS.test(category.name)).flatMap((c) => c.dishes);
  const dishes = catalog.categories.flatMap((category) => category.dishes);
  const photos = dishes.filter((dish) => dish.photo);
  // One dish from each of the last six sections that has something in stock.
  const hero = food
    .flatMap((category) => {
      const dish = category.dishes.find((entry) => !entry.soldOut);
      return dish ? [{ ...dish, category: category.name }] : [];
    })
    .slice(-6);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: "FOOD CODE",
    url: siteUrl,
    menu: `${siteUrl}/menu`,
    servesCuisine: "Indo-Chinese",
    ...(info.address ? { address: info.address } : {}),
    ...(info.phone ? { telephone: info.phone } : {}),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <SyncCatalog catalog={catalog} />
      <DiscountBanner discount={catalog.discount} />

      {hero.length > 0 ? (
        // The spinning ring's corners stick out past a phone screen, so clip them.
        <div className="overflow-hidden bg-[radial-gradient(circle_at_75%_40%,#2c4a0f_0%,#0d100c_60%)]">
          <HeroTable dishes={hero} />
        </div>
      ) : (
        <p className="px-4 py-24 text-center">The menu is being updated. Please check back soon.</p>
      )}

      <Ticker words={["Code it. Crave it.", ...catalog.categories.map((category) => category.name)]} />

      <section aria-label="Ways to order" className="mx-auto max-w-6xl px-4 pt-10 sm:pt-14">
        <ul className="grid gap-3 sm:auto-cols-fr sm:grid-flow-col sm:gap-4">
          <Way art="chair" title="Eat here" text="Sit down and order from your table." />
          <Way art="bags" title="Takeaway" text="Order now and pick it up hot." />
          <Suspense fallback={null}>
            <DeliveryWay />
          </Suspense>
        </ul>
      </section>

      {food.length > 0 ? (
        // A page in mid-turn swings wider than a phone, so clip the sides.
        <section aria-label="Menu book" className="overflow-x-clip bg-[radial-gradient(ellipse_at_50%_60%,#5a3a12_0%,#0d100c_62%)]">
          <div className={SECTION}>
            <Reveal className="mb-8 text-center">
              <h2 className={HEADING}>
                Flip through our <span className="text-leaf">menu.</span>
              </h2>
              <p className="mx-auto mt-3 max-w-md text-lg text-white/80">
                Drag a page to turn it. Tap a price to add the dish to your order.
              </p>
            </Reveal>
            <FlipBook pages={catalog.categories} />
            <p className="mt-4 text-center">
              <Link href="/menu" className="inline-flex min-h-11 items-center font-bold text-leaf underline underline-offset-4">
                See the full menu as a list
              </Link>
            </p>
          </div>
        </section>
      ) : null}

      {offers.length > 0 ? (
        <section aria-label="Offers" className={SECTION}>
          <h2 className={`${HEADING} text-gold`}>Offers</h2>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {offers.map((offer) => (
              <li key={offer.id}>
                <Reveal className="h-full rounded-3xl border-2 border-dashed border-gold p-6">
                  <h3 className="font-display text-2xl font-bold uppercase">{offer.title}</h3>
                  {offer.body ? <p className="mt-2 text-white/80">{offer.body}</p> : null}
                </Reveal>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-label="Set your table" className="bg-cream text-ink">
        <div className={`${SECTION} grid items-center gap-8 md:grid-cols-2`}>
          <Reveal>
            <h2 className={HEADING}>
              Set your own <span className="text-[#3f7d12]">table.</span>
            </h2>
            <p className="mt-4 max-w-md text-lg">
              Pick your dishes and watch them land on a table for four, in 3D. See the total before you sit down.
            </p>
            <Link href="/set-your-table" className={`${BUTTON} mt-6 bg-ink text-white hover:bg-[#3f7d12]`}>
              Set your table
            </Link>
          </Reveal>
          <Reveal delay={0.1}>
            <Image
              src={tablePicture}
              alt="A wooden table for four, laid with soup, noodles, fried rice and a starter"
              sizes="(min-width: 768px) 34rem, 100vw"
              className="mx-auto w-full max-w-xl"
            />
          </Reveal>
        </div>
      </section>

      <section aria-label="Kitchen" className="bg-[radial-gradient(circle_at_70%_80%,#4a1d0b_0%,#0d100c_60%)]">
        <div className={`${SECTION} grid items-center gap-8 md:grid-cols-2`}>
          <Reveal>
            <h2 className={HEADING}>
              Hot from <span className="text-gold">the wok.</span>
            </h2>
            <p className="mt-4 max-w-md text-lg text-white/85">
              Soups, starters, fried rice and noodles. Veg and non-veg, in half and full plates.
            </p>
            <Link href="/menu" className={`${BUTTON} mt-6 bg-gold text-ink hover:bg-leaf`}>
              See the menu
            </Link>
          </Reveal>
          <Wok className="mx-auto w-full max-w-md" />
        </div>
      </section>

      {catalog.feasts.length > 0 ? (
        <section aria-label="Feasts" className="bg-cream text-ink">
          <div className={SECTION}>
            <h2 className={HEADING}>Sharing feasts</h2>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {catalog.feasts.map((feast) => (
                <li key={feast.id}>
                  <Reveal className="flex h-full flex-col gap-2 rounded-3xl bg-white p-5 shadow-xl">
                    {feast.photo ? (
                      <Image src={feast.photo} alt="" width={320} height={220} className="h-40 w-full rounded-2xl object-cover" />
                    ) : null}
                    <h3 className="font-display text-2xl font-bold uppercase">{feast.name}</h3>
                    <p className="text-sm font-semibold">{[feast.serves, feast.tag].filter(Boolean).join(" · ")}</p>
                    <ul className="text-sm">
                      {feast.includes.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                    <p className="mt-auto text-xl font-bold text-[#b3261e]">{formatPaise(feast.pricePaise)}</p>
                    <FeastButton id={feast.id} name={feast.name} soldOut={feast.soldOut} />
                  </Reveal>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {drinks.length > 0 ? (
        <section aria-label="Drinks" className={SECTION}>
          <h2 className={HEADING}>Drinks</h2>
          <DishCards dishes={drinks} />
        </section>
      ) : null}

      {photos.length > 0 ? (
        <section aria-label="Gallery" className={SECTION}>
          <h2 className={HEADING}>Gallery</h2>
          <ul className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
            {photos.slice(0, 8).map((dish) => (
              <li key={dish.id}>
                <Reveal>
                  <figure className="group overflow-hidden rounded-3xl">
                    <Image
                      src={dish.photo!}
                      alt={dish.name}
                      width={400}
                      height={400}
                      className="aspect-square w-full object-cover transition duration-500 group-hover:scale-110"
                    />
                    <figcaption className="sr-only">{dish.name}</figcaption>
                  </figure>
                </Reveal>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Side by side, in two colours, so each is its own invitation. */}
      <div className="bg-[radial-gradient(circle_at_20%_80%,#2c4a0f_0%,#0d100c_60%)]">
        <div className={`${SECTION} grid gap-5 md:grid-cols-2`}>
          <section aria-label="Book a table">
            <Reveal className={`${INVITE} bg-[radial-gradient(circle_at_50%_0%,#4f7f1c_0%,#1d310c_55%,#121a0c_100%)]`}>
              <ArtIcon art="calendar" size={160} />
              <h2 className={INVITE_HEADING}>Keep a table for you.</h2>
              <p className="max-w-sm text-lg font-semibold">Choose the day, the time and your table. We will confirm it.</p>
              <Link href="/book" className={`${BUTTON} mt-auto bg-leaf text-ink hover:bg-white`}>
                Book a table
              </Link>
            </Reveal>
          </section>
          <section aria-label="Visit us">
            <Reveal delay={0.1} className={`${INVITE} bg-[radial-gradient(circle_at_50%_0%,#8a5a0c_0%,#38240a_55%,#1c140a_100%)]`}>
              <ArtIcon art="house" size={160} />
              <h2 className={INVITE_HEADING}>Bring your hunger.</h2>
              {info.seatingNote ? <p className="text-lg font-semibold">{info.seatingNote}</p> : null}
              {info.hours ? (
                <p className="font-semibold">
                  Open {formatTime(info.hours.open)} to {formatTime(info.hours.close)}
                </p>
              ) : null}
              <Link href="/contact" className={`${BUTTON} mt-auto bg-gold text-ink hover:bg-white`}>
                Visit us
              </Link>
            </Reveal>
          </section>
        </div>
      </div>
    </>
  );
}

export default function HomePage() {
  return (
    <>
      <div className="intro" aria-hidden="true">
        <p className="intro-logo font-display text-6xl font-bold sm:text-8xl">
          FOOD <span className="text-leaf">CODE</span>
        </p>
        <span className="intro-bar" />
      </div>
      <Suspense fallback={<PageLoading />}>
        <HomeContent />
      </Suspense>
    </>
  );
}
