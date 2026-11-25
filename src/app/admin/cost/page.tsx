import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Bars, Breakdown } from "@/components/admin/charts";
import { ACTIVITY, ago, int, Panel, Rows, SERVICE, Shell, Tile, usd, usdFine } from "@/components/admin/ui";
import { AZURE_FREE_MINUTES, costStats, isAdmin, loadDashboard, parseRange, peopleStats, rangeQuery, timeZone, usageStats } from "@/lib/admin";
import { NEEDS } from "@/lib/admin/not-connected";

/** Admin, cost: what Talk spent in the period, split by service, by activity and by person, plus this month's budget. */
export default function AdminCost(props: PageProps<"/admin/cost">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

/** The plan's target cost per speaking minute (docs/monetization-plan.md): Pro is $9.99 for 150 minutes. */
const TARGET_PER_MINUTE = 0.045;

async function Page({ searchParams }: PageProps<"/admin/cost">) {
  await connection(); // per request: the page reads the clock and live data
  if (!isAdmin()) notFound();
  const now = new Date();
  const range = parseRange(await searchParams, now, timeZone());
  const { accounts, multiUser, invites } = await loadDashboard();
  const active = peopleStats(accounts, range, now, multiUser, invites).didSomething.count;
  const u = usageStats(accounts, range, active);
  const c = costStats(accounts, range, now, u.speechMinutes.recordings + u.speechMinutes.practice, active);
  const azurePct = Math.min(100, (c.month.azureMinutes / AZURE_FREE_MINUTES) * 100);
  const q = rangeQuery(range);

  return (
    <Shell range={range} active="/admin/cost" path="/admin/cost">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile
          label="Spent in this period"
          value={usd(c.total)}
          note="estimated"
          trend={range.buckets.map((_, i) => Object.values(c.trendByService).reduce((n, v) => n + v[i], 0))}
          range={range}
          format={usdFine}
        />
        <Tile
          label="Per speaking minute"
          value={c.perSpeakingMinute === null ? "–" : usdFine(c.perSpeakingMinute)}
          note={`target ${usdFine(TARGET_PER_MINUTE)}`}
          tone={c.perSpeakingMinute !== null && c.perSpeakingMinute > TARGET_PER_MINUTE ? "bad" : c.perSpeakingMinute !== null ? "good" : undefined}
        />
        <Tile label="Per active person" value={c.perActivePerson === null ? "–" : usd(c.perActivePerson)} />
        <Tile label="Per analysed recording" value={c.perRecording === null ? "–" : usdFine(c.perRecording)} />
        <Tile label={`${c.month.label} so far`} value={usd(c.month.spent)} note={`on track for ${usd(c.month.forecast)}`} />
        <Tile label="Revenue and margin" needs={NEEDS.revenue} />
      </div>

      <Panel
        title="Spending over time"
        aside={`by ${range.step}, split by service`}
        hint="Every paid call (AI, speech recognition, example voices) is logged with what it used and priced from public price lists, so the real bill should be within about 30%. Answers from the cache are free and not counted."
      >
        <Bars
          buckets={range.buckets}
          series={Object.entries(c.trendByService).map(([key, values]) => ({ key, label: SERVICE[key]?.label ?? key, color: SERVICE[key]?.color ?? "var(--rule)", values }))}
          format={usdFine}
          empty="No paid calls in this period"
          height={120}
        />
      </Panel>

      <div className="grid gap-8 lg:grid-cols-3 lg:gap-10">
        <Panel title="By service">
          <Breakdown
            rows={c.byService.map((s) => ({ key: s.key, label: SERVICE[s.key]?.label ?? s.key, value: s.cost, note: `${int(s.calls)} calls`, color: SERVICE[s.key]?.color }))}
            format={usd}
          />
        </Panel>
        <Panel title="By what it was for">
          <Breakdown rows={c.byActivity.map((s) => ({ key: s.key, label: ACTIVITY[s.key] ?? s.key, value: s.cost, note: `${int(s.calls)} calls` }))} format={usd} color="var(--ink)" />
        </Panel>
        <Panel title="By person" aside={c.byPerson.length > 8 ? "top 8" : undefined}>
          <Breakdown rows={c.byPerson.slice(0, 8).map((p) => ({ key: p.id, label: p.email, value: p.cost }))} format={usd} color="var(--warn)" />
          {c.byPerson.length > 0 && (
            <Link href={`/admin/people?${q}&sort=cost`} className="text-[14px] text-muted underline underline-offset-4">
              Everyone, by cost
            </Link>
          )}
        </Panel>
      </div>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-10">
        <Panel title="This month's budget" aside={c.month.label} hint="Always the current calendar month, whatever the filter says. The forecast assumes the rest of the month goes like the days so far.">
          <Rows
            rows={[
              { k: "Spent so far", v: usd(c.month.spent) },
              { k: "On track for", v: usd(c.month.forecast) },
              { k: "Free and paid plans", v: "", needs: NEEDS.plans },
            ]}
          />
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between text-[14px]">
              <span>Azure free minutes used</span>
              <span className={azurePct >= 80 ? "text-bad" : "text-muted"}>
                {int(c.month.azureMinutes)} of {AZURE_FREE_MINUTES}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-tint" role="progressbar" aria-valuenow={Math.round(azurePct)} aria-valuemin={0} aria-valuemax={100}>
              <div className={`h-full rounded-full ${azurePct >= 80 ? "bg-bad" : "bg-olive"}`} style={{ width: `${azurePct}%` }} />
            </div>
          </div>
        </Panel>
        <Panel title="Most expensive calls" aside="in this period">
          {c.topCalls.length === 0 ? (
            <p className="text-[14px] text-muted">No paid calls in this period.</p>
          ) : (
            <ul className="flex flex-col text-[14px]">
              {c.topCalls.map((x, i) => (
                <li key={i} className="flex items-baseline justify-between gap-3 border-t border-line py-1.5 first:border-t-0">
                  <span className="min-w-0">
                    {SERVICE[x.service]?.label ?? x.service}, {(ACTIVITY[x.activity] ?? x.activity).toLowerCase()}
                    <span className="block truncate text-[12px] text-muted">
                      {x.email}
                      {x.purpose ? `, ${x.purpose}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    {usdFine(x.cost)}
                    <span className="block text-[12px] text-muted">{ago(x.at, now)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </Shell>
  );
}
