import { Suspense } from "react";
import { Artwork } from "@/components/gallery";
import { getProgressView, spokenMinutes, type ProgressView } from "@/lib/curriculum/service";
import { getLessonStatuses, listDrills, listSessions } from "@/lib/db";
import { getGoalStatus } from "@/lib/goal/service";
import { LEVELS, levelFor, type LevelCode } from "@/lib/levels";
import { buildProfile } from "@/lib/profile";
import type { Climb } from "@/lib/rewards/climb";
import { getClimb } from "@/lib/rewards/service";
import { currentUserId } from "@/lib/current-user";

/**
 * Progress as a celebration: your level, three numbers that only go up (minutes spoken, stops done, goal days), your
 * climb on the same ladder as Today, and what got better. Nothing here falls: no slipping lines, no scores going down.
 */
export default function ProgressPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Progress />
    </Suspense>
  );
}

async function Progress() {
  const userId = await currentUserId();
  const [sessions, drills, statuses, view, minutes, goal] = await Promise.all([
    listSessions(userId),
    listDrills(userId),
    getLessonStatuses(userId),
    getProgressView(userId),
    spokenMinutes(userId),
    getGoalStatus(userId),
  ]);
  const profile = buildProfile(sessions, drills, statuses);
  const level = levelFor(profile.level);
  const climb = await getClimb(userId, sessions, profile.level);
  const first = sessions.filter((s) => s.status === "done").at(-1)?.createdAt ?? null;

  const stats: [number, string][] = [
    [minutes, "min spoken"],
    [view.chaptersFinished, view.chaptersFinished === 1 ? "stop done" : "stops done"],
    [goal.goalDays, goal.goalDays === 1 ? "goal day" : "goal days"],
  ];

  const title = (
    <h1 className="serif text-[clamp(46px,12.5vw,58px)] italic lg:text-[88px]">
      {level?.band ?? "Finding your"}
      <span className="-mt-1 block font-sans text-[0.5em] font-normal tracking-[-0.035em] text-muted not-italic">{level ? "speaker" : "level"}</span>
    </h1>
  );
  const numbers = (
    <dl className="grid grid-cols-3 gap-3">
      {stats.map(([n, label]) => (
        <div key={label} className="flex flex-col-reverse justify-end">
          <dt className="mt-1 text-[13px] text-muted">{label}</dt>
          <dd className="serif text-[44px] leading-none text-olive lg:text-[60px]">{n}</dd>
        </div>
      ))}
    </dl>
  );

  return (
    <div className="screen flex flex-col gap-6 pt-1 pb-6 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(240px,340px)] lg:gap-14 lg:pt-2">
      <div className="flex flex-col gap-6">
        {title}
        {numbers}
        <div className="hidden lg:block">
          <Gains view={view} />
        </div>
      </div>
      <div className="grid min-h-[300px] flex-1 grid-cols-[1fr_76px] items-stretch gap-4 lg:contents">
        <div className="flex flex-col justify-center lg:w-[300px] lg:self-stretch lg:py-4">
          <ClimbLadder current={(level?.code as LevelCode) ?? null} climb={climb} />
        </div>
        <div className="relative">
          <Artwork className="h-full min-h-[300px] lg:min-h-0" sizes="(min-width: 1024px) 340px, 76px" position="45% 50%" />
          {first && <span className="absolute right-0 bottom-2 left-0 text-center text-[11px] leading-tight text-white [text-shadow:0_1px_6px_rgba(0,0,0,.5)] lg:bottom-4 lg:text-[13px]">{since(first)}</span>}
        </div>
      </div>
      <div className="lg:hidden">
        <Gains view={view} />
      </div>
    </div>
  );
}

/** How long you've been talking with Talk, under the painting ("2 weeks of talking"). */
function since(firstAt: string): string {
  const days = Math.max(0, Math.floor((Date.now() - new Date(firstAt).getTime()) / 86_400_000));
  if (days < 1) return "Day one";
  if (days < 14) return `${days} day${days === 1 ? "" : "s"} of talking`;
  if (days < 60) return `${Math.floor(days / 7)} weeks of talking`;
  return `${Math.floor(days / 30)} months of talking`;
}

/** Row centres on the ladder: C2 at the top (row 0) to A1 at the bottom (row 5); `v` is 0 (A1) to 5 (C2). */
const topAt = (v: number) => `${((5 - v + 0.5) / 6) * 100}%`;
const BAND_AT: Partial<Record<LevelCode, string>> = { C2: "Advanced", B2: "Independent", A1: "Starting" };

/**
 * The Today ladder with your climb drawn on it: where you started (a ring), an olive line, and your dot part of the
 * way above your level. No numbers on the climb itself.
 */
