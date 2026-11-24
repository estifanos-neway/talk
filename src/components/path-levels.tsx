"use client";

import { useState } from "react";
import Link from "next/link";
import type {
  MomentGroup,
  PathChapter,
  PathView,
} from "@/lib/curriculum/service";

/**
 * The path, top to bottom like episodes: finished chapters folded at the top, the current one (large, with a
 * progress ring; tap it to continue), then what's ahead in full colour, each open to start. Every moment from the
 * user's recordings sits in a chapter on its skill, or in one "Quick fixes" stop for one-off slips.
 */
export function PathLevels({
  chapters,
  quick = null,
  grow = "card",
}: {
  chapters: PathChapter[];
  quick?: PathView["quick"];
  grow?: "card" | "link";
}) {
  const finished = chapters.filter((c) => c.state === "finished");
  const current = chapters.find((c) => c.state === "current");
  const ahead = chapters.filter(
    (c) => c.state === "next" || c.state === "upcoming",
  );
  // History stays folded so the next stop is at the front; with nothing at all to do, the finished chapters are shown.
  const [open, setOpen] = useState(!current && !ahead.length && !quick);

  // Each row is one stop on the line; rows share the height, and each draws its own piece of the dashed line so it
  // starts at the first token and ends at the last, however many there are.
  const rows: { key: string; node: React.ReactNode }[] = [];
  if (finished.length)
    rows.push({
      key: "finished",
      node: (
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="grid w-full grid-cols-[64px_1fr] items-center gap-4 text-left"
        >
          <Token chapter={finished[0]} size={40} dim glyph="tick" />
          <span className="text-[18px] text-muted">
            {finished.length} finished
            <span className="block text-[13px]">
              {open ? "Tap to fold them away" : "Tap to see them"}
            </span>
          </span>
        </button>
      ),
    });
  if (open)
    for (const c of finished)
      rows.push({
        key: c.id,
        node: (
          <div className="grid grid-cols-[64px_1fr] items-center gap-4">
            <Token chapter={c} size={48} dim badge="tick" />
            <span className="min-w-0 text-[18px] text-muted">
              <Title>{c.title}</Title>
              <Line>
                {c.mastered
                  ? "Mastered"
                  : c.kept
                    ? "Score kept, coming back soon"
                    : "Finished, coming back for a short review"}
              </Line>
            </span>
          </div>
        ),
      });
  if (current)
    rows.push({
      key: current.id,
      node: (
        <div className="grid grid-cols-[64px_1fr] items-center gap-4">
          <Link
            href={current.href}
            aria-label={`Continue: ${current.title}`}
            className="relative grid h-16 w-16 place-items-center justify-self-center"
          >
            <Ring done={current.done} total={current.total} />
            <Token chapter={current} size={64} />
            <span
              className="absolute grid h-10 w-10 place-items-center rounded-full bg-paper/90 text-ink"
              aria-hidden
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 16 16"
                className="translate-x-px fill-current"
              >
                <path d="M3 1.5v13l11-6.5z" />
              </svg>
            </span>
          </Link>
          <Link
            href={current.href}
            className="-mx-2.5 -my-1.5 block min-w-0 rounded-[10px] px-2.5 py-1.5 hover:bg-tint"
          >
            <span className="serif block text-[26px] leading-[1.1] text-olive lg:text-[32px]">
              <Title lines={3}>{current.title}</Title>
            </span>
            <Line>
              {current.moments ? momentsLine(current.moments) : current.line}
              {current.total
                ? current.done
                  ? ` · ${current.done} of ${current.total} steps done`
                  : ` · ${current.total} short steps`
                : ""}
            </Line>
          </Link>
        </div>
      ),
    });
  for (const c of ahead)
    rows.push({
      key: c.id,
      node: (
        <div className="grid grid-cols-[64px_1fr] items-center gap-4">
          <Link
            href={c.href}
            aria-label={c.title}
            className="justify-self-center"
          >
            <Token chapter={c} size={48} />
          </Link>
          <Link
            href={c.href}
            className="-mx-2.5 -my-1.5 block min-w-0 rounded-[10px] px-2.5 py-1.5 text-[18px] hover:bg-tint"
          >
            <Title>{c.title}</Title>
            <Line>
              {c.easierAfter
                ? `Easier after “${c.easierAfter}”`
                : c.moments
                  ? momentsLine(c.moments)
                  : c.line}
              {c.state === "next" ? " · next" : ""}
            </Line>
          </Link>
        </div>
      ),
    });

  // One-off slips from the latest recordings, practised one by one. With no chapter to do, this is the next stop.
  if (quick) {
    const lead = !current && !ahead.length;
    const token = { skill: "quick-fixes", axis: "grammar" } as PathChapter;
    rows.push({
      key: "quick",
      node: (
        <div className="grid grid-cols-[64px_1fr] items-center gap-4">
          <Link
            href={quick.href}
            aria-label="Quick fixes"
            className="relative grid h-16 w-16 place-items-center justify-self-center"
          >
            {lead && (
              <span
                className="absolute -inset-[7px] rounded-full border-[3px] border-olive"
                aria-hidden
              />
            )}
            <Token chapter={token} size={lead ? 64 : 48} />
          </Link>
          <Link
            href={quick.href}
            className="-mx-2.5 -my-1.5 block min-w-0 rounded-[10px] px-2.5 py-1.5 hover:bg-tint"
          >
            {lead ? (
              <span className="serif block text-[26px] leading-[1.1] text-olive lg:text-[32px]">
                Quick fixes
              </span>
            ) : (
              <span className="block text-[18px]">Quick fixes</span>
            )}
            <Line>
              {quick.count} one-off slip{quick.count === 1 ? "" : "s"} from{" "}
              {quick.from
                ? quick.from
                : `your last ${quick.recordings} recordings`}
            </Line>
          </Link>
        </div>
      ),
    });
  }

  // The end of the line, at the bottom of the screen: a shaded card on how the path grows, a way to add to it now,
  // and (until the desktop app is connected) a link to record meetings. The same card whether or not a goal is picked.
  const empty = !current && !ahead.length && !quick;
  if (empty || ahead.length + (quick ? 1 : 0) < 3)
    rows.push({
      key: "more",
      node: (
        <div className="grid grid-cols-[64px_1fr] items-center gap-4">
          <span
            className="relative grid h-10 w-10 place-items-center justify-self-center rounded-full border-[1.5px] border-dashed border-rule bg-paper text-[20px] text-muted"
            aria-hidden
          >
            +
            {/* The line runs up from this stop to the one above, however far away it is. */}
            {rows.length > 0 && (
              <span className="pointer-events-none absolute bottom-full left-1/2 h-[2000px] w-0.5 -translate-x-1/2 bg-[repeating-linear-gradient(to_top,var(--rule)_0_6px,transparent_6px_11px)]" />
            )}
          </span>
          <GrowCard open={grow === "card"} />
        </div>
      ),
    });

  return (
    <ol
      className="-mx-3 flex max-h-[600px] min-h-0 flex-1 flex-col overflow-y-auto px-3 py-2"
      aria-label="Your path"
    >
      {rows.map((r, i) => (
        <li
          key={r.key}
          className={`relative flex min-h-[108px] flex-col ${r.key === "more" ? "flex-[1_0_auto] justify-end overflow-hidden pt-6" : "justify-center"}`}
        >
          {r.key !== "more" && (
            <span
              className="pointer-events-none absolute left-[31px] w-0.5 bg-[repeating-linear-gradient(var(--rule)_0_6px,transparent_6px_11px)]"
              style={{
                top: i === 0 ? "50%" : 0,
                bottom: i === rows.length - 1 ? "50%" : 0,
              }}
              aria-hidden
            />
          )}
          <div className="relative">{r.node}</div>
        </li>
      ))}
    </ol>
  );
}

