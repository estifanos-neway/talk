"use client";

import { useState } from "react";
import Link from "next/link";
import { groupOf } from "@/lib/curriculum/moment-groups";
import type { PathView } from "@/lib/curriculum/service";
import { PathLevels } from "./path-levels";

/**
 * The top of the path and the path itself: the title with how much is done on the right, the user's goals as chips
 * (each with what's left), and the stops. Selecting goals filters the path to the chapters and slips that serve them;
 * with none selected, everything shows.
 */
const OTHER = "__everything_else";

export function PathBoard({ view }: { view: PathView }) {
  const [selected, setSelected] = useState<string[]>([]);
  // Skills no goal claims still get practised: they sit under one extra "Everything else" chip.
  const claimed = new Set(view.goals.flatMap((g) => g.skills));
  const inChip = (id: string, skill: string) =>
    id === OTHER
      ? !claimed.has(skill)
      : (view.goals.find((g) => g.id === id)?.skills.includes(skill) ?? false);
  const fits = (skill: string) =>
    !selected.length || selected.some((id) => inChip(id, skill));

  const chapters = view.chapters.filter((c) => fits(c.skill));
  const quickMoments = view.quickMoments.filter((m) => fits(m.skill));
  const quickGroup = groupOf(quickMoments);
  const quick =
    view.quick && quickGroup ? { ...view.quick, ...quickGroup } : null;
  const done = view.recentMoments.filter(
    (m) => m.practised && fits(m.skill),
  ).length;

  // What's left for one goal: its open moments, plus its chapters that have no moments (like pace or pauses).
  const toGo = (id: string) =>
    view.recentMoments.filter((m) => !m.practised && inChip(id, m.skill))
      .length +
    view.chapters.filter(
      (c) => c.state !== "finished" && inChip(id, c.skill) && !c.moments,
    ).length;
  const chips = [
    ...view.goals.map((g) => ({ id: g.id, text: g.text })),
    ...(view.goals.length && toGo(OTHER)
      ? [{ id: OTHER, text: "Everything else" }]
      : []),
  ];

  const toggle = (id: string) =>
    setSelected((s) =>
      s.includes(id) ? s.filter((x) => x !== id) : [...s, id],
    );

  return (
    <>
      <div className="flex flex-col items-start gap-3">
        <div className="flex w-full items-baseline justify-between gap-3">
          <h1 className="serif text-[clamp(42px,11.5vw,56px)] italic lg:text-[84px]">
            Your path.
          </h1>
          {view.spokenMinutes > 0 && (
            <Link href="/progress" className="shrink-0 text-[14px] text-muted underline-offset-4 hover:underline" title={`${done} moments practised`}>
              <b className="font-semibold text-ink">{view.spokenMinutes} min</b> spoken
            </Link>
          )}
        </div>
        {/* The goals as chips, after a "+" to add one. A soft fade at the right edge shows the row goes on. */}
          <div className="relative -mx-6 w-[calc(100%+3rem)] sm:-mx-8 sm:w-[calc(100%+4rem)] lg:mx-0 lg:w-full">
            <div
              className="flex gap-2 overflow-x-auto px-6 pr-12 pb-1 [scrollbar-width:none] sm:px-8 lg:px-0"
              role="group"
              aria-label="Filter by goal"
            >
              <Link
                href="/goals"
                aria-label="Add a goal"
                className={`flex shrink-0 items-center justify-center gap-1.5 rounded-full py-1.5 ${chips.length ? "w-[34px]" : "pr-3 pl-2.5"} text-[14px] shadow-[inset_0_0_0_1.5px_var(--line)] hover:bg-tint`}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" className="fill-none stroke-current stroke-[1.7]" aria-hidden>
                  <path d="M6 1.5v9M1.5 6h9" />
                </svg>
                {!chips.length && "Add a goal"}
              </Link>
              {chips.map((g) => {
                const on = selected.includes(g.id);
                const left = toGo(g.id);
                return (
                  <button
                    key={g.id}
                    onClick={() => toggle(g.id)}
                    aria-pressed={on}
                    className={`flex shrink-0 items-center gap-2 rounded-full py-1.5 pr-3 pl-2 text-[14px] transition-colors ${on ? "bg-ink text-white" : "bg-tint hover:bg-tint-strong"}`}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      className="fill-none stroke-current stroke-[1.8]"
                      aria-hidden
                    >
                      <circle cx="12" cy="12" r="8" />
                      <circle cx="12" cy="12" r="3.5" />
                    </svg>
                    {g.text}
                    <span
                      className={`text-[12px] ${on ? "text-white/70" : "text-muted"}`}
                    >
                      {left ? `${left} to go` : "all done"}
                    </span>
                  </button>
                );
              })}
            </div>
            <span
              className="pointer-events-none absolute top-0 right-0 bottom-1 w-14 bg-gradient-to-l from-paper to-transparent"
              aria-hidden
            />
          </div>
      </div>
      <PathLevels
        key={selected.join(",")}
        chapters={chapters}
        quick={quick}
       
      />
    </>
  );
}
