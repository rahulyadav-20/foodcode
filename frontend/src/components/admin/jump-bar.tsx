/**
 * Buttons that go to a part of a long screen. They stay in reach under the top
 * bar; give each part an id and the class "scroll-mt-32".
 */
export function JumpBar({ label, parts }: { label: string; parts: [id: string, name: string][] }) {
  return (
    <nav aria-label={label} className="sticky top-14 z-20 -mx-4 flex gap-2 overflow-x-auto bg-background px-4 py-2 print:hidden">
      {parts.map(([id, name]) => (
        <a
          key={id}
          href={`#${id}`}
          className="flex min-h-11 shrink-0 items-center rounded-full border bg-card px-3 text-sm font-semibold whitespace-nowrap hover:bg-muted"
        >
          {name}
        </a>
      ))}
    </nav>
  );
}