function momentsLine(g: MomentGroup): string {
  return `${g.count} moment${g.count === 1 ? "" : "s"} from ${g.from ?? `${g.recordings} recordings`}`;
}

function Title({
  children,
  lines = 2,
}: {
  children: React.ReactNode;
  lines?: 2 | 3;
}) {
  return (
    <span
      className={`block leading-[1.2] ${lines === 3 ? "line-clamp-3" : "line-clamp-2"}`}
    >
      {children}
    </span>
  );
}

function Line({ children }: { children: React.ReactNode }) {
  return (
    <span className="mt-0.5 block truncate font-sans text-[13px] tracking-normal text-muted">
      {children}
    </span>
  );
}

/** Progress around the current chapter's token. */
function Ring({ done, total }: { done: number; total: number }) {
  const r = 38;
  const c = 2 * Math.PI * r;
  const share = total ? Math.min(1, done / total) : 0;
  return (
    <svg
      viewBox="0 0 82 82"
      className="absolute -inset-[9px] h-[82px] w-[82px]"
      aria-hidden
    >
      <circle
        cx="41"
        cy="41"
        r={r}
        fill="none"
        stroke="var(--olive-soft)"
        strokeWidth="4"
      />
      <circle
        cx="41"
        cy="41"
        r={r}
        fill="none"
        stroke="var(--olive)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={`${c * share} ${c}`}
        transform="rotate(-90 41 41)"
      />
    </svg>
  );
}

