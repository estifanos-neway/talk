import Link from "next/link";

/** The one big thing to do next: a dark tile with a play mark, the action and what it's about. */
export function NextStep({ href, action, detail }: { href: string; action: string; detail?: string }) {
  return (
    <Link href={href} className="group flex items-center gap-4 rounded-[12px] bg-ink px-4 py-3.5 text-white hover:bg-[#41413e] lg:px-5 lg:py-4">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-paper text-ink transition-transform group-hover:scale-105" aria-hidden>
        <svg width="14" height="14" viewBox="0 0 16 16" className="translate-x-px fill-current">
          <path d="M3 1.5v13l11-6.5z" />
        </svg>
      </span>
      <span className="min-w-0">
        <span className="block text-[17px] font-medium">{action}</span>
        {detail && <span className="block truncate text-[14px] text-[#cfccc4]">{detail}</span>}
      </span>
    </Link>
  );
}

/**
 * The first of Today's rows: Continue, straight into the next stop. Same shape as the rows under it, led by a black play
 * circle, with a thin bar under the text for how far into the stop you are.
 */
export function FirstStep({ href, action, detail, progress }: { href: string; action: string; detail?: string; progress?: number | null }) {
  return (
    <Link href={href} className="group flex items-center gap-3.5 border-y border-line py-3.5">
      <span
        className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-ink text-white shadow-[0_0_0_5px_var(--tint)] transition-transform group-hover:scale-105"
        aria-hidden
      >
        <svg width="15" height="15" viewBox="0 0 16 16" className="translate-x-px fill-current">
          <path d="M3 1.5v13l11-6.5z" />
        </svg>
      </span>
      <span className="min-w-0 flex-1 pl-1">
        <span className="block text-[19px] font-medium leading-tight group-hover:underline group-hover:underline-offset-4">{action}</span>
        {detail && <span className="block truncate text-[13px] text-muted">{detail}</span>}
        {progress != null && (
          <span className="mt-1.5 block h-[3px] rounded-full bg-tint-strong" aria-label={`${Math.round(progress * 100)}% done`}>
            <span className="block h-[3px] rounded-full bg-ink" style={{ width: `${Math.max(4, Math.round(progress * 100))}%` }} />
          </span>
        )}
      </span>
      <svg width="8" height="13" viewBox="0 0 8 13" className="shrink-0 fill-none stroke-muted stroke-[1.5]" aria-hidden>
        <path d="m1.5 1.5 5 5-5 5" />
      </svg>
    </Link>
  );
}

/** A compact, tappable row: an icon, a title, a quiet detail and a chevron. */
export function RowLink({ href, icon, title, detail, badge }: { href: string; icon: React.ReactNode; title: string; detail: string; /** A small label before the chevron, e.g. "Account". */ badge?: React.ReactNode }) {
  return (
    <Link href={href} className="group flex items-center gap-3.5 border-b border-line py-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tint text-ink" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-medium group-hover:underline group-hover:underline-offset-4">{title}</span>
        <span className="block truncate text-[13px] text-muted">{detail}</span>
      </span>
      {badge}
      <svg width="8" height="13" viewBox="0 0 8 13" className="shrink-0 fill-none stroke-muted stroke-[1.5]" aria-hidden>
        <path d="m1.5 1.5 5 5-5 5" />
      </svg>
    </Link>
  );
}

export const Icons = {
  knot: (
    <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]">
      <path d="M3 12h4.5c2 0 2.5-5 4.5-5s2.5 10 4.5 10S19 12 21 12" />
    </svg>
  ),
  library: (
    <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]">
      <path d="M5 4v16M10 4v16M15 5l4 15" />
    </svg>
  ),
  meeting: (
    <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]">
      <circle cx="9" cy="8" r="3" />
      <circle cx="17" cy="9" r="2.4" />
      <path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6M15 14.6c2.6-.3 4.8 1 5.5 4.4" />
    </svg>
  ),
  mic: (
    <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  ),
  pen: (
    <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]">
      <path d="M4 20h4L19 9l-4-4L4 16v4Z" />
    </svg>
  ),
  sound: (
    <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]">
      <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" />
    </svg>
  ),
  book: (
    <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]">
      <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5ZM8 3v16" />
    </svg>
  ),
  upload: (
    <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]">
      <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
    </svg>
  ),
  computer: (
    <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]">
      <path d="M5 5h14v10H5zM3 19h18" />
    </svg>
  ),
  check: (
    <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-2">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  ),
};
