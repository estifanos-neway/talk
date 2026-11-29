"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { setAccentAction } from "@/app/goals/actions";
import type { IssuesView, IssueView } from "@/lib/curriculum/service";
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
            <PrimaryLink href="/practice">Talk about something</PrimaryLink>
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
            ? `Early signs from ${view.recordings} recording${view.recordings === 1 ? "" : "s"}. Tap one to work on it.`
            : `From ${view.recordings} recording${view.recordings === 1 ? "" : "s"}. Tap one to work on it.`}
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

/** One issue as one row: tap anywhere to work on it (its chapter, or a short practice made for it). */
function Issue({ issue, rank }: { issue: IssueView; rank: number }) {
  // A one-letter "example" (some sound measures) says nothing: show how often it came up instead.
  const first = issue.examples.find((e) => e.said.trim().length > 2);
  const better = first?.better && first.better.split(/\s+/).length <= 12 ? first.better : null;
  const quote = issue.axis !== "fluency";
  return (
    <li className="border-b border-line lg:rounded-[12px] lg:border-0 lg:bg-tint">
      <Link href={issue.href} className="group grid grid-cols-[24px_1fr_auto] items-center gap-x-3 py-4 lg:p-6">
        <span className="serif self-start pt-0.5 text-[26px] text-muted" aria-hidden>
          {rank}
        </span>
        <span className="min-w-0">
          <span className="serif block text-[24px] leading-tight [word-spacing:0.08em] lg:text-[30px]">
            {issue.label}
            {issue.early && <span className="ml-2 align-middle font-sans text-[12px] tracking-normal text-muted not-italic">early sign</span>}
          </span>
          <span className="mt-0.5 line-clamp-2 block text-[14px] text-muted">
            {first ? (
              <>
                {quote ? `“${first.said}”` : first.said}
                {better && <span className="text-olive"> → {better}</span>}
              </>
            ) : (
              issue.seen
            )}
          </span>
          <span className="mt-1.5 block text-[14px] font-medium group-hover:underline group-hover:underline-offset-4">{issue.action}</span>
        </span>
        <span className="grid h-11 w-11 place-items-center rounded-full bg-ink text-white transition-transform group-hover:scale-105" aria-hidden>
          <svg width="13" height="13" viewBox="0 0 16 16" className="translate-x-px fill-current">
            <path d="M3 1.5v13l11-6.5z" />
          </svg>
        </span>
      </Link>
    </li>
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
