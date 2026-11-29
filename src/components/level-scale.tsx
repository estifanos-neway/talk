"use client";

import { useState } from "react";
import { LEVELS, type LevelCode } from "@/lib/levels";

/** Where each band's name sits on the scale, as in the approved design. */
const BAND_LABEL_AT: Partial<Record<LevelCode, string>> = { C2: "Advanced", B2: "Independent", A1: "Starting" };

/**
 * The whole six-level speaking range with the user's level marked. Tap a level to see what it means at work,
 * shown right beside it so the scale never grows.
 */
export function LevelScale({ current, note = "You are here" }: { current: LevelCode | null; /** Beside your level, e.g. "First estimate" while Talk has heard little. */ note?: string }) {
  const [selected, setSelected] = useState<LevelCode | null>(null);

  return (
    // Six equal rows that grow with the space they're given (taller phones get a taller ladder), capped so they never sprawl.
    <ol className="relative flex h-full max-h-[420px] min-h-[216px] flex-col lg:max-h-[560px] lg:min-h-[320px]" aria-label="Speaking levels">
      {/* The vertical rule, from the middle of the first row to the middle of the last (half a row = 1/12). */}
      <span className="absolute top-[8.333%] bottom-[8.333%] left-[104px] w-px bg-rule lg:left-[150px]" aria-hidden />
      {LEVELS.map((l) => {
        const isCurrent = l.code === current;
        const isSelected = l.code === selected;
        return (
          <li key={l.code} className="flex-1">
            <button
              onClick={() => setSelected(isSelected ? null : l.code)}
              aria-expanded={isSelected}
              aria-label={`${l.code}, ${l.band}${isCurrent ? ", your level" : ""}. ${l.canDo}`}
              className="group relative grid h-full w-full grid-cols-[104px_1fr] items-center text-left lg:grid-cols-[150px_1fr]"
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
                  <span className={`text-[12px] leading-tight lg:text-[13px] ${isCurrent ? "text-olive" : "text-muted"}`}>{isCurrent && !isSelected ? note : l.canDo}</span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
