import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";

/**
 * Giant Anton words for the pages before Today. Each line is a string; a full stop or question mark at the very end is
 * olive (the page's one touch of colour). The strip copy below repeats them in white.
 */
export function BigWords({ lines, className = "", style, hidden = false }: { lines: string[]; className?: string; style?: CSSProperties; hidden?: boolean }) {
  const last = lines.length - 1;
  const content: ReactNode[] = [];
  lines.forEach((line, i) => {
    const stop = i === last && /[.?]$/.test(line) ? line.slice(-1) : "";
    if (i > 0) content.push(<br key={`br${i}`} />);
    content.push(
      <span key={i}>
        {stop ? line.slice(0, -1) : line}
        {stop && <span className="stop">{stop}</span>}
      </span>,
    );
  });
  if (hidden) {
    return (
      <p aria-hidden className={`big-words m-0 ${className}`} style={style}>
        {content}
      </p>
    );
  }
  return (
    <h1 className={`big-words m-0 ${className}`} style={style}>
      {content}
    </h1>
  );
}

/**
 * A strip of the painting. When `words` is given, a white copy of them is drawn inside, placed by `wordsStyle` (the
 * offset from the strip's corner to where the real words sit), so the letters turn white where they cross it.
 */
export function WordStrip({ className = "", words, wordsClassName = "", wordsStyle, position = "40% 50%", sizes }: {
  className?: string;
  words?: string[];
  wordsClassName?: string;
  wordsStyle?: CSSProperties;
  position?: string;
  sizes: string;
}) {
  return (
    <div aria-hidden className={`word-strip pointer-events-none absolute overflow-hidden ${className}`}>
      <Image src="/art/sky-and-fields.png" alt="" fill priority sizes={sizes} className="object-cover" style={{ objectPosition: position }} />
      {words && <BigWords hidden lines={words} className={wordsClassName} style={wordsStyle} />}
    </div>
  );
}

const PLACES = ["meetings", "interviews", "presentations", "calls", "stand-ups", "small talk", "pitches"];

/** "in meetings." under Talk better; the place changes every two seconds (stays on the first one with reduced motion). */
export function RotatingPlace({ className = "" }: { className?: string }) {
  return (
    <p className={`serif m-0 flex items-baseline gap-[0.25em] whitespace-nowrap text-muted italic ${className}`}>
      <span className="sr-only">Talk better in {PLACES.slice(0, -1).join(", ")} and {PLACES.at(-1)}.</span>
      <span aria-hidden>in</span>
      <span aria-hidden className="place-rotate text-ink">
        {PLACES.map((p, i) => (
          <span key={p} style={{ "--i": i } as CSSProperties}>
            {p}
            <span className="text-olive not-italic">.</span>
          </span>
        ))}
      </span>
    </p>
  );
}

/** What Talk does, in three steps joined by a line. */
export function TalkSteps({ className = "" }: { className?: string }) {
  return (
    <ol className={`dot-steps leading-[1.25] ${className}`}>
      <li>
        Talk, or connect a meeting<small>or upload a recording</small>
      </li>
      <li>Hear what to fix</li>
      <li>Say it better</li>
    </ol>
  );
}
