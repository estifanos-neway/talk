"use client";

import { useEffect, useRef, useState } from "react";
import { LEVELS, type LevelCode } from "@/lib/levels";
import { playReward } from "@/lib/rewards/sound";
import { PAINTING_TOP } from "./gallery";
import { GoalRing } from "./goal-ring";

const BAND_AT: Partial<Record<LevelCode, string>> = { C2: "Advanced", B2: "Independent", A1: "Starting" };

type Props =
  | { kind: "level"; from: LevelCode; to: LevelCode }
  | { kind: "goal"; goal: number; minutes: number; daysThisWeek: number };

/**
 * The big reward, over Today. A new level is rare and full-screen: the ladder's dot climbs a rung over the painting,
 * with three marimba notes. The same moment, smaller, when the daily goal is met through a recorded talk (a lesson
 * that meets it shows it on its own ending instead).
 */
export function Celebration(props: Props) {
  const [open, setOpen] = useState(true);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    playReward(props.kind === "level" ? "level" : "goal");
    button.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.kind]);
  // The new level fills the screen with the painting: while it shows, the status bar takes the sky colour too.
  useEffect(() => {
    if (!open || props.kind !== "level") return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    const before = meta.content;
    meta.content = PAINTING_TOP;
    return () => void (meta.content = before);
  }, [open, props.kind]);
  if (!open) return null;

  if (props.kind === "goal")
    return (
      <div role="dialog" aria-modal="true" aria-labelledby="goal-done" className="step-in fixed inset-0 z-50 flex items-end justify-center bg-ink/30 p-4 sm:items-center">
        <div className="flex w-full max-w-[420px] flex-col items-start gap-1 rounded-[18px] bg-paper p-6 pb-5">
          <GoalRing minutes={props.minutes} goal={props.goal} size={96} animate />
          <h2 id="goal-done" className="serif mt-2 text-[40px] leading-tight italic">
            Today&apos;s goal, done.
          </h2>
          <p className="text-[15px] text-muted">
            {props.goal} minutes of practice. That&apos;s {props.daysThisWeek} day{props.daysThisWeek === 1 ? "" : "s"} this week.
          </p>
          <button ref={button} onClick={() => setOpen(false)} className="mt-6 flex min-h-[52px] w-full items-center justify-center rounded-[10px] bg-ink text-[17px] font-medium text-white hover:bg-[#41413e]">
            Keep going
          </button>
        </div>
      </div>
    );

  const { from, to } = props;
  const row = (code: LevelCode) => LEVELS.findIndex((l) => l.code === code);
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="new-level" className="fixed inset-0 z-50 flex flex-col bg-ink">
      <div className="level-glow absolute inset-0 bg-[url(/art/sky-and-fields.png)] bg-cover bg-[40%_50%]" aria-hidden />
      <div className="relative mx-auto flex w-full max-w-[520px] flex-1 flex-col justify-between px-6 pt-[max(48px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
        <div className="step-in text-white [text-shadow:0_1px_18px_rgba(0,0,0,.35)]">
          <span className="text-[13px] font-semibold tracking-[0.12em] uppercase">New level</span>
          <h2 id="new-level" className="serif mt-1 text-[78px] leading-[0.95] italic">
            {to}
            <span className="block font-sans text-[32px] font-normal tracking-[-0.035em] not-italic opacity-90">{LEVELS[row(to)].band} speaker</span>
          </h2>
        </div>
        <div className="rounded-[18px] bg-paper p-5">
          <ol className="relative flex h-[250px] flex-col" aria-label={`From ${from} to ${to}`}>
            <span className="absolute top-[8.333%] bottom-[8.333%] left-[104px] w-px bg-rule" aria-hidden />
            {/* The dot climbs from the old rung to the new one. */}
            <span
              className="level-climb absolute left-[98px] h-[13px] w-[13px] -translate-y-1/2 rounded-full bg-olive shadow-[0_0_0_4px_var(--paper)]"
              style={{ top: `${((row(to) + 0.5) / 6) * 100}%`, ["--climb-from" as string]: `${(row(from) - row(to)) * (250 / 6)}px` }}
              aria-hidden
            />
            {LEVELS.map((l) => (
              <li key={l.code} className="relative grid flex-1 grid-cols-[104px_1fr] items-center">
                <span className="serif text-[18px] italic">{BAND_AT[l.code] ?? ""}</span>
                {l.code !== to && <span className="absolute top-1/2 left-[97px] h-px w-[15px] bg-rule" aria-hidden />}
                <span className="flex items-baseline gap-3 pl-6">
                  <span className={l.code === to ? "text-[26px] font-[650] text-olive" : l.code === from ? "text-[18px] text-muted line-through decoration-1" : "text-[18px]"}>{l.code}</span>
                  {l.code === to && <span className="text-[12px] text-olive">New</span>}
                </span>
              </li>
            ))}
          </ol>
          <button ref={button} onClick={() => setOpen(false)} className="mt-4 flex min-h-[52px] w-full items-center justify-center rounded-[10px] bg-ink text-[17px] font-medium text-white hover:bg-[#41413e]">
            Keep going
          </button>
        </div>
      </div>
    </div>
  );
}
