import { Suspense } from "react";
import { Artwork, PrimaryLink } from "@/components/gallery";
import { getProgressView, type ProgressView } from "@/lib/curriculum/service";
import { MIN_TO_COMPARE } from "@/lib/curriculum/skill-progress";

/** Proof you're improving: then and now for the skills on your path, from your own recordings. */
export default function ProgressPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Progress />
    </Suspense>
  );
}

async function Progress() {
  const view = await getProgressView();
  const compared = view.skills.filter((s) => s.progress);
  const early = view.skills.filter((s) => !s.progress);

  const stats: [number, string][] = [
    [view.recordings, view.recordings === 1 ? "recording" : "recordings"],
    [view.chaptersFinished, view.chaptersFinished === 1 ? "chapter done" : "chapters done"],
    [view.mastered.length, "mastered"],
  ];

  return (
    <div className="screen flex flex-col gap-6 pt-1 lg:grid lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] lg:gap-[72px] lg:pt-2">
      <div className="flex flex-col gap-6">
        <h1 className="serif text-[clamp(42px,11.5vw,56px)] italic lg:text-[84px]">Your progress.</h1>
        <dl className="grid grid-cols-3 gap-3">
          {stats.map(([n, label]) => (
            <div key={label} className="flex flex-col-reverse justify-end">
              <dt className="mt-1 text-[13px] text-muted">{label}</dt>
              <dd className="serif text-[40px] leading-none lg:text-[56px]">{n}</dd>
            </div>
          ))}
        </dl>
        {view.mastered.length > 0 && <p className="text-[14px]">Mastered: {view.mastered.join(", ")}</p>}
        <Artwork className="hidden h-[260px] lg:block" sizes="440px" position="50% 60%" />
      </div>

      <div className="flex min-h-0 flex-col gap-4 lg:pt-4">
        {compared.length > 0 ? (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[17px] font-medium">Then and now</h2>
              <Legend />
            </div>
            <ul className="flex flex-col">
              {compared.map((s) => (
                <SkillRow key={s.id} skill={s} />
              ))}
            </ul>
          </>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="max-w-[36ch] text-[17px] text-muted">
              {view.recordings < MIN_TO_COMPARE
                ? `After ${MIN_TO_COMPARE} recordings over a few days, you'll see each skill on your path, then and now.`
                : "Keep recording over the next few days and each skill on your path will show then and now."}
            </p>
            <div>
              <PrimaryLink href="/practice">Talk for two minutes</PrimaryLink>
            </div>
          </div>
        )}
        {early.length > 0 && <p className="text-[13px] text-muted">Too early to compare: {early.map((s) => s.label).join(", ")}</p>}
        <details className="group text-[13px] text-muted">
          <summary className="flex cursor-pointer list-none items-center gap-1 py-1 underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">
            Where&apos;s this from?
            <svg width="10" height="10" viewBox="0 0 12 12" className="fill-none stroke-current stroke-[1.6] transition-transform group-open:rotate-180" aria-hidden>
              <path d="m2 4 4 4 4-4" />
            </svg>
          </summary>
          <p className="mt-0.5 max-w-[60ch]">
            Then is your first few recordings with that skill, now is your latest few. Longer bars are better. Only real recordings count, not chapter practice, and a
            change shows only when it&apos;s bigger than a normal day&apos;s ups and downs.
          </p>
        </details>
      </div>
    </div>
  );
}

/** How well, 0-1, so a longer bar is always better: slips are scaled against a clearly-a-problem level. */
function quality(kind: "rate" | "score", flagAt: number, v: number) {
  return kind === "rate" ? Math.max(0.04, 1 - Math.min(1, v / (flagAt * 2.5))) : Math.max(0.04, v / 100);
}

const VERDICT = {
  better: { text: "Better", className: "text-olive" },
  steady: { text: "About the same", className: "text-muted" },
  worse: { text: "Slipping", className: "text-bad" },
} as const;

function SkillRow({ skill }: { skill: ProgressView["skills"][number] }) {
  const p = skill.progress!;
  const v = VERDICT[p.direction];
  const then = quality(skill.kind, skill.flagAt, p.then);
  const now = quality(skill.kind, skill.flagAt, p.now);
  return (
    <li className="border-b border-line py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate text-[16px] font-medium">{skill.label}</span>
        <span className={`shrink-0 text-[14px] font-medium ${v.className}`}>{v.text}</span>
      </div>
      <div className="mt-2 flex flex-col gap-1" role="img" aria-label={`${skill.label}: ${v.text.toLowerCase()}`}>
        <span className="block h-[7px] rounded-full bg-tint-strong" style={{ width: `${then * 100}%` }} />
        <span className={`block h-[7px] rounded-full ${p.direction === "better" ? "bg-olive" : "bg-ink"}`} style={{ width: `${now * 100}%` }} />
      </div>
    </li>
  );
}

function Legend() {
  return (
    <span className="flex items-center gap-3 text-[12px] text-muted" aria-hidden>
      <span className="flex items-center gap-1.5">
        <span className="h-[7px] w-4 rounded-full bg-tint-strong" />
        Then
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-[7px] w-4 rounded-full bg-ink" />
        Now
      </span>
    </span>
  );
}
