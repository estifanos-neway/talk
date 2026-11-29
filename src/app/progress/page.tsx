import { Suspense } from "react";
import Link from "next/link";
import { Artwork } from "@/components/gallery";
import { getProgressView, type ProgressView } from "@/lib/curriculum/service";
import { MIN_COMPARE_MINUTES, MIN_TO_COMPARE } from "@/lib/curriculum/skill-progress";
import { currentUserId } from "@/lib/current-user";

/** Proof you're improving: then and now for the skills on your path, from your own recordings. */
export default function ProgressPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Progress />
    </Suspense>
  );
}

async function Progress() {
  const userId = await currentUserId();
  const view = await getProgressView(userId);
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
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[17px] font-medium">Over time</h2>
          <Legend />
        </div>
        <div>
          <ul className="flex flex-col">
            {compared.map((s) => (
              <SkillRow key={s.id} skill={s} />
            ))}
            {/* Skills that can't be compared yet keep their place on the chart, drawn as empty outlines. */}
            {(early.length || compared.length ? early : GHOSTS).map((s, i) => (
              <SoonRow key={s.id} label={s.label} needs={s.needs} index={i} showNeeds={compared.length > 0} />
            ))}
          </ul>
          {compared.length === 0 && <StartsHere needs={soonest(early)} />}
        </div>
        <details className="group text-[13px] text-muted">
          <summary className="flex cursor-pointer list-none items-center gap-1 py-1 underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">
            Where&apos;s this from?
            <svg width="10" height="10" viewBox="0 0 12 12" className="fill-none stroke-current stroke-[1.6] transition-transform group-open:rotate-180" aria-hidden>
              <path d="m2 4 4 4 4-4" />
            </svg>
          </summary>
          <p className="mt-0.5 max-w-[60ch]">
            Each dot is one recording, oldest on the left; higher is better, and the shaded band is where it counts as fine. Only real recordings count, not chapter practice. &ldquo;Better&rdquo; or &ldquo;Slipping&rdquo; compares your first few recordings with your latest few, and a
            change shows only when it&apos;s bigger than a normal day&apos;s ups and downs.
          </p>
        </details>
      </div>
    </div>
  );
}

/** Stand-in rows when there's no path yet, so the chart still shows its shape. */
const GHOSTS = [1, 2, 3].map((i) => ({ id: `ghost-${i}`, label: "", needs: { recordings: MIN_TO_COMPARE, minutes: MIN_COMPARE_MINUTES } }));