/** A round crop of the painting, different for each skill, with a small sign for its area. */
function Token({
  chapter,
  size,
  dim = false,
  badge,
  glyph,
}: {
  chapter: PathChapter;
  size: number;
  dim?: boolean;
  badge?: "tick";
  glyph?: "tick";
}) {
  const hash = [...chapter.skill].reduce(
    (h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0,
    7,
  );
  const pos = `${hash % 100}% ${(hash >> 8) % 100}%`;
  return (
    <span
      className={`relative grid shrink-0 place-items-center justify-self-center rounded-full text-white shadow-[0_0_0_4px_var(--paper),0_0_0_5px_var(--line)] ${dim ? "brightness-110 contrast-75 grayscale" : ""}`}
      style={{
        width: size,
        height: size,
        background: `url(/art/sky-and-fields.png) ${pos} / 360% auto`,
      }}
      aria-hidden
    >
      <Glyph kind={glyph ?? glyphFor(chapter)} />
      {badge && (
        <span className="absolute -right-1 -bottom-1 grid h-5 w-5 place-items-center rounded-full bg-rule text-white shadow-[0_0_0_3px_var(--paper)]">
          <svg
            width="11"
            height="11"
            viewBox="0 0 16 16"
            className="fill-none stroke-current stroke-[2.2]"
          >
            <path d="m3.5 8.2 3 3 6-6.2" />
          </svg>
        </span>
      )}
    </span>
  );
}

type GlyphKind =
  "answer" | "grammar" | "sound" | "pace" | "flow" | "words" | "tick";

function glyphFor(c: PathChapter): GlyphKind {
  if (c.axis === "structure") return "answer";
  if (c.axis === "grammar") return "grammar";
  if (c.axis === "vocabulary") return "words";
  if (c.axis === "fluency") return c.skill === "flu.pace" ? "pace" : "flow";
  return "sound";
}

const GLYPHS: Record<GlyphKind, React.ReactNode> = {
  answer: <path d="M4 5h16v10H9l-5 4zM8 9h8M8 12h5" />,
  grammar: (
    <path d="M3 18 7.5 6 12 18M4.7 14h5.6M14 12.5c0-1.6 1.2-2.5 2.8-2.5s2.7.9 2.7 2.5V18m0-3c-.6 2-5.5 2.6-5.5 0 0-1.6 2-2 5.5-2" />
  ),
  sound: <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" />,
  pace: <path d="M4 17a8 8 0 1 1 16 0M12 17l4-5" />,
  flow: <path d="M4 12h3l2-5 3 10 2-5h6" />,
  words: <path d="M5 4h10l4 4v12H5zM9 11h6M9 15h4" />,
  tick: <path d="m6 12.5 4 4 8-9" />,
};

function Glyph({ kind }: { kind: GlyphKind }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[42%] w-[42%] fill-none stroke-current stroke-[1.9] drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
      aria-hidden
    >
      {GLYPHS[kind]}
    </svg>
  );
}

const GROW = [
  {
    href: "/practice",
    label: "Talk",
    detail: "2 minutes, any topic",
    icon: (
      <>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      </>
    ),
  },
  {
    href: "/sessions/new",
    label: "Upload",
    detail: "a meeting or memo",
    icon: <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />,
  },
  {
    href: "/connect",
    label: "Meetings",
    detail: "record calls on your computer",
    icon: <path d="M5 5h14v10H5zM3 19h18" />,
  },
];

/**
 * The end of the path: the three ways to give Talk more to learn from. Shown open when the path is nearly empty or the
 * user is new; otherwise folded into a small "Grow your path" link.
 */
function GrowCard({ open: startOpen }: { open: boolean }) {
  const [open, setOpen] = useState(startOpen);
  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        className="justify-self-start py-2 text-[15px] text-muted underline underline-offset-4"
      >
        Grow your path
      </button>
    );
  return (
    <div className="rounded-[16px] bg-tint px-4 py-3.5">
      <p className="serif text-[21px] leading-[1.15] tracking-[-0.02em]">
        Grow your path.
      </p>
      <p className="mt-0.5 text-[13px] text-muted">
        Talk builds chapters from how you speak.
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {GROW.map((g) => (
          <Link
            key={g.href}
            href={g.href}
            className="rounded-[12px] bg-paper px-2 py-2.5 text-center text-[13px] hover:bg-white"
          >
            <span className="mx-auto mb-1.5 grid h-9 w-9 place-items-center rounded-full bg-tint">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                className="fill-none stroke-current stroke-[1.8]"
                aria-hidden
              >
                {g.icon}
              </svg>
            </span>
            {g.label}
            <span className="mt-0.5 block text-[11px] leading-snug text-muted">
              {g.detail}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
