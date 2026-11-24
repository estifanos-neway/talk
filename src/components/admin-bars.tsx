import type { DayBar } from "@/lib/admin/queries";

/**
 * A 30-day stacked bar chart, drawn on the server as plain SVG (no chart library). Each bar has a native tooltip with
 * the day and its parts; the legend below names the colours.
 */
export function AdminBars({
  days,
  series,
  format,
  empty,
}: {
  days: DayBar[];
  series: { key: string; label: string; color: string }[];
  format: (v: number) => string;
  empty: string;
}) {
  const max = Math.max(0, ...days.map((d) => d.total));
  const W = 300;
  const H = 84;
  const gap = 2;
  const bw = (W - gap * (days.length - 1)) / days.length;
  const shown = series.filter((s) => days.some((d) => d.parts[s.key]));
  // Anything not in the series list still counts, in a neutral colour.
  const known = new Set(series.map((s) => s.key));
  const other = { key: "__other", label: "Other", color: "var(--line)" };
  const hasOther = days.some((d) => Object.keys(d.parts).some((k) => !known.has(k)));

  return (
    <figure className="flex flex-col gap-2">
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[84px] w-full" role="img" aria-label={max ? `Daily values, highest ${format(max)}` : empty}>
          <line x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {days.map((d, i) => {
            let y = H;
            const parts = [...shown, ...(hasOther ? [other] : [])].map((s) => {
              const v = s.key === "__other" ? Object.entries(d.parts).filter(([k]) => !known.has(k)).reduce((n, [, x]) => n + x, 0) : (d.parts[s.key] ?? 0);
              const h = max ? (v / max) * (H - 4) : 0;
              y -= h;
              return { s, v, h, y };
            });
            const label = `${d.day}: ${format(d.total)}${parts
              .filter((p) => p.v)
              .map((p) => `\n${p.s.label} ${format(p.v)}`)
              .join("")}`;
            return (
              <g key={d.day}>
                <title>{label}</title>
                {/* An invisible full-height target so tiny bars still show their tooltip. */}
                <rect x={i * (bw + gap)} y={0} width={bw} height={H} fill="transparent" />
                {parts.map((p) => (p.h ? <rect key={p.s.key} x={i * (bw + gap)} y={p.y} width={bw} height={p.h} fill={p.s.color} /> : null))}
              </g>
            );
          })}
        </svg>
        {max === 0 && <p className="absolute inset-0 flex items-center justify-center text-[14px] text-muted">{empty}</p>}
        {max > 0 && <p className="pointer-events-none absolute top-0 left-0 rounded bg-paper/80 px-1 text-[12px] text-muted">{format(max)}</p>}
      </div>
      <div className="flex justify-between text-[12px] text-muted">
        <span>{short(days[0]?.day)}</span>
        <span>Today</span>
      </div>
      {(shown.length > 0 || hasOther) && (
        <figcaption className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted">
          {[...shown, ...(hasOther ? [other] : [])].map((s) => (
            <span key={s.key} className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-[2px]" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}

function short(day?: string) {
  if (!day) return "";
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
}
