import Link from "next/link";
import type { Problem } from "@/lib/admin";
import { ago, NotConnected, SOURCE, when } from "./ui";

export const HEALTH_TABS = [
  { href: "/admin/health", label: "Overview" },
  { href: "/admin/health/jobs", label: "Recording jobs" },
  { href: "/admin/health/calls", label: "Paid calls" },
  { href: "/admin/health/errors", label: "Errors and logs" },
  { href: "/admin/health/server", label: "Server" },
  { href: "/admin/health/desktop", label: "Desktop apps" },
];

export const healthSub = (active: string) => HEALTH_TABS.map((t) => ({ ...t, active: t.href === active }));

export type CheckState = "ok" | "warn" | "bad" | "off";

const STATE: Record<CheckState, { label: string; dot: string; text: string }> = {
  ok: { label: "OK", dot: "bg-good", text: "text-good" },
  warn: { label: "Check", dot: "bg-warn", text: "text-warn" },
  bad: { label: "Problem", dot: "bg-bad", text: "text-bad" },
  off: { label: "Not connected yet", dot: "border border-dashed border-rule", text: "text-muted" },
};

export interface Check {
  name: string;
  state: CheckState;
  value: string;
  detail: string;
  href?: string;
  needs?: string;
}

/** The status board: one row per thing that can break, with what was measured. */
export function Checks({ checks }: { checks: Check[] }) {
  return (
    <table className="w-full text-left text-[14px]">
      <thead className="border-b border-ink text-muted">
        <tr>
          <th className="py-1.5 pr-3 font-normal">Check</th>
          <th className="py-1.5 pr-3 font-normal">Status</th>
          <th className="py-1.5 pr-3 font-normal">Measured</th>
          <th className="hidden py-1.5 font-normal md:table-cell">What it means</th>
        </tr>
      </thead>
      <tbody>
        {checks.map((c) => {
          const s = STATE[c.state];
          return (
            <tr key={c.name} className="border-b border-line align-top">
              <td className="py-2 pr-3 font-medium">{c.href ? <Link href={c.href} className="hover:underline">{c.name}</Link> : c.name}</td>
              <td className={`py-2 pr-3 whitespace-nowrap ${s.text}`}>
                {c.state === "off" ? (
                  <NotConnected needs={c.needs ?? c.detail} />
                ) : (
                  <span className="flex items-center gap-2">
                    <span className={`inline-block size-2.5 ${s.dot}`} aria-hidden="true" />
                    {s.label}
                  </span>
                )}
              </td>
              <td className="py-2 pr-3 tabular-nums">{c.value}</td>
              <td className="hidden py-2 text-muted md:table-cell">{c.detail}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function ProblemList({ items, tone, now, tz, q, empty }: { items: Problem[]; tone: "bad" | "warn"; now: Date; tz: string; q: string; empty: string }) {
  if (!items.length) return <p className="text-[14px] text-muted">{empty}</p>;
  return (
    <ul className="flex flex-col">
      {items.map((p) => (
        <li key={`${p.accountId}:${p.id}`} className={`border-l-2 py-2 pl-3 text-[14px] ${tone === "bad" ? "border-bad" : "border-warn"} border-b border-b-line`}>
          <div className="flex justify-between gap-3">
            <span className="min-w-0 truncate">
              {p.topic ?? SOURCE[p.source]?.label ?? p.source}
              <Link href={`/admin/people/${encodeURIComponent(p.accountId)}?${q}`} className="ml-2 text-[13px] text-muted underline underline-offset-2">
                {p.email}
              </Link>
            </span>
            <span className="shrink-0 text-muted" title={when(p.at, tz)}>
              {ago(p.at, now)}
            </span>
          </div>
          {p.error && <p className={`mt-0.5 font-mono text-[12px] break-words ${tone === "bad" ? "text-bad" : "text-warn"}`}>{p.error}</p>}
        </li>
      ))}
    </ul>
  );
}
