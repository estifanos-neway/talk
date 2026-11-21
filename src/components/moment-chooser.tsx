"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export interface MomentOption {
  index: number;
  title: string;
  kindLabel: string;
  at: string | null;
}

/**
 * One compact control showing the selected moment; it opens a searchable list (a bottom sheet on phones).
 * Choosing a moment updates the page's ?m= so the server renders it.
 */
export function MomentChooser({ sessionId, options, selected, context }: { sessionId: string; options: MomentOption[]; selected: number; context: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const current = options.find((o) => o.index === selected) ?? options[0];
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => `${o.title} ${o.kindLabel} ${o.at ?? ""}`.toLowerCase().includes(q)) : options;
  }, [options, query]);

  function pick(index: number) {
    dialog.current?.close();
    setQuery("");
    router.replace(`/sessions/${sessionId}?m=${index}`, { scroll: false });
  }

  return (
    <>
      <button
        onClick={() => dialog.current?.showModal()}
        aria-haspopup="dialog"
        className="mb-8 flex w-full max-w-[540px] items-center justify-between gap-6 rounded-[9px] bg-tint px-[19px] py-4 text-left hover:bg-tint-strong"
      >
        <span className="min-w-0">
          <span className="block text-[13px] text-muted">
            Moment {options.indexOf(current) + 1} of {options.length}
          </span>
          <span className="my-0.5 block text-[18px] leading-snug font-[550]">{current.title}</span>
          <span className="block text-[13px] text-muted">{[current.at, current.kindLabel].filter(Boolean).join(" · ")}</span>
        </span>
        <svg width="18" height="12" viewBox="0 0 18 12" className="shrink-0 fill-none stroke-ink stroke-[1.5]" aria-hidden>
          <path d="m2 3 7 7 7-7" />
        </svg>
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="moments-title"
        className="m-auto mb-0 max-h-[85dvh] w-full max-w-none rounded-t-[16px] bg-paper p-6 text-ink sm:mb-auto sm:max-w-[560px] sm:rounded-[12px]"
      >
        <div className="mb-1 flex items-center justify-between">
          <h2 id="moments-title" className="serif text-[30px]">
            Choose a moment
          </h2>
          <button onClick={() => dialog.current?.close()} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-tint">
            <svg width="12" height="12" viewBox="0 0 12 12" className="stroke-ink stroke-[1.5]" aria-hidden>
              <path d="m1 1 10 10M11 1 1 11" />
            </svg>
          </button>
        </div>
        <p className="mb-4 text-[14px] text-muted">{context}</p>
        {options.length > 5 && (
          <>
            <label htmlFor="moment-search" className="sr-only">
              Search moments
            </label>
            <input
              id="moment-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by topic or type"
              autoComplete="off"
              className="mb-3 w-full rounded-[7px] bg-tint px-4 py-3 text-[16px] outline-none placeholder:text-muted"
            />
          </>
        )}
        <ul className="grid gap-0.5">
          {shown.map((o) => (
            <li key={o.index}>
              <button
                onClick={() => pick(o.index)}
                aria-pressed={o.index === current.index}
                className={`flex w-full items-center justify-between gap-4 rounded-[7px] px-3 py-3.5 text-left hover:bg-tint ${o.index === current.index ? "bg-tint" : ""}`}
              >
                <span className="min-w-0">
                  <span className="block text-[17px] font-[550]">{o.title}</span>
                  <span className="block text-[13px] text-muted">{[o.at, o.kindLabel].filter(Boolean).join(" · ")}</span>
                </span>
                {o.index === current.index && (
                  <svg width="18" height="14" viewBox="0 0 18 14" className="shrink-0 fill-none stroke-olive stroke-2" aria-label="Selected">
                    <path d="m1.5 7 5 5 10-10" />
                  </svg>
                )}
              </button>
            </li>
          ))}
        </ul>
        {!shown.length && <p className="py-5 text-muted">No moments match &ldquo;{query}&rdquo;.</p>}
      </dialog>
    </>
  );
}
