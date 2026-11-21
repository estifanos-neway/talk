"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

export interface RecordingRow {
  id: string;
  title: string;
  kind: string;
  status: string;
  date: string;
  icon: "meeting" | "practice" | "dictation";
  attention: boolean;
}

/** Searchable list of recordings. Each row opens one recording. */
export function RecordingsList({ rows }: { rows: RecordingRow[] }) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? rows.filter((r) => `${r.title} ${r.kind} ${r.status} ${r.date}`.toLowerCase().includes(q)) : rows;
  }, [rows, query]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <label htmlFor="recording-search" className="sr-only">
        Search recordings
      </label>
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
      <p className="mt-4 mb-1 text-[14px] text-muted" role="status">
        {query ? `${shown.length} of ${rows.length} recordings` : `${rows.length} recording${rows.length === 1 ? "" : "s"}`}
      </p>
      <ul className="min-h-0 flex-1 overflow-y-auto lg:pr-2">
        {shown.map((r) => (
          <li key={r.id}>
            <Link href={`/sessions/${r.id}`} className="group flex items-center gap-4 border-b border-line py-4">
              <Glyph kind={r.icon} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[18px] font-medium group-hover:underline group-hover:underline-offset-4">{r.title}</span>
                <span className={`block truncate text-[14px] ${r.attention ? "text-olive" : "text-muted"}`}>
                  {r.kind} · {r.status} · {r.date}
                </span>
              </span>
              <svg width="8" height="13" viewBox="0 0 8 13" className="shrink-0 fill-none stroke-muted stroke-[1.5]" aria-hidden>
                <path d="m1.5 1.5 5 5-5 5" />
              </svg>
            </Link>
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
