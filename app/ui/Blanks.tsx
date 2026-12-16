// Shows [placeholders] as highlighted blanks so they can't be sent to a client by mistake.
const BLANK = /(\[[^\]\n]{2,80}\])/g;

export function hasBlanks(text: string): boolean {
  return /\[[^\]\n]{2,80}\]/.test(text);
}

export default function Blanks({ text }: { text: string }) {
  const parts = text.split(BLANK);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="blank" title="Fill this in before you send">
            {p}
          </mark>
        ) : (
          p
        ),
      )}
    </>
  );
}
