"use client";

import { useState } from "react";
import { LEVELS, type LevelCode } from "@/lib/levels";

/** Where each band's name sits on the scale, as in the approved design. */
const BAND_LABEL_AT: Partial<Record<LevelCode, string>> = { C2: "Advanced", B2: "Independent", A1: "Starting" };

/**
 * The whole six-level speaking range with the user's level marked. Tap a level to see what it means at work,
 * shown right beside it so the scale never grows.
 */
export function LevelScale({ current }: { current: LevelCode | null }) {
  const [selected, setSelected] = useState<LevelCode | null>(null);

  return (
    <ol className="relative flex flex-col" aria-label="Speaking levels">
      {/* The vertical rule, from the first tick to the last. */}
      <span className="absolute top-[18px] bottom-[18px] left-[104px] w-px bg-rule lg:top-[26px] lg:bottom-[26px] lg:left-[150px]" aria-hidden />
      {LEVELS.map((l) => {
        const isCurrent = l.code === current;
        const isSelected = l.code === selected;
        return (
          <li key={l.code}>
            <button
              onClick={() => setSelected(isSelected ? null : l.code)}
              aria-expanded={isSelected}
              aria-label={`${l.code}, ${l.band}${isCurrent ? ", your level" : ""}. ${l.canDo}`}
              className="group relative grid h-9 w-full grid-cols-[104px_1fr] items-center text-left lg:h-[52px] lg:grid-cols-[150px_1fr]"
            >
              <span className="serif text-[18px] italic lg:text-[24px]" aria-hidden>
                {BAND_LABEL_AT[l.code] ?? ""}
              </span>
              {isCurrent ? (
                <span className="absolute top-1/2 left-[98px] h-[13px] w-[13px] -translate-y-1/2 rounded-full bg-olive shadow-[0_0_0_4px_var(--paper)] lg:left-[144px]" aria-hidden />
              ) : (
                <span className="absolute top-1/2 left-[97px] h-px w-[15px] bg-rule lg:left-[143px]" aria-hidden />
              )}
              <span className="flex items-baseline gap-3 pl-6 lg:pl-8">
                <span className={isCurrent ? "text-[26px] font-[650] text-olive lg:text-[32px]" : "text-[18px] group-hover:underline group-hover:underline-offset-4 lg:text-[21px]"}>
                  {l.code}
                </span>
                {(isSelected || (isCurrent && !selected)) && (
                  <span className={`text-[12px] leading-tight lg:text-[13px] ${isCurrent ? "text-olive" : "text-muted"}`}>{isCurrent && !isSelected ? "You are here" : l.canDo}</span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
