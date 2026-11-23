/**
 * How far along the path is, at a glance: a small ring (moments from recent recordings practised) and how many are
 * done and still to go. Sits beside the page title.
 */
export function ProgressRing({ done, toGo }: { done: number; toGo: number }) {
  const total = done + toGo;
  const share = total ? done / total : 0;
  const r = 13;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex shrink-0 items-center gap-2.5" aria-label={`${Math.round(share * 100)}% done: ${done} practised, ${toGo} to go`}>
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden>
        <circle cx="17" cy="17" r={r} fill="none" stroke="var(--line)" strokeWidth="4" />
        <circle cx="17" cy="17" r={r} fill="none" stroke="var(--olive)" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${c * share} ${c}`} transform="rotate(-90 17 17)" />
      </svg>
      <span className="text-[13px] leading-tight text-muted">
        <b className="block text-[15px] font-semibold text-ink">{Math.round(share * 100)}%</b>
        {done} done · {toGo} to go
      </span>
    </div>
  );
}
