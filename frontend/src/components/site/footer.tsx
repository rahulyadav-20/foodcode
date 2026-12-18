import Link from "next/link";

const COLUMNS = [
  {
    title: "Explore",
    links: [
      { href: "/menu", label: "Menu" },
      { href: "/book", label: "Book a table" },
      { href: "/set-your-table", label: "Set your table" },
      { href: "/contact", label: "Visit us" },
    ],
  },
  {
    title: "Policies",
    links: [
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
      { href: "/refunds", label: "Refunds" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-ink px-4 py-10 text-white">
      <div className="mx-auto grid max-w-6xl gap-8 sm:grid-cols-[2fr_1fr_1fr]">
        <div>
          <p className="font-display text-3xl font-bold">
            FOOD <span className="text-leaf">CODE</span>
          </p>
          <p className="mt-1 text-sm font-semibold tracking-[0.3em] uppercase">Code it. Crave it.</p>
          <Link href="/admin" prefetch={false} className="mt-4 inline-flex min-h-11 items-center text-sm underline underline-offset-4">
            Staff sign in
          </Link>
        </div>
        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <p className="font-display text-lg font-bold text-leaf uppercase">{column.title}</p>
            <ul>
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="inline-flex min-h-11 items-center hover:text-leaf">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}
