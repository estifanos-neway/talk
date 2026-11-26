import Link from "next/link";
import { cookies } from "next/headers";
import { FilterBox } from "./filter-box";
import type { ReactNode } from "react";
import { PRESETS, rangeQuery, type DateRange } from "@/lib/dash/range";

// --- Words and numbers --------------------------------------------------------------------------------

export const SERVICE: Record<string, { label: string; color: string }> = {
  llm: { label: "AI model", color: "var(--ink)" },
  "azure-pronunciation": { label: "Azure pronunciation", color: "var(--olive)" },
  "azure-transcribe": { label: "Azure transcription", color: "#a5a98a" },
  "openai-transcribe": { label: "OpenAI transcription", color: "var(--warn)" },
  "openai-tts": { label: "Example voices", color: "#c9a56a" },
};

export const ACTIVITY: Record<string, string> = {
  analysis: "Analysing recordings",
  upload: "Finding voices in uploads",
  practice: "Scoring practice",
  exercises: "Making exercises",
  goals: "Understanding goals",
  voice: "Example voices",
  other: "Other",
};

export const SOURCE: Record<string, { label: string; color: string }> = {
  meeting: { label: "Meetings", color: "var(--ink)" },
  dictation: { label: "Dictation", color: "var(--olive)" },
  practice: { label: "Practice recordings", color: "#a5a98a" },
};

export const usd = (v: number) => (v === 0 ? "$0" : v < 0.01 ? "<$0.01" : `$${v.toFixed(v < 100 ? 2 : 0)}`);
export const usdFine = (v: number) => (v === 0 ? "$0" : `$${v.toFixed(v < 1 ? 3 : 2)}`);
export const int = (v: number) => Math.round(v).toLocaleString("en");
export const plural = (n: number, one: string, many = `${one}s`) => `${int(n)} ${n === 1 ? one : many}`;

