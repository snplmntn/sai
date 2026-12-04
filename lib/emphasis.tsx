// Renders portfolio copy, where **double asterisks** mark bold.
export function Emphasis({ text }: { text: string }) {
  return text
    .split(/\*\*(.+?)\*\*/g)
    .map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : <Legible key={i} text={part} />));
}

// A capital I before a lowercase letter ("AInay") reads as an l in Roboto Flex, where both are a
// plain bar. That I is set in Roboto Mono, whose I has serifs, squeezed to a letter's width.
// One span, so a flex parent (a card's title link) keeps the word as one item.
export function Legible({ text }: { text: string }) {
  const parts = text.split(/(?<=[A-Z])I(?=[a-z])/g);
  if (parts.length === 1) return text;
  return (
    <span>
      {parts.flatMap((part, i) =>
        i === 0 ? [part] : [<span key={i} className="inline-block w-[0.36em] text-center font-mono">I</span>, part],
      )}
    </span>
  );
}