/** The skill closest to having a chart: what it still needs. */
function soonest(skills: { needs: Needs }[]): Needs {
  return skills.map((s) => s.needs).sort((a, b) => a.recordings * 2 + a.minutes - (b.recordings * 2 + b.minutes))[0] ?? { recordings: MIN_TO_COMPARE, minutes: MIN_COMPARE_MINUTES };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} more ${n === 1 ? one : many}`;
type Needs = { recordings: number; minutes: number };
const needsLine = (n: Needs) =>
  n.recordings && n.minutes > n.recordings
    ? `${plural(n.recordings, "recording")}, ${n.minutes} minutes in all`
    : n.recordings
      ? plural(n.recordings, "recording")
      : n.minutes
        ? `${plural(n.minutes, "minute")} of speaking`
        : "your next recording";

/** An empty row on the chart: the skill's name, two outlined bars waiting to fill, and what it still needs. */
function SoonRow({ label, needs, index, showNeeds }: { label: string; needs: Needs; index: number; showNeeds: boolean }) {
  // Varied lengths, so the empty chart still reads as a chart.
  const widths = [[46, 64], [58, 72], [38, 55], [62, 70], [50, 60]][index % 5];
  return (
    <li className="border-b border-line py-2.5" aria-label={label ? `${label}: not enough recordings yet` : undefined}>
      <div className="flex items-baseline justify-between gap-3">
        {label ? <span className="truncate text-[16px] font-medium text-muted">{label}</span> : <span className="h-3 w-32 rounded-full bg-tint" aria-hidden />}
        <span className="shrink-0 text-[13px] text-muted">{showNeeds ? needsLine(needs) : "Soon"}</span>
      </div>
      <svg viewBox="0 0 340 40" className="mt-1.5 block h-10 w-full" preserveAspectRatio="none" aria-hidden>
        <polyline
          points={`8,${widths[0] / 2.5} 120,${widths[1] / 2.5} 230,${(widths[0] + 8) / 2.5} 332,${(widths[1] - 6) / 2.5}`}
          fill="none"
          stroke="#bdbab2"
          strokeWidth="2"
          strokeDasharray="5 5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </li>
  );
}

/** Over the empty chart: it fills in as you go, and how far there is to go. */
function StartsHere({ needs }: { needs: Needs }) {
  const done = Math.max(0, MIN_TO_COMPARE - needs.recordings);
  return (
    <div className="mt-4">
      <div className="flex flex-col gap-3 rounded-[12px] bg-tint p-4">
        <p className="serif text-[24px] italic">Your chart grows here.</p>
        {/* Filled steps only mean done: recordings and minutes of speech are counted apart. */}
        <Steps label="Recordings" done={done} of={MIN_TO_COMPARE} />
        <Steps label="Minutes" done={Math.max(0, MIN_COMPARE_MINUTES - needs.minutes)} of={MIN_COMPARE_MINUTES} />
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 flex-1 text-[14px] text-muted">Keep going: {needsLine(needs)}.</p>
          <Link
            href="/practice"
            className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border-[1.5px] border-[#b9b6ae] px-3.5 text-[14px] font-medium hover:bg-paper"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]" aria-hidden>
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
            Record 2 minutes
          </Link>
        </div>
      </div>
    </div>
  );
}

function Steps({ label, done, of }: { label: string; done: number; of: number }) {
  return (
    <div className="flex items-center gap-3" aria-label={`${label}: ${done} of ${of}`}>
      <span className="w-[84px] shrink-0 text-[13px] text-muted">{label}</span>
      <div className="flex flex-1 gap-1.5" aria-hidden>
        {Array.from({ length: of }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-full ${i < done ? "bg-ink" : "shadow-[inset_0_0_0_1.5px_var(--line)]"}`} />
        ))}
      </div>
    </div>
  );
}

const VERDICT = {
  better: { text: "Better", className: "text-olive", stroke: "var(--olive)" },
  steady: { text: "About the same", className: "text-muted", stroke: "var(--rule)" },
  worse: { text: "Slipping", className: "text-bad", stroke: "var(--bad)" },
} as const;

const W = 340;
const H = 64;
const y = (v: number) => 6 + (1 - v) * (H - 12);

/** A skill over time: one dot per recording, the line through them, and the "fine" band shaded behind. */
function SkillRow({ skill }: { skill: ProgressView["skills"][number] }) {
  const v = VERDICT[skill.progress!.direction];
  // The latest 16 recordings: enough to see the trend, few enough to read.
  const pts = skill.series.slice(-16);
  const x = (i: number) => (pts.length === 1 ? W / 2 : 8 + (i * (W - 16)) / (pts.length - 1));
  const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  return (
    <li className="border-b border-line py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate text-[16px] font-medium">{skill.label}</span>
        <span className={`shrink-0 text-[14px] font-medium ${v.className}`}>{v.text}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1.5 block h-16 w-full" preserveAspectRatio="none" role="img" aria-label={`${skill.label}: ${v.text.toLowerCase()} over ${pts.length} recordings`}>
        <rect x="0" y="0" width={W} height={y(skill.fine)} fill="var(--olive-soft)" />
        <polyline points={line} fill="none" stroke={v.stroke} strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      {/* Dots drawn as HTML so they stay round however wide the line is stretched. */}
      <div className="relative -mt-16 h-16" aria-hidden>
        {pts.map((p, i) => (
          <span
            key={i}
            className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ left: `${(x(i) / W) * 100}%`, top: `${(y(p.value) / H) * 100}%`, background: v.stroke, ...(i === pts.length - 1 ? { width: 12, height: 12 } : pts.length > 10 ? { width: 7, height: 7 } : {}) }}
          />
        ))}
      </div>
    </li>
  );
}

function Legend() {
  return (
    <span className="flex items-center gap-1.5 text-[12px] text-muted" aria-hidden>
      <span className="h-2.5 w-4 rounded-[2px] bg-olive-soft" />
      Fine
    </span>
  );
}
