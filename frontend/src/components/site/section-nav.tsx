"use client";

import { useEffect, useRef, useState } from "react";

import type { Category } from "@/lib/site/types";
import { cn } from "@/lib/utils";

/** Section links that stay on screen and mark the section being read. */
export function SectionNav({ sections }: { sections: Category[] }) {
  const [current, setCurrent] = useState<string | null>(null);
  const bar = useRef<HTMLElement>(null);
  const slugs = sections.map((section) => section.slug).join(" ");

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const list = slugs.split(" ");
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      // The last section whose heading has passed under the bars.
      const passed = list.filter((slug) => (document.getElementById(slug)?.getBoundingClientRect().top ?? Infinity) <= 180);
      setCurrent((atBottom ? list.at(-1) : passed.at(-1)) ?? list[0] ?? null);
    };
    const onScroll = () => (frame ||= requestAnimationFrame(update));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [slugs]);

  // Keep the marked link in sight without moving the page.
  useEffect(() => {
    const nav = bar.current;
    const link = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && link) nav.scrollTo({ left: link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2, behavior: "smooth" });
  }, [current]);

  return (
    <nav
      ref={bar}
      aria-label="Menu sections"
      // Sits flush under the header, which is 66px tall on a phone and 70px above.
      className="sticky top-[66px] z-20 -mx-4 flex gap-2 overflow-x-auto bg-ink px-4 py-2 [scrollbar-width:none] sm:top-[70px]"
    >
      {sections.map((section) => (
        <a
          key={section.id}
          href={`#${section.slug}`}
          aria-current={current === section.slug ? "true" : undefined}
          className={cn(
            "flex min-h-11 shrink-0 items-center rounded-full border border-white/25 px-4 text-sm font-bold whitespace-nowrap",
            current === section.slug && "border-leaf bg-leaf text-ink",
          )}
        >
          {section.name}
        </a>
      ))}
    </nav>
  );
}
