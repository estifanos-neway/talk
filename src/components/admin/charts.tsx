import type { Bucket } from "@/lib/admin/range";

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
  values: number[];
}

/**
 * Stacked bars over the date filter's steps, drawn on the server as plain SVG. Every bar has a native tooltip with
 * its step and parts. `small` draws a bare sparkline-sized version for tiles.
 */
export function Bars({
  buckets,
  series,
  format = (v) => String(Math.round(v * 100) / 100),
  empty = "Nothing in this period",
  small = false,
  height,
}: {
  buckets: Bucket[];
  series: ChartSeries[];
  format?: (v: number) => string;
  empty?: string;
  small?: boolean;
  height?: number;
}) {
  const shown = series.filter((s) => s.values.some((v) => v));
  const totals = buckets.map((_, i) => shown.reduce((n, s) => n + (s.values[i] ?? 0), 0));
  const max = Math.max(0, ...totals);
  const W = 300;
  const H = height ?? (small ? 28 : 96);
  const n = Math.max(1, buckets.length);
  const gap = n > 60 ? 0.5 : n > 30 ? 1 : 2;
  const bw = Math.max(0.5, (W - gap * (n - 1)) / n);

  return (
    <figure className="flex flex-col gap-1.5">
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="block w-full"
          style={{ height: H }}
          role="img"
          aria-label={max ? `Highest step ${format(max)}` : empty}
        >
          <line x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {buckets.map((b, i) => {
            let y = H;
            const parts = shown.map((s) => {
              const v = s.values[i] ?? 0;
              const h = max ? (v / max) * (H - (small ? 1 : 4)) : 0;
              y -= h;
              return { s, v, h, y };
            });
            const tip = `${b.label}: ${format(totals[i])}${shown.length > 1 ? parts.filter((p) => p.v).map((p) => `\n${p.s.label} ${format(p.v)}`).join("") : ""}`;
            return (
              <g key={b.start}>
                <title>{tip}</title>
                <rect x={i * (bw + gap)} y={0} width={bw} height={H} fill="transparent" />
                {parts.map((p) => (p.h > 0 ? <rect key={p.s.key} x={i * (bw + gap)} y={p.y} width={bw} height={Math.max(p.h, 0.8)} fill={p.s.color} /> : null))}
              </g>
            );
          })}
        </svg>
        {!small && max === 0 && <p className="absolute inset-0 flex items-center justify-center text-[14px] text-muted">{empty}</p>}
        {!small && max > 0 && <p className="pointer-events-none absolute top-0 left-0 rounded bg-paper/85 px-1 text-[12px] text-muted">{format(max)}</p>}
      </div>
      {!small && buckets.length > 0 && (
        <div className="flex justify-between gap-2 text-[12px] text-muted">
          <span>{buckets[0].label}</span>
          {buckets.length > 1 && <span>{buckets[buckets.length - 1].label}</span>}
        </div>
      )}
      {!small && shown.length > 1 && <Legend items={shown} />}
    </figure>
  );
}

export function Legend({ items }: { items: { key: string; label: string; color: string }[] }) {
  return (
    <figcaption className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted">
      {items.map((s) => (
        <span key={s.key} className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-[2px]" style={{ background: s.color }} />
          {s.label}
        </span>
      ))}
    </figcaption>
  );
}

/** Horizontal bars for a breakdown (cost by service, by person...). */
export function Breakdown({ rows, format, color = "var(--olive)" }: { rows: { key: string; label: string; value: number; note?: string; color?: string }[]; format: (v: number) => string; color?: string }) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-[14px] text-muted">Nothing in this period.</p>;
  return (
    <ul className="flex flex-col gap-2 text-[14px]">
      {rows.map((r) => (
        <li key={r.key} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="shrink-0 tabular-nums">
              {format(r.value)}
              {r.note && <span className="text-muted"> · {r.note}</span>}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-tint">
            <div className="h-full rounded-full" style={{ width: `${max ? Math.max(1, (r.value / max) * 100) : 0}%`, background: r.color ?? color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** When people use Talk: weekday × hour, darker = more. */
export function Heatmap({ grid }: { grid: number[][] }) {
  const max = Math.max(0, ...grid.flat());
  return (
    <div className="flex flex-col gap-1">
      <div className="grid grid-cols-[32px_repeat(24,minmax(0,1fr))] gap-[2px] text-[11px] text-muted">
        {grid.map((row, d) => (
          <div key={d} className="contents">
            <span className="self-center">{DAYS[d]}</span>
            {row.map((v, h) => (
              <span
                key={h}
                title={`${DAYS[d]} ${String(h).padStart(2, "0")}:00, ${v} thing${v === 1 ? "" : "s"} done`}
                className="aspect-square rounded-[2px]"
                style={{ background: v ? `color-mix(in srgb, var(--olive) ${Math.round(20 + (v / max) * 80)}%, var(--tint))` : "var(--tint)" }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-[32px_repeat(24,minmax(0,1fr))] text-[11px] text-muted">
        <span />
        {Array.from({ length: 24 }, (_, h) => (
          <span key={h} className="text-center">
            {h % 6 === 0 ? String(h).padStart(2, "0") : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