function ClimbLadder({ current, climb }: { current: LevelCode | null; climb: Climb | null }) {
  return (
    <div className="relative flex h-full max-h-[420px] min-h-[300px] flex-col lg:max-h-[560px]">
      <ol className="relative flex h-full flex-col" aria-label="Speaking levels">
        <span className="absolute top-[8.333%] bottom-[8.333%] left-[104px] w-px bg-rule lg:left-[124px]" aria-hidden />
        {LEVELS.map((l) => (
          <li key={l.code} className="relative grid flex-1 grid-cols-[104px_1fr] items-center lg:grid-cols-[124px_1fr]" aria-current={l.code === current ? "step" : undefined}>
            <span className="serif text-[18px] italic lg:text-[22px]">{BAND_AT[l.code] ?? ""}</span>
            <span className="absolute top-1/2 left-[97px] h-px w-[15px] bg-rule lg:left-[117px]" aria-hidden />
            <span className={`pl-6 lg:pl-8 ${l.code === current ? "text-[22px] font-[650] lg:text-[26px]" : "text-[17px] text-muted lg:text-[19px]"}`}>{l.code}</span>
          </li>
        ))}
      </ol>
      {climb && (
        <div aria-label={`You started at ${LEVELS[5 - Math.floor(climb.start)]?.code ?? ""} and are now part of the way above ${current ?? ""}`} role="img" className="pointer-events-none absolute inset-0">
          {climb.now > climb.start && (
            <span className="absolute left-[103px] w-[3px] rounded-full bg-olive lg:left-[123px]" style={{ top: topAt(climb.now), height: `${((climb.now - climb.start) / 6) * 100}%` }} />
          )}
          <span className="absolute left-[99px] h-[11px] w-[11px] -translate-y-1/2 rounded-full border-2 border-olive bg-paper lg:left-[119px]" style={{ top: topAt(climb.start) }} />
          <span className="absolute right-0 -translate-y-1/2 text-[12px] text-muted" style={{ top: topAt(climb.start) }}>
            your start
          </span>
          <span className="absolute left-[97px] h-[15px] w-[15px] -translate-y-1/2 rounded-full bg-olive shadow-[0_0_0_4px_var(--paper)] lg:left-[117px]" style={{ top: topAt(climb.now) }} />
          {climb.now - climb.start > 0.3 && (
            <span className="absolute right-0 -translate-y-1/2 text-[12px] font-medium text-olive" style={{ top: topAt(climb.now) }}>
              you are here
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** What got better, from your own recordings: only gains and mastered skills, each with its then and now. */
function Gains({ view }: { view: ProgressView }) {
  const gains = view.skills.filter((s) => s.mastered || s.progress?.direction === "better");
  return (
    <section aria-labelledby="gains">
      <h2 id="gains" className="text-[17px] font-medium">
        What got better
      </h2>
      {gains.length ? (
        <ul className="mt-2 border-t border-line">
          {gains.map((s) => (
            <li key={s.id} className="flex items-baseline justify-between gap-3 border-b border-line py-3">
              <span className="flex min-w-0 items-baseline gap-2.5">
                <svg width="14" height="14" viewBox="0 0 24 24" className="shrink-0 translate-y-[1px] fill-none stroke-ink stroke-[2.6]" aria-hidden>
                  <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="truncate text-[16px] font-medium">{s.label}</span>
              </span>
              <span className="shrink-0 text-[14px] text-muted">{gainLine(s)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 max-w-[40ch] text-[15px] text-muted">Your first gains show up here as you keep talking: each one compares your first recordings with your latest.</p>
      )}
      <details className="group mt-3 text-[13px] text-muted">
        <summary className="flex cursor-pointer list-none items-center gap-1 py-1 underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">
          Where&apos;s this from?
          <svg width="10" height="10" viewBox="0 0 12 12" className="fill-none stroke-current stroke-[1.6] transition-transform group-open:rotate-180" aria-hidden>
            <path d="m2 4 4 4 4-4" />
          </svg>
        </summary>
        <p className="mt-0.5 max-w-[60ch]">
          Your dot&apos;s place between levels comes from the same estimate that sets your level, smoothed over your recent talks, and it never moves down on screen. A skill shows here once
          your latest recordings beat your first ones by more than a normal day&apos;s ups and downs. Minutes spoken count your recordings and lesson answers; goal days are the days you met
          your daily goal.
        </p>
      </details>
    </section>
  );
}

function gainLine(s: ProgressView["skills"][number]): string {
  if (!s.progress) return "Mastered";
  const { then, now } = s.progress;
  if (s.kind === "rate") return `slips ${Math.round(then * 100)}% → ${Math.round(now * 100)}%`;
  return `${Math.round(then)} → ${Math.round(now)}`;
}
