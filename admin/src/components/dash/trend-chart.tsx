"use client";

import { useEffect, useRef, useState } from "react";

export type Unit = "count" | "people" | "usd" | "minutes" | "percent";

export interface TrendSeries {
  key: string;
  label: string;
  color: string;
  values: number[];
  /** The period's total shown in the legend; null hides it (e.g. people, who can't be added up across days). */
  total?: number | null;
}

/** Formats a value for the chart. Units are names, not functions, because this is a client component. */
export function formatValue(v: number, unit: Unit, short = false): string {
  switch (unit) {
    case "usd":
      if (v === 0) return "$0";
      return v < 1 ? `$${v.toFixed(short ? 2 : 3)}` : `$${v.toFixed(v < 100 ? 2 : 0)}`;
    case "minutes":
      return `${Math.round(v).toLocaleString("en")}${short ? "" : " min"}`;
    case "percent":
      return `${Math.round(v)}%`;
    case "people":
      return short ? Math.round(v).toLocaleString("en") : `${Math.round(v).toLocaleString("en")} ${Math.round(v) === 1 ? "person" : "people"}`;
    default:
      return (Math.round(v * 10) / 10).toLocaleString("en");
  }
}

/**
 * One chart for several things over the date filter's steps. Lines by default, or stacked bars (`stacked`) when the
 * parts add up to a whole (cost by service). Values are written on the chart; click a name in the legend to show
 * only that one, click again to add others back. Hover (or tap) a step to see all its values.
 */
