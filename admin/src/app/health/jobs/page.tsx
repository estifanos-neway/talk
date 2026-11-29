import { Suspense } from "react";
import Link from "next/link";
import { healthSub } from "@/components/dash/health";
import { int, secs, Shell, SOURCE, when } from "@/components/dash/ui";
import { adminContext, jobTimes, rangeQuery, STUCK_AFTER_MIN, timeZone, type JobRow } from "@/lib/dash";

/** Admin, health: the log of every recording job in the period, filterable by status. */
export default function AdminJobs(props: PageProps<"/health/jobs">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

const STATUSES: { key: string; label: string; cls: string }[] = [
  { key: "done", label: "Finished", cls: "text-good" },
  { key: "failed", label: "Failed", cls: "text-bad" },
  { key: "processing", label: "Processing", cls: "text-warn" },
  { key: "needs_speaker", label: "Waiting for voice pick", cls: "text-warn" },
];
const LIMIT = 300;

async function Page({ searchParams }: PageProps<"/health/jobs">) {
  const { params, range, now, accounts } = await adminContext(searchParams);
  const tz = timeZone();
  const q = rangeQuery(range);
  const status = (Array.isArray(params.status) ? params.status[0] : params.status) ?? "";
  const from = range.from.getTime();
  const to = range.to.getTime();
  const all = accounts
    .flatMap((a) => a.sessions.map((s) => ({ s, a })))
    .filter(({ s }) => {
      const t = new Date(s.at).getTime();
      return t >= from && t < to;
    })
    .sort((x, y) => y.s.at.localeCompare(x.s.at));
  const rows = status ? all.filter(({ s }) => s.status === status) : all;
  const stuckBefore = now.getTime() - STUCK_AFTER_MIN * 60_000;
  // The newest worker job for each recording: how long it waited and how long the analysis took.
  const jobFor = new Map<string, JobRow>();
  for (const a of accounts) for (const j of a.jobs) if (j.sessionId) jobFor.set(`${a.id}:${j.sessionId}`, j);
  const anyJobs = accounts.some((a) => a.jobs.length > 0);

  return (
    <Shell range={range} active="/health" path="/health/jobs" sub={healthSub("/health/jobs")}>
      <div className="flex flex-wrap items-center gap-1 text-[14px]">
        <Link href={`/health/jobs?${q}`} className={`border px-3 py-1 ${!status ? "border-olive bg-olive text-white" : "border-line hover:border-ink"}`}>
          All ({int(all.length)})
        </Link>
        {STATUSES.map((st) => (
          <Link key={st.key} href={`/health/jobs?${q}&status=${st.key}`} className={`border px-3 py-1 ${status === st.key ? "border-olive bg-olive text-white" : "border-line hover:border-ink"}`}>
            {st.label} ({int(all.filter(({ s }) => s.status === st.key).length)})
          </Link>
        ))}
      </div>
      <p className="text-[13px] text-muted">
        One row per recording sent for analysis in this period, newest first{rows.length > LIMIT ? `, latest ${LIMIT} shown` : ""}.{" "}
        {anyJobs ? "Waited is the time in the queue before the worker picked it up; Took is the analysis itself." : "Waited and Took fill in once the background worker records its jobs."}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[940px] text-left text-[13px]">
          <thead className="border-b border-ink text-muted">
            <tr>
              <th className="py-1.5 pr-3 font-normal">Time</th>
              <th className="py-1.5 pr-3 font-normal">Person</th>
              <th className="py-1.5 pr-3 font-normal">Kind</th>
              <th className="py-1.5 pr-3 text-right font-normal">Length</th>
              <th className="py-1.5 pr-3 text-right font-normal">Waited</th>
              <th className="py-1.5 pr-3 text-right font-normal">Took</th>
              <th className="py-1.5 pr-3 font-normal">Status</th>
              <th className="py-1.5 pr-3 text-right font-normal">Score</th>
              <th className="py-1.5 font-normal">Error</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {rows.slice(0, LIMIT).map(({ s, a }) => {
              const st = STATUSES.find((x) => x.key === s.status);
              const stuck = s.status === "processing" && new Date(s.at).getTime() < stuckBefore;
              const job = jobFor.get(`${a.id}:${s.id}`);
              const jt = job ? jobTimes(job) : null;
              return (
                <tr key={`${a.id}:${s.id}`} className="border-b border-line align-top">
                  <td className="py-1.5 pr-3 whitespace-nowrap">{when(s.at, tz)}</td>
                  <td className="max-w-[200px] truncate py-1.5 pr-3 font-sans">
                    <Link href={`/people/${encodeURIComponent(a.id)}?${q}`} className="hover:underline">
                      {a.email}
                    </Link>
                  </td>
                  <td className="py-1.5 pr-3 font-sans">{SOURCE[s.source]?.label ?? s.source}</td>
                  <td className="py-1.5 pr-3 text-right">{s.durationSec ? `${Math.round(s.durationSec)}s` : "–"}</td>
                  <td className="py-1.5 pr-3 text-right">{jt ? secs(jt.waitSec) : "–"}</td>
                  <td className="py-1.5 pr-3 text-right" title={job && job.attempts > 1 ? `${job.attempts} tries` : undefined}>
                    {jt ? secs(jt.runSec) : "–"}
                    {job && job.attempts > 1 ? <span className="text-warn"> x{job.attempts}</span> : null}
                  </td>
                  <td className={`py-1.5 pr-3 font-sans whitespace-nowrap ${stuck ? "text-bad" : (st?.cls ?? "")}`}>{stuck ? "Stuck" : (st?.label ?? s.status)}</td>
                  <td className="py-1.5 pr-3 text-right">{s.score ?? "–"}</td>
                  <td className="py-1.5 break-words text-bad">{s.error ?? ""}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="py-6 text-center font-sans text-muted">
                  No recordings match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
