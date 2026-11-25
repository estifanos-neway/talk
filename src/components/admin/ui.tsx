import Link from "next/link";
import type { ReactNode } from "react";
import { PRESETS, rangeQuery, type DateRange } from "@/lib/admin/range";
import { Bars } from "./charts";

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
  { href: "/admin", label: "People stats" },
  { href: "/admin/usage", label: "Usage" },
  { href: "/admin/cost", label: "Cost" },
  { href: "/admin/health", label: "Health" },
  { href: "/admin/people", label: "Everyone" },
];

/** Every dashboard page: title, the date filter (which applies to everything on the page) and the section tabs. */
export function Shell({ range, active, path, children, filter = true }: { range: DateRange; active: string; path: string; children: ReactNode; filter?: boolean }) {
  const q = rangeQuery(range);
  return (
    <div className="flex flex-col gap-6 pt-2 pb-16 lg:pt-3">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <h1 className="serif text-[clamp(36px,10vw,48px)] leading-none italic">Admin</h1>
          <Link href="/lab" className="text-[14px] text-muted underline underline-offset-4 hover:text-ink">
            What Talk sees (skills and path)
          </Link>
        </div>
        <nav aria-label="Dashboard sections" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <Link
              key={t.href}
              href={`${t.href}?${q}`}
              aria-current={active === t.href ? "page" : undefined}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[14px] ${active === t.href ? "bg-olive text-white" : "text-ink hover:bg-tint"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        {filter && <DateFilter range={range} path={path} />}
      </header>
      {children}
    </div>
  );
}

/** Presets as links, plus a custom range and a single day; works without JavaScript (plain GET forms). */
function DateFilter({ range, path }: { range: DateRange; path: string }) {
  const chip = (on: boolean) => `shrink-0 rounded-full px-3 py-1.5 text-[14px] ${on ? "bg-ink text-white" : "bg-tint hover:bg-tint-strong"}`;
  return (
    <section aria-label="Date filter" className="flex flex-col gap-3 rounded-[9px] border border-line p-3 sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[15px]">
          Showing <b className="font-medium">{range.label}</b>
        </p>
        <p className="text-[13px] text-muted">Times in {range.timeZone.replace("_", " ")}. Everything below counts this period only.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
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
            <input type="date" name="from" defaultValue={range.fromDay} required className="rounded-[6px] bg-tint px-2 py-1" />
          </label>
          <label className="flex items-center gap-1.5">
            <span className="text-muted">to</span>
            <input type="date" name="to" defaultValue={range.toDay} required className="rounded-[6px] bg-tint px-2 py-1" />
          </label>
          <button className={chip(range.key === "custom")}>Show range</button>
        </form>
        <form action={path} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="range" value="day" />
          <label className="flex items-center gap-1.5">
            <span className="text-muted">One day</span>
            <input type="date" name="day" defaultValue={range.toDay} required className="rounded-[6px] bg-tint px-2 py-1" />
          </label>
          <button className={chip(range.key === "day")}>Show day</button>
        </form>
      </div>
    </section>
  );
}

// --- Building blocks ------------------------------------------------------------------------------

/** Marks something the dashboard will show once the app records it. `needs` says what has to be built. */
export function NotConnected({ needs }: { needs: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-rule px-2 py-0.5 text-[12px] text-muted" title={needs}>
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
  trend,
  range,
  tone,
  needs,
  format,
}: {
  label: string;
  value?: string;
  note?: string;
  trend?: number[];
  range?: DateRange;
  tone?: "bad" | "good";
  needs?: string;
  format?: (v: number) => string;
}) {
  const off = !!needs;
  return (
    <div className={`flex min-w-0 flex-col gap-2 rounded-[9px] p-4 ${off ? "border border-dashed border-line" : tone === "bad" ? "bg-bad-soft" : "bg-tint"}`}>
      <p className="text-[13px] leading-snug text-muted">{label}</p>
      {off ? (
        <div className="flex flex-col items-start gap-1.5">
          <span className="serif text-[32px] leading-none text-muted">–</span>
          <NotConnected needs={needs!} />
          <span className="text-[12px] leading-snug text-muted">{needs}</span>
        </div>
      ) : (
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className={`serif text-[32px] leading-none tabular-nums ${tone === "bad" ? "text-bad" : ""}`}>{value}</span>
          {note && <span className={`text-[13px] ${tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : "text-muted"}`}>{note}</span>}
        </p>
      )}
      {!off && trend && range && range.buckets.length > 1 && (
        <Bars small buckets={range.buckets} series={[{ key: "v", label, color: tone === "bad" ? "var(--bad)" : "var(--olive)", values: trend }]} format={format} />
      )}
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
    <section className={`flex min-w-0 flex-col gap-4 ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line pb-2">
        <h2 className="serif text-[26px] leading-none">{title}</h2>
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
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[12px] whitespace-nowrap ${s.className}`}>{s.label}</span>;
}
