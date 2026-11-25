"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { setAccentAction } from "@/app/goals/actions";
import type { IssuesView, IssueView } from "@/lib/curriculum/service";
import { PlayPill } from "./chapter-player";
import { MIN_MINUTES } from "@/lib/curriculum/model";
import { Artwork, PrimaryLink } from "./gallery";

/**
 * What's holding you back: the top three issues, ranked, each with the user's own words (and voice where a clip was
 * saved), why it matters, a way into its chapter, and "that's just my accent" for sounds.
 */
export function IssuesBoard({ view }: { view: IssuesView }) {
  const title = <h1 className="serif text-[clamp(38px,10.5vw,52px)] italic lg:text-[76px]">What&apos;s holding you back.</h1>;

  if (!view.issues.length)
    return (
      <div className="screen grid grid-cols-[1fr_96px] items-stretch gap-6 pt-2 lg:grid-cols-[1fr_420px] lg:gap-16 lg:pt-4">
        <div className="flex flex-col justify-center gap-5">
          {title}
          <p className="max-w-[34ch] text-[18px] text-muted">{emptyLine(view)}</p>
          {view.needs && (
            <div className="flex gap-2" aria-label={`${Math.floor(view.minutes)} of ${MIN_MINUTES} minutes`}>
              {Array.from({ length: MIN_MINUTES }, (_, i) => (
                <span key={i} className={`h-2 w-10 rounded-full ${i < Math.floor(view.minutes) ? "bg-ink" : "shadow-[inset_0_0_0_1.5px_var(--line)]"}`} />
              ))}
            </div>
          )}
          {view.watching.length > 0 && <p className="text-[14px] text-muted">Watching: {view.watching.slice(0, 3).join(", ")}</p>}
          <div>
            <PrimaryLink href="/practice">Talk for two minutes</PrimaryLink>
          </div>
          <AccentNote items={view.accentOk} />
        </div>
        <Artwork className="h-full min-h-[300px]" sizes="(min-width: 1024px) 420px, 96px" position="35% 50%" />
      </div>
    );

  return (
    <div className="screen flex flex-col gap-4 pt-1 lg:gap-8 lg:pt-2">
      <div className="flex flex-col gap-1.5">
        {title}
        <p className="text-[14px] text-muted">
          {view.issues.every((i) => i.early)
            ? `What stands out so far, from ${view.recordings} recording${view.recordings === 1 ? "" : "s"}. Early signs: they firm up as you record more.`
            : `The things that most get in the way, from ${view.recordings} recording${view.recordings === 1 ? "" : "s"}.`}
        </p>
      </div>
      <ol className="flex flex-col lg:grid lg:grid-cols-3 lg:gap-6">
        {view.issues.map((issue, i) => (
          <Issue key={issue.skill} issue={issue} rank={i + 1} />
        ))}
      </ol>
      <AccentNote items={view.accentOk} />
    </div>
  );
}

function emptyLine(view: IssuesView) {
  if (view.needs) {
    const m = view.needs.moreMinutes;
    return `Talk needs ${m} more minute${m === 1 ? "" : "s"} of you speaking, from a recording or two, before it can say.`;
  }
  return "Nothing stands out right now. Keep recording and Talk will tell you if something does.";
}

function Issue({ issue, rank }: { issue: IssueView; rank: number }) {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [pending, start] = useTransition();
  const [first, ...more] = issue.examples;
  if (hidden) return null;
  return (
    <li className={`border-b border-line py-3.5 transition-opacity lg:rounded-[12px] lg:border-0 lg:bg-tint lg:p-6 ${pending ? "opacity-40" : ""}`}>
      <div className="grid grid-cols-[22px_1fr] gap-x-3">
        <span className="serif pt-0.5 text-[22px] text-muted" aria-hidden>
          {rank}
        </span>
        <div className="min-w-0">
          <button onClick={() => setOpen(!open)} aria-expanded={open} className="block w-full text-left">
            <span className="serif block text-[24px] leading-tight lg:text-[30px]">
              {issue.label}
              {issue.early && <span className="ml-2 align-middle font-sans text-[12px] tracking-normal text-muted not-italic">early sign</span>}
            </span>
            <span className="block text-[13px] text-muted">{issue.why}</span>
          </button>
          {first ? <Example ex={first} quote={issue.axis !== "fluency"} /> : <p className="mt-1.5 text-[14px]">{issue.seen}</p>}
          {open && (
            <div className="step-in">
              {more.map((ex, i) => (
                <Example key={i} ex={ex} quote={issue.axis !== "fluency"} />
              ))}
              <p className="mt-2 text-[13px] text-muted">{issue.seen}</p>
            </div>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px]">
            {issue.chapter && (
              <Link href={issue.chapter.href} className="flex items-center gap-1.5 py-1 font-medium underline underline-offset-[5px] hover:text-olive">
                {issue.chapter.done ? "Practise again" : "Practise it"}
                <svg width="7" height="11" viewBox="0 0 8 13" className="fill-none stroke-current stroke-[1.6]" aria-hidden>
                  <path d="m1.5 1.5 5 5-5 5" />
                </svg>
              </Link>
            )}
            {issue.accent && (
              <button
                onClick={() =>
                  start(async () => {
                    await setAccentAction(issue.skill, true);
                    setHidden(true);
                  })
                }
                className="py-1 text-muted underline underline-offset-[5px] hover:text-ink"
              >
                That&apos;s just my accent
              </button>
            )}
            {!open && more.length > 0 && (
              <button onClick={() => setOpen(true)} className="py-1 text-muted hover:text-ink">
                +{more.length} more
              </button>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

function Example({ ex, quote }: { ex: IssueView["examples"][number]; quote: boolean }) {
  // Short fixes read at a glance; long coaching notes belong in the chapter, not here.
  const better = ex.better && ex.better.split(/\s+/).length <= 12 ? ex.better : null;
  return (
    <div className="mt-2 flex items-center gap-3">
      <p className="line-clamp-3 min-w-0 flex-1 text-[15px] leading-snug">
        {quote ? `“${ex.said}”` : ex.said}
        {better && <span className="text-olive"> → {better}</span>}
        {ex.detail && !better && !ex.better && <span className="text-muted"> · {ex.detail}</span>}
      </p>
      {ex.clip && <PlayPill clip={ex.clip} label="You" />}
    </div>
  );
}

function AccentNote({ items }: { items: IssuesView["accentOk"] }) {
  const [list, setList] = useState(items);
  const [, start] = useTransition();
  if (!list.length) return null;
  return (
    <p className="text-[13px] text-muted">
      Left out as your accent:{" "}
      {list.map((x, i) => (
        <span key={x.id}>
          {i > 0 && ", "}
          {x.label}{" "}
          <button
            onClick={() => {
              setList(list.filter((y) => y.id !== x.id));
              start(() => setAccentAction(x.id, false));
            }}
            className="underline underline-offset-4 hover:text-ink"
          >
            undo
          </button>
        </span>
      ))}
    </p>
  );
}
