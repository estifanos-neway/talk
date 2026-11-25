import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ago, bytes, int, NotConnected, Panel, Rows, Shell, SOURCE, Tile, when } from "@/components/admin/ui";
import { healthStats, isAdmin, loadDashboard, parseRange, rangeQuery, storage, STUCK_AFTER_MIN, timeZone, type Problem } from "@/lib/admin";
import { NEEDS } from "@/lib/admin/not-connected";

/** Admin, health: what's working, what's failing, and the server. */
export default function AdminHealth(props: PageProps<"/admin/health">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

async function Page({ searchParams }: PageProps<"/admin/health">) {
  await connection(); // per request: the page reads the clock and live data
  if (!isAdmin()) notFound();
  const now = new Date();
  const tz = timeZone();
  const range = parseRange(await searchParams, now, tz);
  const { accounts } = await loadDashboard();
  const h = healthStats(accounts, range, now);
  const s = storage(accounts);
  const q = rangeQuery(range);
  const problems = h.failed + h.stuck.length;

  return (
    <Shell range={range} active="/admin/health" path="/admin/health">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Recordings analysed" value={int(h.analysed)} trend={h.trend.ok} range={range} />
        <Tile
          label="Success rate"
          value={h.successRate === null ? "–" : `${h.successRate}%`}
          tone={h.successRate === null ? undefined : h.successRate < 95 ? "bad" : "good"}
          note={h.successRate === null ? undefined : h.successRate < 95 ? "below 95%" : "healthy"}
        />
        <Tile label="Failed" value={int(h.failed)} tone={h.failed ? "bad" : undefined} trend={h.trend.failed} range={range} />
        <Tile label="Stuck right now" value={int(h.stuck.length)} tone={h.stuck.length ? "bad" : undefined} note={`over ${STUCK_AFTER_MIN} min`} />
        <Tile label="Average analysis time" needs={NEEDS.processingTime} />
        <Tile label="Server errors" needs={NEEDS.serverErrors} />
      </div>

      <div className="grid gap-8 lg:grid-cols-3 lg:gap-10">
        <Panel
          title="Working"
          aside={problems ? `${int(problems)} problem${problems === 1 ? "" : "s"}` : "all clear"}
          hint="Last successful analysis is across all time. Desktop apps count as checked in if they reached the server in the last 24 hours."
        >
          <Rows
            rows={[
              { k: "Last successful analysis", v: ago(h.lastSuccess, now) },
              { k: "Desktop apps checked in (24 h)", v: `${int(h.desktopRecent)} of ${int(h.desktopTotal)}` },
              { k: "Waiting for 'which voice is yours'", v: int(h.waiting) },
              { k: "Uptime", v: "", needs: NEEDS.uptime },
              { k: "Alerts to your phone", v: "", needs: NEEDS.alerts },
            ]}
          />
        </Panel>

        <Panel title="Failing" aside="errors grouped by kind" hint="Failed recordings in this period, grouped by the start of their error message. The list below has each one, with who it happened to.">
          {h.errorGroups.length === 0 ? (
            <p className="text-[14px] text-muted">No recording failed in this period.</p>
          ) : (
            <Rows rows={h.errorGroups.slice(0, 6).map((g) => ({ k: g.message, v: int(g.count) }))} />
          )}
          <Rows
            rows={[
              { k: "Failed sign-ins", v: "", needs: NEEDS.failedSignIns },
              { k: "Server errors", v: "", needs: NEEDS.serverErrors },
            ]}
          />
        </Panel>

        <Panel title="Server" hint="Databases are every account's talk.db added up. All data includes audio clips, the cache and the voice model.">
          <Rows
            rows={[
              { k: "Databases", v: bytes(s.databases) },
              { k: "All data", v: bytes(s.dataDir) },
              { k: "Disk free", v: s.diskFree === null ? "–" : `${bytes(s.diskFree)} of ${bytes(s.diskTotal ?? 0)}` },
              { k: "Last backup", v: "", needs: NEEDS.backups },
            ]}
          />
        </Panel>
      </div>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-10">
        <Panel title="Stuck right now" aside="any time" hint={`Processing for more than ${STUCK_AFTER_MIN} minutes, usually because the server restarted mid-analysis. They can be retried from the recording's page.`}>
          <Problems items={h.stuck} tone="warn" now={now} tz={tz} q={q} empty="Nothing is stuck." />
        </Panel>
        <Panel title="Failed recordings" aside="in this period">
          <Problems items={h.failures.slice(0, 12)} tone="bad" now={now} tz={tz} q={q} empty="No recording failed in this period." />
          {h.failures.length > 12 && <p className="text-[13px] text-muted">And {h.failures.length - 12} more.</p>}
        </Panel>
      </div>

      <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
        Analysis time, server errors, uptime and backups fill in once the app records them. <NotConnected needs={NEEDS.serverErrors} />
      </p>
    </Shell>
  );
}

function Problems({ items, tone, now, tz, q, empty }: { items: Problem[]; tone: "bad" | "warn"; now: Date; tz: string; q: string; empty: string }) {
  if (!items.length) return <p className="text-[14px] text-muted">{empty}</p>;
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((p) => (
        <li key={`${p.accountId}:${p.id}`} className={`rounded-[6px] px-3 py-2 text-[14px] ${tone === "bad" ? "bg-bad-soft" : "bg-warn-soft"}`}>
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
          {p.error && <p className={`mt-0.5 line-clamp-2 text-[13px] ${tone === "bad" ? "text-bad" : "text-warn"}`}>{p.error}</p>}
        </li>
      ))}
    </ul>
  );
}