export function TrendChart({
  labels,
  series,
  unit = "count",
  stacked = false,
  height = 240,
  empty = "Nothing in this period",
  totals = true,
}: {
  labels: string[];
  series: TrendSeries[];
  unit?: Unit;
  stacked?: boolean;
  height?: number;
  empty?: string;
  /** Show each series' total for the period in the legend. */
  totals?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const withData = series.filter((s) => s.values.some((v) => v));
  const visible = withData.filter((s) => !hidden.has(s.key));
  const n = labels.length;

  const toggle = (key: string) => {
    setHidden((h) => {
      const shown = withData.filter((s) => !h.has(s.key)).map((s) => s.key);
      // All showing: isolate the clicked one. Otherwise flip it, never hiding the last one.
      if (shown.length === withData.length && withData.length > 1) return new Set(withData.filter((s) => s.key !== key).map((s) => s.key));
      const next = new Set(h);
      if (next.has(key)) next.delete(key);
      else if (shown.length > 1) next.add(key);
      return next;
    });
  };

  const geo = (() => {
    const padL = 8;
    const padR = 8;
    const padT = 22;
    const padB = 26;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const stackTotals = labels.map((_, i) => visible.reduce((t, s) => t + (s.values[i] ?? 0), 0));
    const max = Math.max(0, ...(stacked ? stackTotals : visible.flatMap((s) => s.values)));
    const step = n ? plotW / n : plotW;
    const x = (i: number) => padL + step * i + step / 2;
    const y = (v: number) => padT + plotH - (max ? (v / max) * plotH : 0);
    return { padL, padT, padB, plotW, plotH, max, step, x, y, stackTotals };
  })();

  const { padT, plotH, max, step, x, y, stackTotals } = geo;
  // Write every value when there's room; otherwise the highest and the latest of each series.
  const labelAll = visible.length * n <= Math.max(12, Math.floor(width / 26)) && step >= 22;
  const tickEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(width / 90))));

  return (
    <figure className="flex flex-col gap-2">
      {withData.length > 1 && (
        <figcaption className="flex flex-wrap items-center gap-x-1 gap-y-1 text-[13px]">
          {withData.map((s) => {
            const on = !hidden.has(s.key);
            const total = s.total === undefined ? s.values.reduce((a, b) => a + b, 0) : s.total;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => toggle(s.key)}
                aria-pressed={on}
                className={`flex items-center gap-1.5 border px-2 py-1 ${on ? "border-line bg-paper" : "border-transparent text-muted line-through decoration-1"}`}
              >
                <span className="inline-block size-2.5" style={{ background: on ? s.color : "var(--line)" }} />
                {s.label}
                {totals && total !== null && <span className="text-muted tabular-nums">{formatValue(total, unit, true)}</span>}
              </button>
            );
          })}
          {hidden.size > 0 && (
            <button type="button" onClick={() => setHidden(new Set())} className="px-2 py-1 text-muted underline underline-offset-2">
              Show all
            </button>
          )}
          <span className="px-1 text-[12px] text-muted">Click a name to show only it.</span>
        </figcaption>
      )}
      <div ref={box} className="relative w-full" style={{ height }} onMouseLeave={() => setHover(null)}>
        {max === 0 ? (
          <div className="flex h-full items-center justify-center border-b border-line text-[14px] text-muted">{empty}</div>
        ) : (
          <svg width={width} height={height} className="block overflow-visible" role="img" aria-label={`${visible.map((s) => s.label).join(", ")} over time`}>
            {/* Two quiet guide lines: half and full height. */}
            {[0.5, 1].map((f) => (
              <g key={f}>
                <line x1={0} x2={width} y1={y(max * f)} y2={y(max * f)} stroke="var(--line)" strokeDasharray="2 4" />
                <text x={0} y={y(max * f) - 4} fontSize="11" fill="var(--muted)">
                  {formatValue(max * f, unit, true)}
                </text>
              </g>
            ))}
            <line x1={0} x2={width} y1={padT + plotH} y2={padT + plotH} stroke="var(--rule)" />

            {stacked
              ? labels.map((_, i) => {
                  let top = padT + plotH;
                  const bw = Math.max(1, step * (n > 40 ? 0.9 : 0.72));
                  return (
                    <g key={i}>
                      {visible.map((s) => {
                        const v = s.values[i] ?? 0;
                        if (!v) return null;
                        const h = (v / max) * plotH;
                        top -= h;
                        return <rect key={s.key} x={x(i) - bw / 2} y={top} width={bw} height={Math.max(h, 1)} fill={s.color} />;
                      })}
                      {stackTotals[i] > 0 && (labelAll || stackTotals[i] === max || i === n - 1) && (
                        <text x={x(i)} y={top - 5} textAnchor="middle" fontSize="11" fill="var(--ink)" className="tabular-nums">
                          {formatValue(stackTotals[i], unit, true)}
                        </text>
                      )}
                    </g>
                  );
                })
              : visible.map((s) => {
                  const pts = s.values.map((v, i) => [x(i), y(v)] as const);
                  const peak = s.values.indexOf(Math.max(...s.values));
                  return (
                    <g key={s.key}>
                      {n > 1 ? (
                        <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />
                      ) : null}
                      {pts.map(([px, py], i) =>
                        n <= 62 || i === peak || i === n - 1 ? <rect key={i} x={px - 2.5} y={py - 2.5} width={5} height={5} fill={s.color} /> : null,
                      )}
                      {pts.map(([px, py], i) =>
                        (labelAll && s.values[i] > 0) || (!labelAll && (i === peak || i === n - 1) && s.values[i] > 0) ? (
                          <text key={`t${i}`} x={px} y={py - 8} textAnchor="middle" fontSize="11" fill={s.color} stroke="var(--paper)" strokeWidth="3" paintOrder="stroke" className="tabular-nums">
                            {formatValue(s.values[i], unit, true)}
                          </text>
                        ) : null,
                      )}
                    </g>
                  );
                })}

            {labels.map((l, i) =>
              i % tickEvery === 0 || i === n - 1 ? (
                <text key={i} x={x(i)} y={height - 8} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="11" fill="var(--muted)">
                  {l}
                </text>
              ) : null,
            )}

            {/* Hover targets, one per step. */}
            {labels.map((_, i) => (
              <rect key={`h${i}`} x={x(i) - step / 2} y={0} width={step} height={padT + plotH} fill={hover === i ? "var(--ink)" : "transparent"} opacity={hover === i ? 0.05 : 1} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
            ))}
          </svg>
        )}
        {hover !== null && max > 0 && (
          <div
            className="pointer-events-none absolute top-0 z-10 min-w-[150px] border border-line bg-paper px-3 py-2 text-[13px] shadow-[0_1px_0_var(--line)]"
            style={{ left: Math.min(Math.max(0, x(hover) + 10), width - 170) }}
          >
            <p className="mb-1 font-medium">{labels[hover]}</p>
            {visible.map((s) => (
              <p key={s.key} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block size-2" style={{ background: s.color }} />
                  {s.label}
                </span>
                <span className="tabular-nums">{formatValue(s.values[hover] ?? 0, unit)}</span>
              </p>
            ))}
            {stacked && visible.length > 1 && (
              <p className="mt-1 flex justify-between border-t border-line pt-1">
                <span>Total</span>
                <span className="tabular-nums">{formatValue(stackTotals[hover], unit)}</span>
              </p>
            )}
          </div>
        )}
      </div>
    </figure>
  );
}
