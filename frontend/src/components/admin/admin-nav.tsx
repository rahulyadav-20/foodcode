"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type CSSProperties, type ReactNode } from "react";

import type { MenuGroup, MenuLink } from "@/lib/auth/menu";
import { ART, SCREEN_ART } from "@/lib/art";
import { ArtIcon } from "./art-icon";
import { TONE } from "@/lib/tones";
import { cn } from "@/lib/utils";

const isHere = (href: string, pathname: string) =>
  href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

/** A screen with others inside it, such as Settings, is open on any of them. */
const isOn = (link: MenuLink, pathname: string) => [link.href, ...(link.also ?? [])].some((href) => isHere(href, pathname));

/** The picture of the screen in view: the most exact address wins. */
const artAt = (pathname: string) =>
  Object.keys(SCREEN_ART)
    .filter((href) => isHere(href, pathname))
    .sort((a, b) => b.length - a.length)[0];

/** The screen in view: filled with its group's colour. */
const ACTIVE = "bg-tone/15 font-bold ring-1 ring-tone/45 ring-inset hover:bg-tone/15";

const toneOf = (groups: MenuGroup[], test: (link: MenuLink) => boolean) => {
  const group = groups.find((entry) => entry.links.some(test));
  return group ? TONE[group.tone] : "";
};

function Item({ link, className, onClick }: { link: MenuLink; className: string; onClick?: () => void }) {
  const active = isOn(link, usePathname());
  const art = link.art ?? SCREEN_ART[link.href];
  return (
    <Link
      href={link.href}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn("flex shrink-0 items-center gap-2.5 rounded-xl px-2.5 text-sm font-semibold transition-colors hover:bg-tone/10", className, active && ACTIVE)}
    >
      {art ? <ArtIcon art={art} size={32} className="max-sm:size-7" /> : null}
      {link.label}
    </Link>
  );
}

/** Gives the screen in view the colour of its part of the menu, and its picture beside the title. */
export function ScreenTone({ groups, children }: { groups: MenuGroup[]; children: ReactNode }) {
  const pathname = usePathname();
  const here = groups.flatMap((group) => group.links).find((link) => isOn(link, pathname));
  const address = here ? artAt(pathname) : undefined;
  const art = address ? SCREEN_ART[address] : undefined;
  return (
    <div
      className={cn("admin-page", toneOf(groups, (link) => link === here))}
      style={art ? ({ "--screen-art": `url("${ART[art].src}")` } as CSSProperties) : undefined}
    >
      {children}
    </div>
  );
}

function GroupTitle({ title }: { title: string }) {
  return (
    <p className="flex items-center gap-1.5 px-3 pb-1 text-xs font-bold tracking-wide text-muted-foreground uppercase">
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-tone" />
      {title}
    </p>
  );
}

/** Wide screens: every screen in its group, down the side. */
export function AdminSidebar({ groups }: { groups: MenuGroup[] }) {
  return (
    <nav aria-label="Admin" className="flex flex-col gap-4 py-4">
      {groups.map((group) => (
        <div key={group.title} className={TONE[group.tone]}>
          <GroupTitle title={group.title} />
          <ul aria-label={group.title}>
            {group.links.map((link) => (
              <li key={link.href}>
                <Item link={link} className="min-h-10" />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** How many screens fit across a phone beside "More". */
const ON_PHONE = 4;

/**
 * Phones and tablets: the daily screens in a row, the others behind "More".
 * A phone shows only as many as fit whole; a tablet shows all the daily ones.
 */
export function AdminBar({ groups }: { groups: MenuGroup[] }) {
  const pathname = usePathname();
  // Remembering where it was opened closes it on any change of screen.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;

  const all = groups.flatMap((group) => group.links);
  // A short menu is shown whole on a tablet.
  const row = all.length <= 6 ? all : groups[0].links;
  const onPhone = new Set((all.length <= ON_PHONE ? all : row.slice(0, ON_PHONE)).map((link) => link.href));
  const onTablet = new Set(row.map((link) => link.href));
  const more = { phone: all.length > onPhone.size, tablet: all.length > onTablet.size };
  const here = all.find((link) => isOn(link, pathname))?.href;

  /** Hidden at a size where the row already shows it. */
  const inPanel = (links: MenuLink[]) =>
    cn(links.every((link) => onPhone.has(link.href)) && "max-sm:hidden", links.every((link) => onTablet.has(link.href)) && "sm:hidden");

  return (
    <nav aria-label="Admin">
      <div className="flex gap-1 py-1 max-sm:py-0.5">
        <div className="flex min-w-0 flex-1 gap-1 sm:overflow-x-auto sm:[scrollbar-width:thin]">
          {row.map((link) => (
            <Item
              key={link.href}
              link={link}
              className={cn(
                toneOf(groups, (entry) => entry.href === link.href),
                "min-h-11 justify-center max-sm:min-w-0 max-sm:flex-1 max-sm:flex-col max-sm:gap-0 max-sm:px-0.5 max-sm:text-xs",
                !onPhone.has(link.href) && "max-sm:hidden",
              )}
            />
          ))}
        </div>
        {more.phone || more.tablet ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls="admin-more"
            onClick={() => setOpenedOn(open ? null : pathname)}
            className={cn(
              "flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-semibold sm:px-3 sm:text-sm",
              !more.phone && "max-sm:hidden",
              !more.tablet && "sm:hidden",
              // Marked while the screen in view is one of those behind it.
              toneOf(groups, (link) => link.href === here),
              here && !onPhone.has(here) && "max-sm:bg-tone/20",
              here && !onTablet.has(here) && "sm:bg-tone/20",
            )}
          >
            More
            <ChevronDown aria-hidden="true" className={cn("size-4", open && "rotate-180")} />
          </button>
        ) : null}
      </div>
      {open ? (
        <div id="admin-more" className="grid grid-cols-2 items-start gap-4 border-t px-1 py-3 sm:grid-cols-4">
          {groups.map((group) => (
            <div key={group.title} className={cn(TONE[group.tone], inPanel(group.links))}>
              <GroupTitle title={group.title} />
              <ul aria-label={group.title}>
                {group.links.map((link) => (
                  <li key={link.href} className={inPanel([link])}>
                    <Item link={link} className="min-h-11" onClick={() => setOpenedOn(null)} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
    </nav>
  );
}
