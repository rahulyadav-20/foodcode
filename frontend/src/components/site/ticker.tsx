/** A band of words that runs across the page. */
export function Ticker({ words }: { words: string[] }) {
  // Long enough to fill a wide screen, then doubled so the loop has no gap.
  const row = [...words, ...words];
  return (
    <div className="overflow-hidden bg-leaf py-3 text-ink">
      <div className="ticker-track flex w-max">
        {[0, 1].map((copy) => (
          <p
            key={copy}
            aria-hidden={copy === 1}
            className="flex shrink-0 items-center gap-8 pr-8 font-display text-lg font-bold tracking-widest whitespace-nowrap uppercase"
          >
            {row.map((word, i) => (
              <span key={`${word}-${i}`} className="flex items-center gap-8">
                {word}
                <span aria-hidden="true">●</span>
              </span>
            ))}
          </p>
        ))}
      </div>
    </div>
  );
}
