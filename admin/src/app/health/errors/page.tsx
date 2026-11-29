import { Suspense } from "react";
import { healthSub, ProblemList } from "@/components/dash/health";
import Link from "next/link";
import { ago, int, Panel, Shell, when } from "@/components/dash/ui";
import { adminContext, healthStats, rangeQuery, signInStats, STUCK_AFTER_MIN, timeZone } from "@/lib/dash";
import { readSiteErrors } from "@/lib/dash/db";

/** Admin, health: errors grouped by kind, every failure and stuck job, and the server logs once they're kept. */
export default function AdminErrors(props: PageProps<"/health/errors">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

async function Page({ searchParams }: PageProps<"/health/errors">) {
  const { range, now, accounts, signIns } = await adminContext(searchParams);
  const tz = timeZone();
  const q = rangeQuery(range);
  const h = healthStats(accounts, range, now);
  const max = Math.max(1, ...h.errorGroups.map((g) => g.count));
  const si = signInStats(signIns, accounts, range);
  const worker = h.analysis.problems;
  const site = await readSiteErrors(range.from, range.to);

  return (
    <Shell range={range} active="/health" path="/health/errors" sub={healthSub("/health/errors")}>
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

      <Panel title="Worker log" aside={`${int(worker.length)} failed or retried jobs in this period`} hint="The background worker's technical error for every analysis job that failed or had to be tried again. Learners only see the plain reason.">
        {worker.length === 0 ? (
          <p className="text-[14px] text-muted">{h.analysis.everRecorded ? "No job failed or was retried in this period." : "The background worker hasn't recorded a job yet."}</p>
        ) : (
          <div className="flex flex-col border border-line bg-tint/40 font-mono text-[12px] leading-relaxed">
            {worker.slice(0, 100).map((j) => (
              <div key={j.id} className="grid gap-x-3 border-b border-line px-3 py-1.5 last:border-b-0 md:grid-cols-[150px_110px_1fr]">
                <span className="text-muted">{when(j.at, tz)}</span>
                <span className={j.status === "failed" ? "text-bad" : "text-warn"}>
                  {j.status === "failed" ? "failed" : "retried"} x{j.attempts}
                </span>
                <span className="break-words">
                  <Link href={`/people/${encodeURIComponent(j.accountId)}?${q}`} className="font-sans hover:underline">
                    {j.email}
                  </Link>{" "}
                  · {j.kind} · {j.detail ?? j.error ?? "no error text"}
                </span>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <div className="grid gap-10 lg:grid-cols-2">
        <Panel title="Failed sign-ins" aside={`${int(si.failed)} failed, ${int(si.blocked)} blocked`} hint="Wrong passwords and attempts stopped by the rate limit or bot check, kept for 30 days. Many from one network, or against one account, can mean someone is guessing passwords.">
          {si.failedByIp.length === 0 ? (
            <p className="text-[14px] text-muted">No failed sign-ins in this period.</p>
          ) : (
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-ink text-muted">
                <tr>
                  <th className="py-1.5 pr-3 font-normal">Network address</th>
                  <th className="py-1.5 pr-3 text-right font-normal">Attempts</th>
                  <th className="py-1.5 pr-3 text-right font-normal">Accounts</th>
                  <th className="py-1.5 font-normal">Last</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {si.failedByIp.slice(0, 15).map((r) => (
                  <tr key={r.ip} className="border-b border-line">
                    <td className="py-1.5 pr-3">{r.ip}</td>
                    <td className={`py-1.5 pr-3 text-right ${r.count >= 10 ? "text-bad" : ""}`}>{int(r.count)}</td>
                    <td className="py-1.5 pr-3 text-right">{int(r.accounts)}</td>
                    <td className="py-1.5 font-sans text-muted">{ago(r.last, now)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <Panel title="Accounts with failed sign-ins" aside="when the email matched an account">
          {si.failedByAccount.length === 0 ? (
            <p className="text-[14px] text-muted">None in this period.</p>
          ) : (
            <ul className="flex flex-col text-[14px]">
              {si.failedByAccount.slice(0, 15).map((r) => (
                <li key={r.id} className="flex items-baseline justify-between gap-3 border-b border-line py-1.5">
                  <Link href={`/people/${encodeURIComponent(r.id)}?${q}`} className="truncate hover:underline">
                    {r.email}
                  </Link>
                  <span className="shrink-0 tabular-nums text-muted">
                    {int(r.count)} · {ago(r.last, now)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Site request errors" aside={site ? `${int(site.total)} in this period` : undefined} hint="Errors in the site's pages and API calls, newest first. The path is shown without its query string.">
        {!site ? (
          <p className="text-[14px] text-muted">The site has not recorded errors here yet (needs the app_errors migration).</p>
        ) : site.rows.length === 0 ? (
          <p className="text-[14px] text-muted">No site errors in this period.</p>
        ) : (
          <ul className="flex flex-col text-[14px]">
            {site.rows.map((r, i) => (
              <li key={`${r.at}-${i}`} className="flex flex-col gap-0.5 border-b border-line py-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate font-mono text-[13px]">
                    {r.method ?? ""} {r.path ?? ""}
                  </span>
                  <span className="shrink-0 text-muted">{ago(r.at, now)}</span>
                </div>
                <span className="font-mono text-[13px] text-bad">{r.message}</span>
                {(r.kind || r.digest) && (
                  <span className="text-[12px] text-muted">
                    {r.kind ?? ""}
                    {r.digest ? ` · digest ${r.digest}` : ""}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Shell>
  );
}
