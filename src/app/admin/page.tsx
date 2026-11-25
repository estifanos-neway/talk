import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Bars } from "@/components/admin/charts";
import { int, NotConnected, Panel, Rows, Shell, Tile } from "@/components/admin/ui";
import { isAdmin, loadDashboard, parseRange, peopleStats, RETENTION_WEEKS, timeZone } from "@/lib/admin";
import { NEEDS } from "@/lib/admin/not-connected";

/**
 * Admin, people stats: how many people signed up, came, practised, recorded, and who stopped coming, for the period
 * picked at the top. Not in the menu; linked from /lab. Read-only (see src/lib/admin).
 */
export default function AdminPeopleStats(props: PageProps<"/admin">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

async function Page({ searchParams }: PageProps<"/admin">) {
  await connection(); // per request: the page reads the clock and live data
  if (!isAdmin()) notFound();
  const now = new Date();
  const range = parseRange(await searchParams, now, timeZone());
  const { accounts, multiUser, invites } = await loadDashboard();
  const p = peopleStats(accounts, range, now, multiUser, invites);

  return (
    <Shell range={range} active="/admin" path="/admin">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Signed up" value={p.signedUp ? int(p.signedUp.count) : undefined} trend={p.signedUp?.trend} range={range} needs={p.signedUp ? undefined : NEEDS.accounts} />
        <Tile label="Active (opened the app)" needs={NEEDS.visits} />
        <Tile label="Signed in" needs={NEEDS.signIns} />
        <Tile label="Did something (recorded or practised)" value={int(p.didSomething.count)} note={`of ${int(p.accountsTotal)}`} trend={p.didSomething.trend} range={range} />
        <Tile label="Practised" value={int(p.practised.count)} trend={p.practised.trend} range={range} />
        <Tile label="Recorded a meeting" value={int(p.recordedMeeting.count)} trend={p.recordedMeeting.trend} range={range} />
      </div>

      <div className="grid gap-8 lg:grid-cols-3 lg:gap-10">
        <Panel
          title="Coming and going"
          hint="New people joined during this period; returning people joined before it. Gone quiet counts people whose last activity is more than 7, 14 or 30 days before the end of the period. Until visits are logged, activity means a recording, a practice try or a finished step, not just opening the app."
        >
          <Rows
            rows={[
              { k: "New people who did something", v: int(p.newPeople) },
              { k: "Returning people who did something", v: int(p.returning) },
              { k: "Used dictation", v: int(p.dictation.count) },
              { k: "Desktop app set up (all time)", v: int(p.desktopSetUp) },
              { k: "Invites made / used", v: p.invites ? `${int(p.invites.made)} / ${int(p.invites.used)}` : "", needs: p.invites ? undefined : NEEDS.accounts },
            ]}
          />
          <div className="grid grid-cols-4 gap-2 text-center">
            {([7, 14, 30] as const).map((d) => (
              <div key={d} className="rounded-[9px] bg-warn-soft px-2 py-3">
                <p className="serif text-[28px] leading-none text-warn tabular-nums">{int(p.goneQuiet[d])}</p>
                <p className="mt-1 text-[12px] leading-tight text-warn">quiet {d}+ days</p>
              </div>
            ))}
            <div className="rounded-[9px] bg-tint px-2 py-3">
              <p className="serif text-[28px] leading-none tabular-nums">{int(p.neverStarted)}</p>
              <p className="mt-1 text-[12px] leading-tight text-muted">never started</p>
            </div>
          </div>
        </Panel>

        <Panel
          title="From sign-up to habit"
          aside={`people who joined in this period`}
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

        <Panel
          title="Who keeps coming"
          aside="by sign-up week"
          hint="Each row is the people who joined in one week. Each column is the share of them who did something in their 1st, 2nd, 4th and 8th week after joining. Empty cells are weeks that haven't happened yet."
        >
          {p.retention.length === 0 ? (
            <p className="text-[14px] text-muted">Nobody joined in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] tabular-nums">
                <thead className="text-muted">
                  <tr>
                    <th className="py-1 pr-2 text-left font-normal">Week of</th>
                    <th className="py-1 pr-2 text-right font-normal">People</th>
                    {RETENTION_WEEKS.map((w) => (
                      <th key={w} className="py-1 text-center font-normal">
                        Wk {w}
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
                        <td key={i} className="p-0.5 text-center">
                          <span
                            className="block rounded-[4px] py-1"
                            style={{ background: v === null ? "transparent" : `color-mix(in srgb, var(--olive) ${Math.round(12 + v * 0.7)}%, var(--paper))`, color: v !== null && v > 55 ? "white" : undefined }}
                          >
                            {v === null ? "" : `${v}%`}
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Trend" aside={`by ${range.step}`} hint="The same counts as the tiles, step by step through the period. Each bar counts different people, so they don't add up across steps.">
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Did something", values: p.didSomething.trend, color: "var(--ink)" },
            { label: "Practised", values: p.practised.trend, color: "var(--olive)" },
            { label: "Recorded a meeting", values: p.recordedMeeting.trend, color: "#a5a98a" },
            { label: "Signed up", values: p.signedUp?.trend, color: "var(--warn)" },
          ].map((s) => (
            <div key={s.label} className="flex flex-col gap-2">
              <p className="flex items-center justify-between gap-2 text-[14px]">
                {s.label}
                {!s.values && <NotConnected needs={NEEDS.accounts} />}
              </p>
              {s.values ? (
                <Bars buckets={range.buckets} series={[{ key: s.label, label: s.label, color: s.color, values: s.values }]} format={(v) => (v === 1 ? "1 person" : `${int(v)} people`)} height={72} />
              ) : (
                <div className="h-[72px] rounded-[6px] border border-dashed border-line" />
              )}
            </div>
          ))}
        </div>
        <p className="flex flex-wrap items-center gap-2 text-[14px] text-muted">
          Active and signed-in trends appear here too once visits and sign-ins are logged. <NotConnected needs={NEEDS.visits} />
        </p>
      </Panel>
    </Shell>
  );
}

function Funnel({ steps }: { steps: { label: string; value: number }[] }) {
  const top = steps[0].value;
  return (
    <ol className="flex flex-col gap-2">
      {steps.map((s, i) => (
        <li key={s.label} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3 text-[14px]">
            <span>{s.label}</span>
            <span className="tabular-nums">
              {int(s.value)}
              {i > 0 && <span className="text-muted"> · {top ? `${Math.round((s.value / top) * 100)}%` : "–"}</span>}
            </span>
          </div>
          <div className="h-5 rounded-[4px] bg-tint">
            <div className="h-full rounded-[4px] bg-olive" style={{ width: `${top ? Math.max(s.value ? 2 : 0, (s.value / top) * 100) : 0}%`, opacity: 1 - i * 0.18 }} />
          </div>
        </li>
      ))}
    </ol>
  );
}
