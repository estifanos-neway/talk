import Link from "next/link";
import type { Block, Guide } from "@/lib/guides";
import { GUIDES } from "@/lib/guides";
import { PLAN_SECONDS } from "@/lib/limits/config";

/**
 * Into the normal start: the first screen for a visitor, Today for a learner. The label shows on the admin dashboard
 * as "guides / <guide>" (docs/marketing-links.md); a post's own label, if there is one, wins. Not prefetched, or just
 * opening the guide would set it.
 */
export function StartTalking({ from, text }: { from: string; text: string }) {
  return (
    <div className="rounded-[14px] bg-tint p-5 lg:p-6">
      <p className="text-[17px] leading-[1.5]">{text}</p>
      <Link
        href={`/?utm_source=guides&utm_content=${from}`}
        prefetch={false}
        className="mt-4 inline-flex min-h-[52px] w-full items-center justify-center rounded-[7px] bg-ink px-[22px] text-[17px] font-medium text-white hover:bg-[#41413e]"
      >
        Try it with your voice
      </Link>
      <p className="mt-2.5 text-center text-[14px] text-muted">{PLAN_SECONDS.guest / 60} minutes free, no account needed</p>
    </div>
  );
}

export function GuideList({ except }: { except?: string }) {
  return (
    <ul className="border-t border-line">
      {GUIDES.filter((g) => g.slug !== except).map((g: Guide) => (
        <li key={g.slug} className="border-b border-line">
          <Link href={`/guides/${g.slug}`} className="group flex items-center justify-between gap-4 py-4">
            <span>
              <span className="block text-[17px] font-medium group-hover:underline group-hover:underline-offset-[5px]">{g.heading}</span>
              <span className="block text-[15px] text-muted">{g.line}</span>
            </span>
            <svg width="9" height="16" viewBox="0 0 12 20" aria-hidden className="flex-none fill-none stroke-ink stroke-[1.7]">
              <path d="m2.5 2 7.5 8-7.5 8" />
            </svg>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function GuideBlock({ block }: { block: Block }) {
  switch (block.kind) {
    case "text":
      return <p>{block.text}</p>;
    case "list":
      return (
        <ul className="flex flex-col gap-2.5">
          {block.items.map((item) => (
            <li key={item} className="flex gap-3">
              <span className="mt-[0.7em] h-px w-3 shrink-0 bg-ink" aria-hidden />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      );
    case "steps":
      return (
        <ol className="flex flex-col gap-3">
          {block.items.map((item, i) => (
            <li key={item} className="flex gap-3">
              <span className="serif w-5 shrink-0 text-[20px] leading-[1.3] text-muted" aria-hidden>
                {i + 1}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      );
    case "compare":
      return (
        <figure className="overflow-hidden rounded-[14px] border border-line bg-white">
          <div className="px-5 py-4">
            <p className="text-[14px] text-muted">Hard to follow</p>
            <p className="mt-1 text-muted">{block.before}</p>
          </div>
          <div className="border-t border-line px-5 py-4">
            <p className="text-[14px] text-muted">Clearer</p>
            <p className="serif mt-1 text-[22px] leading-[1.35]">{block.after}</p>
          </div>
          <figcaption className="border-t border-line px-5 py-3 text-[15px] text-muted">{block.why}</figcaption>
        </figure>
      );
    case "sounds":
      return (
        <div className="border-t border-line">
          {block.rows.map((row) => (
            <section key={row.name} className="border-b border-line py-5">
              <h3 className="text-[19px] font-semibold tracking-[-0.01em]">{row.name}</h3>
              <p className="serif mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-[20px]">
                {row.pairs.map(([a, b]) => (
                  <span key={a + b} className="whitespace-nowrap">
                    {a} <span className="text-muted">/</span> {b}
                  </span>
                ))}
              </p>
              <dl className="mt-3 flex flex-col gap-2.5 text-[15px] leading-[1.5]">
                {row.tips.map((t) => (
                  <div key={t.sound}>
                    <dt className="font-medium first-letter:uppercase">{t.sound}</dt>
                    <dd className="text-muted">{t.tip}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      );
  }
}
