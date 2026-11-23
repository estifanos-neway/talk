"use client";

import { useEffect, useState } from "react";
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

export function PathBoard({ view, desktopConnected }: { view: PathView; desktopConnected: boolean }) {
  const [selected, setSelected] = useState<string[]>([]);
  // Skills no goal claims still get practised: they sit under one extra "Everything else" chip.
  const claimed = new Set(view.goals.flatMap((g) => g.skills));
  const inChip = (id: string, skill: string) => (id === OTHER ? !claimed.has(skill) : (view.goals.find((g) => g.id === id)?.skills.includes(skill) ?? false));
  const fits = (skill: string) => !selected.length || selected.some((id) => inChip(id, skill));

  const chapters = view.chapters.filter((c) => fits(c.skill));
  const quickMoments = view.quickMoments.filter((m) => fits(m.skill));
  const quickGroup = groupOf(quickMoments);
  const quick = view.quick && quickGroup ? { ...view.quick, ...quickGroup } : null;
  const done = view.recentMoments.filter((m) => m.practised && fits(m.skill)).length;

  // What's left for one goal: its open moments, plus its chapters that have no moments (like pace or pauses).
  const toGo = (id: string) =>
    view.recentMoments.filter((m) => !m.practised && inChip(id, m.skill)).length +
    view.chapters.filter((c) => c.state !== "finished" && inChip(id, c.skill) && !c.moments).length;
  const chips = [...view.goals.map((g) => ({ id: g.id, text: g.text })), ...(view.goals.length && toGo(OTHER) ? [{ id: OTHER, text: "Everything else" }] : [])];

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <>
      <div className="flex flex-col items-start gap-3">
        <div className="flex w-full items-baseline justify-between gap-3">
          <h1 className="serif text-[clamp(42px,11.5vw,56px)] italic lg:text-[84px]">Your path.</h1>
          {view.recentMoments.length > 0 && (
            <span className="shrink-0 text-[14px] text-muted">
              <b className="font-semibold text-ink">{done}</b> done
            </span>
          )}
        </div>
        {chips.length > 0 && (
          <div className="-mx-6 flex w-[calc(100%+3rem)] gap-2 overflow-x-auto px-6 pb-1 [scrollbar-width:none] sm:-mx-8 sm:w-[calc(100%+4rem)] sm:px-8 lg:mx-0 lg:w-full lg:px-0" role="group" aria-label="Filter by goal">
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
                  <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]" aria-hidden>
                    <circle cx="12" cy="12" r="8" />
                    <circle cx="12" cy="12" r="3.5" />
                  </svg>
                  {g.text}
                  <span className={`text-[12px] ${on ? "text-white/70" : "text-muted"}`}>{left ? `${left} to go` : "all done"}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      <PathLevels key={selected.join(",")} chapters={chapters} quick={quick} />
      {!desktopConnected && <MeetingsNote />}
    </>
  );
}

/** One small line under the path: meetings are where most chapters come from. Worded for the device in hand. */
function MeetingsNote() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(pointer: coarse) and (max-width: 1023px)");
    const update = () => setPhone(q.matches);
    update();
    q.addEventListener("change", update);
    return () => q.removeEventListener("change", update);
  }, []);
  return (
    <p className="text-[14px] text-muted">
      Want to record your meetings?{" "}
      <Link href="/connect" className="text-ink underline underline-offset-4">
        {phone ? "Connect your computer" : "Get the desktop app"}
      </Link>
    </p>
  );
}
