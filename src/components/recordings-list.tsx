"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { minutesLeft, RemoveHeld } from "./remove-held";

export interface RecordingRow {
  id: string;
  title: string;
  kind: string;
  status: string;
  date: string;
  icon: "meeting" | "practice" | "dictation";
  attention: boolean;
  /** Has moments the user hasn't practised yet: marked with a dot. */
  fresh: boolean;
  /** Had moments, and all of them are practised. */
  practised: boolean;
  /** "Today", "Yesterday", "This week", or a month. */
  group: string;
  /** A call recording still in its hour before checking starts (ISO time it starts): it can be removed until then. */
  heldUntil?: string | null;
}

/**
 * The library of everything Talk learns from, newest first and grouped by day. A dot marks recordings with moments
 * not practised yet; each row says where its moments went. Searchable; each row opens one recording.
 */
export function RecordingsList({ rows }: { rows: RecordingRow[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  // Held calls count down to their start; once one starts the page is refreshed so it reads "Analysing".
  const [now, setNow] = useState(() => Date.now());
  const held = rows.some((r) => r.heldUntil);
  useEffect(() => {
    if (!held) return;
    const timer = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(timer);
  }, [held]);
  useEffect(() => {
    if (rows.some((r) => r.heldUntil && Date.parse(r.heldUntil) <= now)) router.refresh();
  }, [now, rows, router]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? rows.filter((r) => `${r.title} ${r.kind} ${r.status} ${r.date}`.toLowerCase().includes(q)) : rows;
  }, [rows, query]);

  return (
    <div className="flex flex-col">
      <label htmlFor="recording-search" className="sr-only">
        Search recordings
      </label>
      {/* The search sticks to the top of the screen once the title has scrolled away. */}
      <div className="sticky top-0 z-10 -mx-6 bg-paper px-6 py-2 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
        <div className="relative">
          <svg className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 fill-none stroke-muted stroke-[1.6]" viewBox="0 0 24 24" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          </svg>
          <input
            id="recording-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search recordings"
            autoComplete="off"
            className="w-full rounded-[7px] bg-tint py-3 pr-4 pl-11 text-[16px] outline-none placeholder:text-muted focus:bg-tint-strong"
          />
        </div>
      </div>
      <p className="mt-2 mb-1 text-[14px] text-muted" role="status">
        {query ? `${shown.length} of ${rows.length} recordings` : `${rows.length} recording${rows.length === 1 ? "" : "s"}`}
      </p>
      <ul>
        {shown.map((r, i) => (
          <li key={r.id}>
            {(i === 0 || shown[i - 1].group !== r.group) && <p className={`mb-0.5 text-[12px] tracking-[0.08em] text-muted uppercase ${i === 0 ? "mt-1" : "mt-5"}`}>{r.group}</p>}
            {r.heldUntil ? (
              <div className="flex items-center gap-4 border-b border-line py-4">
                <Link href={`/sessions/${r.id}`} className="group flex min-w-0 flex-1 items-center gap-4">
                  <Glyph kind={r.icon} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[18px] font-medium group-hover:underline group-hover:underline-offset-4">{r.title}</span>
                    <span className="block truncate text-[14px] text-olive">
                      {r.kind} · Starts in {minutesLeft(Math.max(0, (Date.parse(r.heldUntil) - now) / 1000))}
                    </span>
                  </span>
                </Link>
                <RemoveHeld id={r.id} compact onRemoved={() => router.refresh()} />
              </div>
            ) : (
              <Link href={`/sessions/${r.id}`} className="group flex items-center gap-4 border-b border-line py-4">
                <Glyph kind={r.icon} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[18px] font-medium group-hover:underline group-hover:underline-offset-4">{r.title}</span>
                  <span className={`block truncate text-[14px] ${r.attention ? "text-olive" : "text-muted"}`}>
                    {r.kind} · {r.status}
                    {r.group === "Today" || r.group === "Yesterday" || r.group === "This week" ? "" : ` · ${r.date}`}
                  </span>
                </span>
                {r.fresh ? (
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-olive" aria-label="Not practised yet" />
                ) : r.practised ? (
                  <span className="flex shrink-0 items-center gap-1 text-[13px] text-muted"><svg width="12" height="12" viewBox="0 0 24 24" className="inline-block fill-none stroke-current stroke-[2.8]" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>Practised</span>
                ) : (
                  <svg width="8" height="13" viewBox="0 0 8 13" className="shrink-0 fill-none stroke-muted stroke-[1.5]" aria-hidden>
                    <path d="m1.5 1.5 5 5-5 5" />
                  </svg>
                )}
              </Link>
            )}
          </li>
        ))}
      </ul>
      {!shown.length && <p className="py-6 text-muted">No recordings match &ldquo;{query}&rdquo;.</p>}
    </div>
  );
}

function Glyph({ kind }: { kind: RecordingRow["icon"] }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-white" aria-hidden>
      {kind === "meeting" ? (
        <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]">
          <circle cx="9" cy="8" r="3" />
          <circle cx="17" cy="9" r="2.4" />
          <path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6M15 14.6c2.6-.3 4.8 1 5.5 4.4" />
        </svg>
      ) : kind === "dictation" ? (
        <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]">
          <path d="M4 20h4L19 9l-4-4L4 16v4Z" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      )}
    </span>
  );
}
