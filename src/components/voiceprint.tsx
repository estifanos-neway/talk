"use client";

import { useState } from "react";
import type { SkillName } from "@/lib/types";

export interface VoiceprintSkill {
  key: SkillName;
  label: string;
  /** One-word label drawn next to the bar. */
  short: string;
  description: string;
  score: number | null;
  change: number | null;
  advice: string;
  /** Scores over time, oldest first, for the trend line. */
  history?: number[];
}

/** A small line of the skill's scores over time. */
function Trend({ points, color }: { points: number[]; color: string }) {
  const w = 220;
  const h = 44;
  const min = Math.max(0, Math.min(...points) - 8);
  const max = Math.min(100, Math.max(...points) + 8);
  const x = (i: number) => (points.length === 1 ? w / 2 : (i / (points.length - 1)) * (w - 8) + 4);
  const y = (v: number) => h - 4 - ((v - min) / (max - min || 1)) * (h - 8);
  const d = points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="mt-3 block max-w-full" role="img" aria-label={`Scores over your last ${points.length} recordings: ${points.join(", ")}`}>
      <path d={d} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(points.length - 1)} cy={y(points[points.length - 1])} r="4.5" fill={color} />
    </svg>
  );
}

export function band(score: number | null) {
  if (score === null) return { color: "var(--line)", soft: "var(--sky-deep)", label: "Not measured yet" };
  if (score >= 80) return { color: "var(--mint)", soft: "var(--mint-soft)", label: "Strong" };
  if (score >= 60) return { color: "var(--amber)", soft: "var(--amber-soft)", label: "Getting there" };
  return { color: "var(--rose)", soft: "var(--rose-soft)", label: "Needs work" };
}

/**
 * Radial burst of bars, one per skill, around the overall score. Hover, focus or tap a bar to see the skill.
 * `size` is the rendered width in px; `interactive` adds the detail panel.
 */
export function Voiceprint({
  skills,
  overall,
  size = 320,
  interactive = true,
  animate = true,
}: {
  skills: VoiceprintSkill[];
  overall: number | null;
  size?: number;
  interactive?: boolean;
  animate?: boolean;
}) {
  const weakest = skills.filter((s) => s.score !== null).sort((a, b) => a.score! - b.score!)[0] ?? skills[0];
  const [selected, setSelected] = useState<SkillName>(weakest.key);
  const current = skills.find((s) => s.key === selected) ?? weakest;

  const C = 160; // centre of the 320 viewBox
  const inner = 62;
  const maxLen = 92;
  const step = 360 / skills.length;

  const svg = (
    <svg viewBox="-78 -24 476 368" width={size} height={(size * 368) / 476} role={interactive ? "group" : "img"} className="h-auto max-w-full" aria-label="Your skills">
      <circle cx={C} cy={C} r={inner + maxLen} fill="none" stroke="var(--line)" strokeDasharray="2 7" strokeLinecap="round" />
      <circle cx={C} cy={C} r={inner + maxLen * 0.6} fill="none" stroke="var(--line)" strokeDasharray="2 7" strokeLinecap="round" opacity="0.6" />
      {skills.map((s, i) => {
        const angle = i * step;
        const len = s.score === null ? 6 : Math.max(8, (s.score / 100) * maxLen);
        const isSel = interactive && s.key === selected;
        const b = band(s.score);
        return (
          <g key={s.key} transform={`rotate(${angle} ${C} ${C})`}>
            {/* Wide invisible hit area for easier hovering. */}
            {interactive && (
              <rect
                x={C - 18}
                y={C - inner - maxLen - 6}
                width={36}
                height={maxLen + 12}
                fill="transparent"
                tabIndex={0}
                role="button"
                aria-label={`${s.label}: ${s.score ?? "not measured"}`}
                aria-pressed={isSel}
                className="cursor-pointer outline-none"
                onMouseEnter={() => setSelected(s.key)}
                onFocus={() => setSelected(s.key)}
                onClick={() => setSelected(s.key)}
              />
            )}
            <rect
              x={C - (isSel ? 13 : 11)}
              y={C - inner - len}
              width={isSel ? 26 : 22}
              height={len}
              rx={isSel ? 13 : 11}
              fill={b.color}
              opacity={interactive && !isSel ? 0.78 : 1}
              className={animate ? "voice-bar pointer-events-none" : "pointer-events-none"}
              style={animate ? { animationDelay: `${120 + i * 70}ms` } : undefined}
            />
          </g>
        );
      })}
      {skills.map((s, i) => {
        const rad = ((i * step - 90) * Math.PI) / 180;
        const r = inner + maxLen + 20;
        const x = C + r * Math.cos(rad);
        const y = C + r * Math.sin(rad) + 5;
        const anchor = Math.abs(Math.cos(rad)) < 0.2 ? "middle" : Math.cos(rad) > 0 ? "start" : "end";
        const isSel = interactive && s.key === selected;
        return (
          <text
            key={s.key}
            x={x}
            y={y}
            textAnchor={anchor}
            fontSize="14"
            fontWeight={isSel ? 700 : 500}
            fill={isSel ? "var(--ink)" : "var(--ink-soft)"}
            className="pointer-events-none"
          >
            {s.short}
          </text>
        );
      })}
      <circle cx={C} cy={C} r={inner - 8} fill="var(--ink)" />
      <text x={C} y={C + 4} textAnchor="middle" className="font-display" fontSize="44" fontWeight="800" fill="var(--paper)">
        {overall ?? "–"}
      </text>
      <text x={C} y={C + 26} textAnchor="middle" fontSize="12" fill="var(--sky-deep)">
        overall
      </text>
    </svg>
  );

  if (!interactive) return svg;

  const b = band(current.score);
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="shrink-0">{svg}</div>
      <div className="w-full max-w-xs" aria-live="polite">
        <div className="flex items-baseline gap-3">
          <span className="font-display text-5xl font-extrabold tabular-nums" style={{ color: b.color }}>
            {current.score ?? "–"}
          </span>
          {current.change !== null && current.change !== 0 && (
            <span className={`text-sm font-semibold ${current.change > 0 ? "text-mint" : "text-rose"}`}>
              {current.change > 0 ? `up ${current.change}` : `down ${-current.change}`}
            </span>
          )}
        </div>
        <p className="font-display text-xl font-bold">{current.label}</p>
        {current.history && current.history.length >= 2 && <Trend points={current.history.slice(-12)} color={b.color} />}
        <p className="mt-1 text-[15px] text-ink-soft">{current.description}</p>
        <p className="mt-3 rounded-2xl px-3 py-2 text-[15px]" style={{ background: b.soft }}>
          {current.advice}
        </p>
        <p className="mt-3 text-sm text-ink-soft">Select a bar to see another skill.</p>
      </div>
    </div>
  );
}
