import { Suspense } from "react";
import Link from "next/link";
import { TrendChart } from "@/components/dash/trend-chart";
import { int, NotConnected, Panel, Shell, Tile } from "@/components/dash/ui";
import { adminContext, activityTimes, distinctSignedIn, peopleStats, signInStats, personRow, rangeQuery, RETENTION_WEEKS, sourceStats } from "@/lib/dash";
import { NEEDS } from "@/lib/dash/not-connected";

/** Admin, people: how many people came and stayed in the period, built around the sign-up-to-habit funnel. */
export default function AdminPeopleStats(props: PageProps<"/stats">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

async function Page({ searchParams }: PageProps<"/stats">) {
  const { range, now, accounts, signIns, labels } = await adminContext(searchParams);
  const p = peopleStats(accounts, range, now);
  const from = sourceStats(accounts, range, now);
  const si = signInStats(signIns, accounts, range);
  const signedIn = distinctSignedIn(signIns, range);
  const q = rangeQuery(range);
  // People who stopped coming, as of the end of the period, newest silence first.
  const end = Math.min(range.to.getTime(), now.getTime());
  const quiet = accounts
    .map((a) => {
      const times = activityTimes(a).filter((t) => t < end);
      return { a, last: times.length ? times[times.length - 1] : null };
    })
    .filter((x) => x.last !== null && end - x.last > 7 * 86_400_000)
    .map((x) => ({ id: x.a.id, email: x.a.email, days: Math.floor((end - x.last!) / 86_400_000) }))
    .sort((x, y) => x.days - y.days);
  const never = accounts.filter((a) => personRow(a, range, now).status === "never");

  return (
    <Shell range={range} active="/stats" path="/stats">
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-5">
        <Tile label="Signed up" value={int(p.signedUp.count)} note={`${int(p.guests.count)} started as guests`} />
        <Tile label="Signed in" value={int(signedIn.count)} note={`${int(si.ok)} sign-ins, ${int(si.failed + si.blocked)} failed`} />
        <Tile label="Did something" value={int(p.didSomething.count)} note={`${int(p.newPeople)} new, ${int(p.returning)} returning`} />
        <Tile label="Practised" value={int(p.practised.count)} />
        <Tile label="Recorded a meeting" value={int(p.recordedMeeting.count)} />
      </div>

      <Panel title="People over time" aside={`people per ${range.step}`} hint="Each line counts different people in each step: someone who recorded on two days counts once on each day. 'Did something' means a recording, a practice try or a finished step.">
        <TrendChart
          labels={labels}
          unit="people"
          series={[
            { key: "did", label: "Did something", color: "var(--ink)", values: p.didSomething.trend, total: p.didSomething.count },
            { key: "signup", label: "Signed up", color: "var(--warn)", values: p.signedUp.trend, total: p.signedUp.count },
            { key: "signedin", label: "Signed in", color: "#8a7fb0", values: signedIn.trend, total: signedIn.count },
            { key: "practised", label: "Practised", color: "var(--olive)", values: p.practised.trend, total: p.practised.count },
            { key: "meeting", label: "Recorded a meeting", color: "#6f8fa6", values: p.recordedMeeting.trend, total: p.recordedMeeting.count },
            { key: "dictation", label: "Used dictation", color: "#c9a56a", values: p.dictation.trend, total: p.dictation.count },
          ]}
        />
        <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          Opening the app joins this chart once visits are logged. <NotConnected needs={NEEDS.visits} />
        </p>
      </Panel>

      <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
        <Panel
          title="From sign-up to habit"
          aside="people who joined in this period"
          hint="Of the people who joined during this period: how many made a recording (meeting or dictation), tried any practice, and came back in their second week (days 7 to 13 after joining)."
        >
          <Funnel
            steps={[
              { label: "Joined", value: p.funnel.joined },
              { label: "Made a recording", value: p.funnel.recorded },
              { label: "Practised", value: p.funnel.practised },
              { label: "Came back in week 2", value: p.funnel.cameBack },
            ]}
          />
        </Panel>

        <Panel title="Stopped coming" aside="no activity for 7+ days" hint="People whose last recording or practice was more than 7 days before the end of the period. Until visits are logged, opening the app without doing anything doesn't count.">
          <div className="grid grid-cols-3 border-y border-line text-center">
            {([7, 14, 30] as const).map((d) => (
              <div key={d} className="border-l border-line py-3 first:border-l-0">
                <p className="serif text-[30px] leading-none tabular-nums">{int(p.goneQuiet[d])}</p>
                <p className="mt-1 text-[13px] text-muted">{d}+ days</p>
              </div>
            ))}
          </div>
          {quiet.length > 0 ? (
            <ul className="flex flex-col text-[14px]">
              {quiet.slice(0, 6).map((x) => (
                <li key={x.id} className="flex justify-between gap-3 border-b border-line py-1.5">
                  <Link href={`/people/${encodeURIComponent(x.id)}?${q}`} className="truncate hover:underline">
                    {x.email}
                  </Link>
                  <span className="shrink-0 text-muted">{x.days} days</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] text-muted">Nobody has stopped coming.</p>
          )}
          {never.length > 0 && (
            <p className="text-[14px]">
              <Link href={`/people?${q}&status=never`} className="underline underline-offset-4">
                {int(never.length)} {never.length === 1 ? "person" : "people"} signed up but never started
              </Link>
            </p>
          )}
        </Panel>
      </div>

      <Panel
        title="Where people came from"
        aside="people who joined in this period"
        hint="Each line is one labelled link (utm_source, utm_campaign, utm_content, or ref). Started counts everyone who began, with or without an account. First recording means at least one recording that was analysed. A guest who makes an account counts once, as the account."
      >
        {from.length === 0 ? (
          <p className="text-[14px] text-muted">Nobody joined in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-[14px] tabular-nums">
              <thead className="text-muted">
                <tr>
                  {["Channel", "Campaign", "Post"].map((h) => (
                    <th key={h} className="py-1 pr-3 font-normal">
                      {h}
                    </th>
                  ))}
                  {["Started", "Accounts", "First recording", "Pro now"].map((h) => (
                    <th key={h} className="py-1 pl-3 text-right font-normal">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {from.map((r) => (
                  <tr key={[r.source, r.campaign, r.content].join("|")} className="border-t border-line">
                    <td className={`py-1.5 pr-3 ${r.source ? "font-medium" : "text-muted"}`}>{r.source ?? "On their own"}</td>
                    <td className="py-1.5 pr-3">{r.campaign ?? ""}</td>
                    <td className="py-1.5 pr-3">{r.content ?? ""}</td>
                    {[r.started, r.accounts, r.recorded, r.pro].map((n, i) => (
                      <td key={i} className="py-1.5 pl-3 text-right">
                        {int(n)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <details className="border-t border-line pt-3">
        <summary className="cursor-pointer text-[15px] font-medium">Week-by-week return rates</summary>
        <p className="mt-2 max-w-[70ch] text-[14px] text-muted">
          Each row is the people who joined in one week. Each column shows what share of them did something in their 1st, 2nd, 4th and 8th week after joining. Blank means that week
          hasn&apos;t happened yet.
        </p>
        {p.retention.length === 0 ? (
          <p className="mt-2 text-[14px] text-muted">Nobody joined in this period.</p>
        ) : (
          <table className="mt-3 w-full max-w-[560px] text-[14px] tabular-nums">
            <thead className="text-muted">
              <tr>
                <th className="py-1 pr-2 text-left font-normal">Joined the week of</th>
                <th className="py-1 pr-2 text-right font-normal">People</th>
                {RETENTION_WEEKS.map((w) => (
                  <th key={w} className="py-1 text-right font-normal">
                    Week {w}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {p.retention.map((r) => (
                <tr key={r.cohort} className="border-t border-line">
                  <td className="py-1.5 pr-2">{new Date(`${r.cohort}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</td>
                  <td className="py-1.5 pr-2 text-right">{r.size}</td>
                  {r.weeks.map((v, i) => (
                    <td key={i} className="py-1.5 text-right">
                      {v === null ? "" : `${v}%`}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </details>

      <p className="text-[14px] text-muted">
        Started as guests: {int(p.guests.count)} · Sign-ins: {int(si.ok)} worked, {int(si.failed)} failed, {int(si.blocked)} blocked, {int(si.unverified)} waiting for the email check · Desktop app set up (all time): {int(p.desktopSetUp)}
      </p>
    </Shell>
  );
}

function Funnel({ steps }: { steps: { label: string; value: number }[] }) {
  const top = steps[0].value;
  return (
    <ol className="flex flex-col gap-3">
      {steps.map((s, i) => {
        const pct = top ? Math.round((s.value / top) * 100) : 0;
        return (
          <li key={s.label} className="grid grid-cols-[150px_1fr] items-center gap-3 text-[14px] sm:grid-cols-[170px_1fr]">
            <span>{s.label}</span>
            <div className="relative h-8 bg-tint">
              <div className="h-full bg-olive" style={{ width: `${top ? Math.max(s.value ? 1 : 0, pct) : 0}%`, opacity: 1 - i * 0.18 }} />
              <span className={`absolute inset-y-0 flex items-center px-2 tabular-nums ${pct > 30 ? "left-0 text-white" : "text-ink"}`} style={pct > 30 ? undefined : { left: `${pct}%` }}>
                {int(s.value)}
                {i > 0 && top ? <span className="ml-1.5 opacity-80">({pct}%)</span> : null}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
