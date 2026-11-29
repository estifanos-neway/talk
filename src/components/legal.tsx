import Link from "next/link";
import type { ReactNode } from "react";
import { policyDate } from "@/lib/legal/site";

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

/**
 * The shape of the privacy policy and the terms: the short version first, then a contents list, then the sections.
 * Black and white on paper; the dot beside the date is the page's one olive touch.
 */
export function LegalPage({ title, short, sections, other }: { title: string; short: string[]; sections: LegalSection[]; other: { href: string; label: string } }) {
  return (
    <article className="flex flex-col gap-10 pt-2 pb-16 lg:grid lg:grid-cols-[300px_minmax(0,680px)] lg:gap-x-20 lg:gap-y-12 lg:pt-4">
      <header className="lg:col-span-2">
        <h1 className="serif text-[clamp(44px,12vw,60px)] italic lg:text-[84px]">{title}</h1>
        <p className="mt-4 flex items-center gap-2 text-[15px] text-muted">
          <span className="h-2 w-2 rounded-full bg-olive" aria-hidden />
          In effect from {policyDate()}
        </p>
      </header>

      <section aria-labelledby="short-version" className="rounded-2xl border border-ink bg-white p-6 lg:col-start-2 lg:row-start-2">
        <h2 id="short-version" className="serif text-[28px]">
          The short version
        </h2>
        <ul className="mt-4 flex flex-col gap-3">
          {short.map((line) => (
            <li key={line} className="flex gap-3">
              <span className="mt-[0.7em] h-px w-3 shrink-0 bg-ink" aria-hidden />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>

      <nav aria-label="On this page" className="lg:sticky lg:top-8 lg:col-start-1 lg:row-span-2 lg:row-start-2 lg:self-start">
        <h2 className="text-[15px] font-semibold">On this page</h2>
        <ol className="mt-3 flex flex-col border-t border-line">
          {sections.map((s, i) => (
            <li key={s.id} className="border-b border-line">
              <a href={`#${s.id}`} className="flex gap-3 py-2.5 text-[15px] hover:underline hover:underline-offset-[5px]">
                <span className="w-5 shrink-0 text-muted tabular-nums">{i + 1}</span>
                {s.title}
              </a>
            </li>
          ))}
        </ol>
        <p className="mt-5 text-[15px]">
          <Link href={other.href} className="underline underline-offset-[5px]">
            {other.label}
          </Link>
        </p>
      </nav>

      <div className="flex flex-col gap-12 lg:col-start-2 lg:row-start-3">
        {sections.map((s, i) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-6">
            <h2 id={`${s.id}-title`} className="serif flex gap-3 text-[28px]">
              <span className="text-muted tabular-nums">{i + 1}</span>
              {s.title}
            </h2>
            <div className="mt-4 flex flex-col gap-4">{s.body}</div>
          </section>
        ))}
      </div>
    </article>
  );
}

/** A list of short points inside a section. */
export function Points({ children }: { children: ReactNode[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {children.map((c, i) => (
        <li key={i} className="flex gap-3">
          <span className="mt-[0.7em] h-px w-3 shrink-0 bg-ink" aria-hidden />
          <span>{c}</span>
        </li>
      ))}
    </ul>
  );
}

/** Rows of "what" and "how long" (or "who" and "what"), stacked on phones. */
export function Rows({ rows }: { rows: { label: ReactNode; value?: ReactNode; note?: ReactNode }[] }) {
  return (
    <dl className="border-t border-line">
      {rows.map((r, i) => (
        <div key={i} className="flex flex-col gap-1 border-b border-line py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-8">
          <dt className={r.value ? "sm:max-w-[60%]" : undefined}>
            {r.label}
            {r.note && <span className="block text-[15px] text-muted">{r.note}</span>}
          </dt>
          {r.value && <dd className="font-semibold sm:text-right">{r.value}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function Mail({ address }: { address: string }) {
  return (
    <a href={`mailto:${address}`} className="underline underline-offset-[5px]">
      {address}
    </a>
  );
}