export function ago(at: string | null, now: Date): string {
  if (!at) return "never";
  const min = Math.round((now.getTime() - new Date(at).getTime()) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

export function when(at: string | null, timeZone: string): string {
  if (!at) return "–";
  return new Date(at).toLocaleString("en-GB", { timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function bytes(n: number) {
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}

// --- Page frame -----------------------------------------------------------------------------------

const TABS = [
  { href: "/", label: "Home" },
  { href: "/stats", label: "People" },
  { href: "/usage", label: "Usage" },
  { href: "/cost", label: "Cost" },
  { href: "/health", label: "Health" },
  { href: "/people", label: "Everyone" },
];

/**
 * Every dashboard page: title, the date filter (first, because it applies to every tab) and the section tabs.
 * `sub` adds a second row of tabs (Health's sections).
 */
/** Which look to draw (a cookie while the owner chooses between options; see the mockups). */
export type Look = "flat" | "talk" | "gallery" | "warm";
const LOOKS: Look[] = ["flat", "talk", "gallery", "warm"];

export async function Shell({
  range,
  active,
  path,
  children,
  sub,
}: {
  range: DateRange;
  active: string;
  path: string;
  children: ReactNode;
  sub?: { href: string; label: string; active: boolean }[];
}) {
  const q = rangeQuery(range);
  const site = (process.env.TALK_SITE_URL || "").replace(/\/+$/, "") || null;
  const jar = await cookies();
  const lookCookie = jar.get("admin_look")?.value as Look | undefined;
  const look: Look = lookCookie && LOOKS.includes(lookCookie) ? lookCookie : "talk";
  const filterOpen = jar.get("admin_filter")?.value !== "closed";
  const title = TABS.find((t) => t.href === active)?.label ?? "Admin";
  return (
    <div data-look={look} className="shell flex flex-col gap-6 pt-3 pb-16 lg:pt-5">
      {look === "gallery" && <div className="gallery-art" aria-hidden="true" />}
      <header className="relative flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          {look === "flat" ? (
            <h1 className="serif text-[clamp(34px,9vw,44px)] leading-none">Admin</h1>
          ) : (
            <p className="flex items-center gap-3">
              <span className="text-[31px] leading-none font-bold tracking-[-0.065em]">talk</span>
              <span className="h-6 w-px bg-rule" aria-hidden="true" />
              <span className="text-[17px] text-muted">Admin</span>
            </p>
          )}
          <div className="flex items-baseline gap-4 text-[14px] text-muted">
            {site && (
              <a href={`${site}/lab`} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-ink">
                Open Talk
              </a>
            )}
            <form method="post" action="/api/logout">
              <button className="underline underline-offset-4 hover:text-ink">Sign out</button>
            </form>
          </div>
        </div>
        {look !== "flat" && <h1 className="serif page-title text-[clamp(40px,10vw,64px)] leading-none italic">{title}</h1>}
        <DateFilter range={range} path={path} open={filterOpen} />
        <nav aria-label="Dashboard sections" className="flex gap-6 overflow-x-auto border-b border-line">
          {TABS.map((t) => (
            <Link
              key={t.href}
              href={`${t.href}?${q}`}
              aria-current={active === t.href ? "page" : undefined}
              className={`-mb-px shrink-0 border-b-2 pt-1 pb-2 text-[15px] ${active === t.href ? "border-ink font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        {sub && (
          <nav aria-label="Health sections" className="-mt-2 flex gap-1 overflow-x-auto">
            {sub.map((t) => (
              <Link
                key={t.href}
                href={`${t.href}?${q}`}
                aria-current={t.active ? "page" : undefined}
                className={`shrink-0 border px-3 py-1.5 text-[14px] ${t.active ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}
              >
                {t.label}
              </Link>
            ))}
          </nav>
        )}
      </header>
      {children}
    </div>
  );
}

/** Presets as links, plus a custom range and a single day; works without JavaScript (plain GET forms). */
function DateFilter({ range, path, open }: { range: DateRange; path: string; open: boolean }) {
  const chip = (on: boolean) => `chip shrink-0 border px-3 py-1.5 text-[14px] ${on ? "is-on border-ink bg-ink text-white" : "border-line bg-paper hover:border-ink"}`;
  return (
    <FilterBox
      initialOpen={open}
      summary={
        <p>
          Showing <b className="font-medium">{range.label}</b>
          <span className="ml-2 hidden text-[13px] text-muted sm:inline">Times in {range.timeZone.replace("_", " ")}</span>
        </p>
      }
    >
      <div className="flex flex-wrap items-center gap-1">
        {PRESETS.map((p) => (
          <Link key={p.key} href={`${path}?range=${p.key}`} className={chip(range.key === p.key)} aria-current={range.key === p.key ? "true" : undefined}>
            {p.label}
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-[14px]">
        <form action={path} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="range" value="custom" />
          <label className="flex items-center gap-1.5">
            <span className="text-muted">From</span>
            <input type="date" name="from" defaultValue={range.fromDay} required className="border border-line bg-paper px-2 py-1" />
          </label>
          <label className="flex items-center gap-1.5">
            <span className="text-muted">to</span>
            <input type="date" name="to" defaultValue={range.toDay} required className="border border-line bg-paper px-2 py-1" />
          </label>
          <button className={chip(range.key === "custom")}>Show range</button>
        </form>
        <form action={path} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="range" value="day" />
          <label className="flex items-center gap-1.5">
            <span className="text-muted">One day</span>
            <input type="date" name="day" defaultValue={range.toDay} required className="border border-line bg-paper px-2 py-1" />
          </label>
          <button className={chip(range.key === "day")}>Show day</button>
        </form>
      </div>
      <p className="text-[13px] text-muted">Everything below counts this period only.</p>
    </FilterBox>
  );
}

// --- Building blocks ------------------------------------------------------------------------------

/** Marks something the dashboard will show once the app records it. `needs` says what has to be built. */
export function NotConnected({ needs }: { needs: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 border border-dashed border-rule px-2 py-0.5 text-[12px] whitespace-nowrap text-muted" title={needs}>
      <svg viewBox="0 0 16 16" className="size-3" aria-hidden="true">
        <path d="M6 10 10 6M4.5 8.5l-1 1a2.1 2.1 0 0 0 3 3l1-1M11.5 7.5l1-1a2.1 2.1 0 0 0-3-3l-1 1" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      Not connected yet
    </span>
  );
}

export function Tile({
  label,
  value,
  note,
  tone,
  needs,
  href,
}: {
  label: string;
  value?: string;
  note?: string;
  tone?: "bad" | "good";
  needs?: string;
  href?: string;
}) {
  const off = !!needs;
  const body = (
    <>
      <p className="text-[13px] leading-snug text-muted">{label}</p>
      {off ? (
        <div className="flex flex-col items-start gap-1.5">
          <span className="serif text-[30px] leading-none text-muted">–</span>
          <NotConnected needs={needs!} />
        </div>
      ) : (
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className={`serif text-[34px] leading-none tabular-nums ${tone === "bad" ? "text-bad" : ""}`}>{value}</span>
          {note && <span className={`text-[13px] ${tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : "text-muted"}`}>{note}</span>}
        </p>
      )}
    </>
  );
  const cls = `tile flex min-w-0 flex-col gap-2 border-t-2 px-1 pt-3 pb-1 ${off ? "border-line" : tone === "bad" ? "border-bad" : "border-ink"}`;
  return href ? (
    <Link href={href} className={`${cls} hover:bg-tint`}>
      {body}
    </Link>
  ) : (
    <div className={cls} title={needs}>
      {body}
    </div>
  );
}

export function Panel({
  title,
  aside,
  hint,
  needs,
  children,
  className = "",
}: {
  title: string;
  aside?: ReactNode;
  hint?: string;
  needs?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel flex min-w-0 flex-col gap-4 ${className}`}>
      <div className="panel-head flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-ink pb-2">
        <h2 className="text-[17px] font-medium">{title}</h2>
        {needs ? <NotConnected needs={needs} /> : aside ? <span className="text-[13px] text-muted">{aside}</span> : null}
      </div>
      {needs && <p className="text-[14px] text-muted">{needs}</p>}
      {children}
      {hint && (
        <details className="text-[13px] text-muted">
          <summary className="cursor-pointer">What this means</summary>
          <p className="mt-1.5 max-w-[65ch]">{hint}</p>
        </details>
      )}
    </section>
  );
}

export function Rows({ rows }: { rows: { k: string; v: ReactNode; needs?: string }[] }) {
  return (
    <dl className="flex flex-col text-[14px]">
      {rows.map((r) => (
        <div key={r.k} className="flex items-baseline justify-between gap-3 border-t border-line py-1.5 first:border-t-0">
          <dt>{r.k}</dt>
          <dd className="text-right tabular-nums">{r.needs ? <NotConnected needs={r.needs} /> : r.v}</dd>
        </div>
      ))}
    </dl>
  );
}

export const STATUS: Record<string, { label: string; className: string }> = {
  active: { label: "Active", className: "bg-good-soft text-good" },
  quiet7: { label: "Quiet 7 to 14 days", className: "bg-warn-soft text-warn" },
  quiet14: { label: "Quiet 14 to 30 days", className: "bg-warn-soft text-warn" },
  quiet30: { label: "Quiet 30+ days", className: "bg-bad-soft text-bad" },
  never: { label: "Never started", className: "bg-tint text-muted" },
};

export function StatusPill({ status }: { status: string }) {
  const s = STATUS[status] ?? STATUS.never;
  return <span className={`inline-block px-2 py-0.5 text-[12px] whitespace-nowrap ${s.className}`}>{s.label}</span>;
}
