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
          <div className="h-2 bg-tint">
            <div className="h-full" style={{ width: `${max ? Math.max(1, (r.value / max) * 100) : 0}%`, background: r.color ?? color }} />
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
                className="flex aspect-square items-center justify-center text-[10px] tabular-nums"
                style={{
                  background: v ? `color-mix(in srgb, var(--olive) ${Math.round(20 + (v / max) * 80)}%, var(--tint))` : "var(--tint)",
                  color: v / max > 0.5 ? "white" : "var(--ink)",
                }}
              >
                <span className="hidden md:inline">{v || ""}</span>
              </span>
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
