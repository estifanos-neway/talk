"use client";

import { useState, type ReactNode } from "react";

/** Simple accessible tabs; panels are rendered on the server and passed in. */
export function Tabs({ tabs }: { tabs: { id: string; label: string; badge?: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  return (
    <div>
      <div role="tablist" aria-label="Recording details" className="flex gap-1 overflow-x-auto rounded-full bg-sky-deep/70 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setActive(t.id)}
            className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-[15px] font-semibold transition-colors ${
              active === t.id ? "bg-paper text-ink shadow-[0_2px_0_var(--line)]" : "text-ink-soft hover:text-ink"
            }`}
          >
            {t.label}
            {t.badge && <span className="rounded-full bg-rose px-1.5 text-xs text-paper">{t.badge}</span>}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={active !== t.id} className="pt-6">
          {t.content}
        </div>
      ))}
    </div>
  );
}
