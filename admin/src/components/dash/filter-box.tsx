"use client";

import { useState, type ReactNode } from "react";

/**
 * The date filter's box: a one-line summary that opens and closes the controls. The choice is kept in a cookie so the
 * next page opens the same way (read on the server, so there's no flash).
 */
export function FilterBox({ summary, initialOpen, children }: { summary: ReactNode; initialOpen: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initialOpen);
  const toggle = () => {
    const next = !open;
    setOpen(next);
    document.cookie = `admin_filter=${next ? "open" : "closed"}; Path=/; Max-Age=31536000; SameSite=Strict`;
  };
  return (
    <section aria-label="Date filter" className="filter-box flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2.5 sm:px-4">
        <div className="min-w-0 text-[15px]">{summary}</div>
        <button type="button" onClick={toggle} aria-expanded={open} className="flex items-center gap-1.5 text-[14px] text-muted hover:text-ink">
          {open ? "Hide filter" : "Change period"}
          <svg viewBox="0 0 12 12" className={`size-3 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true">
            <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      </div>
      {open && <div className="flex flex-col gap-3 px-3 pb-3 sm:px-4 sm:pb-4">{children}</div>}
    </section>
  );
}
