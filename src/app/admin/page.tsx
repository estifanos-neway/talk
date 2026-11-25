import { Suspense } from "react";
import Link from "next/link";
import { TrendChart } from "@/components/admin/trend-chart";
import { ago, int, Panel, Shell, Tile, usd, usdFine } from "@/components/admin/ui";
import {
  adminContext,
  AZURE_FREE_MINUTES,
  costStats,
  healthStats,
  peopleStats,
  personRow,
  rangeQuery,
  usageStats,
} from "@/lib/admin";

/**
 * Admin home: the few numbers that matter most for the period, one chart, and what needs your attention now.
 * Not in the menu; linked from /lab. Read-only (see src/lib/admin).
 */
export default function AdminHome(props: PageProps<"/admin">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

/** The plan's target cost per speaking minute (docs/monetization-plan.md). */
const TARGET_PER_MINUTE = 0.045;

async function Page({ searchParams }: PageProps<"/admin">) {
  const { range, now, accounts, multiUser, invites, labels } = await adminContext(searchParams);
  const q = rangeQuery(range);
  const p = peopleStats(accounts, range, now, multiUser, invites);
  const u = usageStats(accounts, range, p.didSomething.count);
  const minutes = u.speechMinutes.recordings + u.speechMinutes.practice;
  const c = costStats(accounts, range, now, minutes, p.didSomething.count);
  const h = healthStats(accounts, range, now);
  const budget = Number(process.env.TALK_MONTHLY_BUDGET) || null;

  // What needs attention right now, most urgent first. Each links to where it can be looked at.
  const attention: { tone: "bad" | "warn"; text: string; href: string }[] = [];
  if (h.stuck.length) attention.push({ tone: "bad", text: `${h.stuck.length} recording${h.stuck.length === 1 ? " is" : "s are"} stuck in analysis`, href: `/admin/health/jobs?${q}&status=processing` });
  if (h.failed) attention.push({ tone: "bad", text: `${h.failed} recording${h.failed === 1 ? "" : "s"} failed in this period`, href: `/admin/health/errors?${q}` });
  if (c.month.azureMinutes >= AZURE_FREE_MINUTES * 0.8)
    attention.push({ tone: c.month.azureMinutes >= AZURE_FREE_MINUTES ? "bad" : "warn", text: `Azure free minutes: ${int(c.month.azureMinutes)} of ${AZURE_FREE_MINUTES} used this month`, href: `/admin/cost?${q}` });
  if (budget && c.month.forecast > budget) attention.push({ tone: "warn", text: `On track to spend ${usd(c.month.forecast)} this month, over your ${usd(budget)} budget`, href: `/admin/cost?${q}` });
  if (c.perSpeakingMinute !== null && c.perSpeakingMinute > TARGET_PER_MINUTE)
    attention.push({ tone: "warn", text: `Cost per speaking minute is ${usdFine(c.perSpeakingMinute)}, above the ${usdFine(TARGET_PER_MINUTE)} target`, href: `/admin/cost?${q}` });
  if (p.goneQuiet[7]) attention.push({ tone: "warn", text: `${p.goneQuiet[7]} ${p.goneQuiet[7] === 1 ? "person has" : "people have"} done nothing for 7+ days`, href: `/admin/stats?${q}` });
  if (p.neverStarted) attention.push({ tone: "warn", text: `${p.neverStarted} ${p.neverStarted === 1 ? "person" : "people"} signed up but never started`, href: `/admin/people?${q}&status=never` });
  if (h.waiting) attention.push({ tone: "warn", text: `${h.waiting} upload${h.waiting === 1 ? " is" : "s are"} waiting for someone to pick their voice`, href: `/admin/health/jobs?${q}&status=needs_speaker` });

  const rows = accounts.map((a) => personRow(a, range, now));
  const newest = [...rows].filter((r) => r.joinedAt).sort((a, b) => b.joinedAt!.localeCompare(a.joinedAt!)).slice(0, 5);
  const busiest = [...rows].filter((r) => r.minutes > 0).sort((a, b) => b.minutes - a.minutes).slice(0, 5);

  return (
    <Shell range={range} active="/admin" path="/admin">
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Did something" value={int(p.didSomething.count)} note={`of ${int(p.accountsTotal)} people`} href={`/admin/stats?${q}`} />
        <Tile label="Signed up" value={p.signedUp ? int(p.signedUp.count) : "–"} note={p.signedUp ? undefined : "accounts not on yet"} href={`/admin/stats?${q}`} />
        <Tile label="Minutes of speech" value={int(minutes)} href={`/admin/usage?${q}`} />
        <Tile label="Recordings" value={int(u.recordings.count)} note={`${int(u.practiceTries)} practice tries`} href={`/admin/usage?${q}`} />
        <Tile label="Spent" value={usd(c.total)} note={c.perSpeakingMinute === null ? undefined : `${usdFine(c.perSpeakingMinute)} a minute`} href={`/admin/cost?${q}`} />
        <Tile
          label="Analysis success"
          value={h.successRate === null ? "–" : `${h.successRate}%`}
          tone={h.successRate !== null && h.successRate < 95 ? "bad" : undefined}
          note={h.failed ? `${h.failed} failed` : undefined}
          href={`/admin/health?${q}`}
        />
      </div>

      <Panel title="The period at a glance" aside={`per ${range.step}`}>
        <TrendChart
          labels={labels}
          series={[
            { key: "did", label: "People who did something", color: "var(--ink)", values: p.didSomething.trend, total: p.didSomething.count },
            { key: "signup", label: "Sign-ups", color: "var(--warn)", values: p.signedUp?.trend ?? [] },
            { key: "rec", label: "Recordings", color: "var(--olive)", values: labels.map((_, i) => Object.values(u.recordings.trendBySource).reduce((n, v) => n + v[i], 0)) },
            { key: "tries", label: "Practice tries", color: "#6f8fa6", values: labels.map((_, i) => u.trends.attempts[i] + u.trends.drills[i]) },
          ]}
        />
      </Panel>

      <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr_1fr]">
        <Panel title="Needs attention" aside={attention.length ? `${attention.length}` : "nothing"}>
          {attention.length === 0 ? (
            <p className="text-[14px] text-good">All clear: nothing stuck, nothing failed, nobody drifting away.</p>
          ) : (
            <ul className="flex flex-col">
              {attention.map((x) => (
                <li key={x.text}>
                  <Link href={x.href} className={`flex items-baseline gap-3 border-b border-line py-2 text-[14px] hover:bg-tint`}>
                    <span className={`inline-block size-2 shrink-0 translate-y-[-1px] ${x.tone === "bad" ? "bg-bad" : "bg-warn"}`} aria-hidden="true" />
                    <span className="flex-1">{x.text}</span>
                    <span className="text-muted">View</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Newest people">
          <People rows={newest.map((r) => ({ id: r.id, email: r.email, right: ago(r.joinedAt, now) }))} q={q} empty="Nobody yet." />
        </Panel>
        <Panel title="Spoke the most" aside="in this period">
          <People rows={busiest.map((r) => ({ id: r.id, email: r.email, right: `${int(r.minutes)} min` }))} q={q} empty="Nobody spoke in this period." />
        </Panel>
      </div>
    </Shell>
  );
}

function People({ rows, q, empty }: { rows: { id: string; email: string; right: string }[]; q: string; empty: string }) {
  if (!rows.length) return <p className="text-[14px] text-muted">{empty}</p>;
  return (
    <ul className="flex flex-col text-[14px]">
      {rows.map((r) => (
        <li key={r.id} className="flex justify-between gap-3 border-b border-line py-2">
          <Link href={`/admin/people/${encodeURIComponent(r.id)}?${q}`} className="min-w-0 truncate hover:underline">
            {r.email}
          </Link>
          <span className="shrink-0 text-muted tabular-nums">{r.right}</span>
        </li>
      ))}
    </ul>
  );
}
