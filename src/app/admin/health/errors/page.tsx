import { Suspense } from "react";
import { healthSub, ProblemList } from "@/components/admin/health";
import { int, NotConnected, Panel, Shell } from "@/components/admin/ui";
import { adminContext, healthStats, rangeQuery, STUCK_AFTER_MIN, timeZone } from "@/lib/admin";
import { NEEDS } from "@/lib/admin/not-connected";

/** Admin, health: errors grouped by kind, every failure and stuck job, and the server logs once they're kept. */
export default function AdminErrors(props: PageProps<"/admin/health/errors">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

async function Page({ searchParams }: PageProps<"/admin/health/errors">) {
  const { range, now, accounts } = await adminContext(searchParams);
  const tz = timeZone();
  const q = rangeQuery(range);
  const h = healthStats(accounts, range, now);
  const max = Math.max(1, ...h.errorGroups.map((g) => g.count));

  return (
    <Shell range={range} active="/admin/health" path="/admin/health/errors" sub={healthSub("/admin/health/errors")}>
      <div className="grid gap-10 lg:grid-cols-2">
        <Panel title="Errors by kind" aside={`${int(h.failed)} failed recordings`} hint="Failed recordings grouped by the start of their error message, with numbers and ids taken out so the same problem groups together.">
          {h.errorGroups.length === 0 ? (
            <p className="text-[14px] text-muted">No recording failed in this period.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-[14px]">
              {h.errorGroups.map((g) => (
                <li key={g.message} className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-mono text-[13px]">{g.message}</span>
                    <span className="tabular-nums">{int(g.count)}</span>
                  </div>
                  <div className="h-2 bg-tint">
                    <div className="h-full bg-bad" style={{ width: `${(g.count / max) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Stuck jobs" aside={`processing over ${STUCK_AFTER_MIN} min, any time`}>
          <ProblemList items={h.stuck} tone="warn" now={now} tz={tz} q={q} empty="Nothing is stuck." />
        </Panel>
      </div>

      <Panel title="Every failure" aside="in this period, newest first">
        <ProblemList items={h.failures.slice(0, 50)} tone="bad" now={now} tz={tz} q={q} empty="No recording failed in this period." />
        {h.failures.length > 50 && <p className="text-[13px] text-muted">And {h.failures.length - 50} more. Narrow the date range to see them.</p>}
      </Panel>

      <div className="grid gap-10 lg:grid-cols-2">
        <Panel title="Server log" needs={NEEDS.serverErrors}>
          <div className="border border-dashed border-line bg-tint/40 p-3 font-mono text-[12px] leading-relaxed text-muted" aria-hidden="true">
            <p>time · level · route · message</p>
            <p>…errors and warnings from the server will stream here</p>
          </div>
        </Panel>
        <Panel title="Failed sign-ins" needs={NEEDS.failedSignIns}>
          <p className="flex flex-wrap items-center gap-2 text-[14px] text-muted">
            Count per email and per network, to spot someone guessing passwords. <NotConnected needs={NEEDS.failedSignIns} />
          </p>
        </Panel>
      </div>
    </Shell>
  );
}
