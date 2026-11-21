"use client";

import { useState } from "react";
import { LEVELS, type LevelCode } from "@/lib/levels";

/**
 * The whole six-level speaking range, with the user's level marked. Tap any level to hear what it means at work.
 * Band names (Starting, Independent, Advanced) are shown beside their first level.
 */
/** Where each band's name sits on the scale, as in the approved design. */
const BAND_LABEL_AT: Partial<Record<LevelCode, string>> = { C2: "Advanced", B2: "Independent", A1: "Starting" };

export function LevelScale({ current }: { current: LevelCode | null }) {
  const [selected, setSelected] = useState<LevelCode | null>(current);
  const shown = LEVELS.find((l) => l.code === selected);

  return (
    <div>
      <ol className="relative grid max-w-[420px] grid-rows-6" aria-label="Speaking levels">
        <span className="absolute top-6 bottom-6 left-[118px] w-px bg-rule sm:left-[155px]" aria-hidden />
        {LEVELS.map((l) => {
          const isCurrent = l.code === current;
          const isSelected = l.code === selected;
          return (
            <li key={l.code} className="h-12">
              <button
                onClick={() => setSelected(l.code)}
                aria-pressed={isSelected}
                aria-label={`${l.code}, ${l.band}${isCurrent ? ", your level" : ""}: ${l.canDo}`}
                className="relative grid h-12 w-full grid-cols-[118px_1fr] items-center text-left sm:grid-cols-[155px_1fr]"
              >
                <span className="serif text-[20px] italic sm:text-[23px]" aria-hidden>
                  {BAND_LABEL_AT[l.code] ?? ""}
                </span>
                {isCurrent ? (
                  <span className="absolute top-[18px] left-[112px] h-[13px] w-[13px] rounded-full bg-olive shadow-[0_0_0_4px_var(--paper)] sm:left-[149px]" aria-hidden />
                ) : (
                  <span className="absolute top-6 left-[111px] h-px w-[15px] bg-rule sm:left-[148px]" aria-hidden />
                )}
                <span className="pl-[29px] leading-tight">
                  <span className={`${isCurrent ? "text-[29px] font-[650] text-olive" : "text-[20px]"} ${isSelected && !isCurrent ? "underline underline-offset-4" : ""}`}>{l.code}</span>
                  {isCurrent && <span className="block text-[12px] text-muted">Your level</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {shown && selected !== current && (
        <p className="mt-5 max-w-[420px] text-[15px] text-muted" aria-live="polite">
          <span className="text-ink">{shown.code}:</span> {shown.canDo} {shown.stretch}
        </p>
      )}
    </div>
  );
}
