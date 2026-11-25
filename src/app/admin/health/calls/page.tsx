import { Suspense } from "react";
import Link from "next/link";
import { healthSub } from "@/components/admin/health";
import { TrendChart } from "@/components/admin/trend-chart";
import { ACTIVITY, int, Panel, SERVICE, Shell, usdFine, when } from "@/components/admin/ui";
import { adminContext, costStats, rangeQuery, timeZone } from "@/lib/admin";

/** Admin, health: the log of every paid call (AI, speech, voices) in the period, filterable by service. */
export default function AdminCalls(props: PageProps<"/admin/health/calls">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

const LIMIT = 300;

function units(u: Record<string, number>) {
  const parts: string[] = [];
  if (u.seconds) parts.push(`${Math.round(u.seconds)}s audio`);
  if (u.chars) parts.push(`${int(u.chars)} chars`);
  if (u.input) parts.push(`${int(u.input)} in`);
  if (u.output) parts.push(`${int(u.output)} out`);
  if (u.cached) parts.push(`${int(u.cached)} cached`);
  return parts.join(", ") || "–";
}

async function Page({ searchParams }: PageProps<"/admin/health/calls">) {
  const { params, range, now, accounts, labels } = await adminContext(searchParams);
  const tz = timeZone();
  const q = rangeQuery(range);
  const service = (Array.isArray(params.service) ? params.service[0] : params.service) ?? "";
  const c = costStats(accounts, range, now, 0, 0);
  const from = range.from.getTime();
  const to = range.to.getTime();
  const all = accounts
    .flatMap((a) => a.usage.map((u) => ({ u, a })))
    .filter(({ u }) => {
      const t = new Date(u.at).getTime();
      return t >= from && t < to;
    })
    .sort((x, y) => y.u.at.localeCompare(x.u.at));
  const rows = service ? all.filter(({ u }) => u.service === service) : all;

  return (
    <Shell range={range} active="/admin/health" path="/admin/health/calls" sub={healthSub("/admin/health/calls")}>
      <Panel title="Calls to paid services" aside={`calls per ${range.step}`} hint="Every request Talk made to OpenAI or Azure that cost money. Answers from the cache aren't calls and aren't listed.">
        <TrendChart
          labels={labels}
          stacked
          series={Object.entries(c.callsByService).map(([key, values]) => ({ key, label: SERVICE[key]?.label ?? key, color: SERVICE[key]?.color ?? "var(--rule)", values }))}
          height={200}
          empty="No paid calls in this period"
        />
      </Panel>
      <div className="flex flex-wrap items-center gap-1 text-[14px]">
        <Link href={`/admin/health/calls?${q}`} className={`border px-3 py-1 ${!service ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}>
          All ({int(all.length)})
        </Link>
        {c.byService.map((s) => (
          <Link key={s.key} href={`/admin/health/calls?${q}&service=${s.key}`} className={`border px-3 py-1 ${service === s.key ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}>
            {SERVICE[s.key]?.label ?? s.key} ({int(s.calls)})
          </Link>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-[13px]">
          <thead className="border-b border-ink text-muted">
            <tr>
              <th className="py-1.5 pr-3 font-normal">Time</th>
              <th className="py-1.5 pr-3 font-normal">Person</th>
              <th className="py-1.5 pr-3 font-normal">Service</th>
              <th className="py-1.5 pr-3 font-normal">For</th>
              <th className="py-1.5 pr-3 font-normal">Used</th>
              <th className="py-1.5 text-right font-normal">Cost</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {rows.slice(0, LIMIT).map(({ u, a }, i) => (
              <tr key={i} className="border-b border-line">
                <td className="py-1.5 pr-3 whitespace-nowrap">{when(u.at, tz)}</td>
                <td className="max-w-[200px] truncate py-1.5 pr-3 font-sans">
                  <Link href={`/admin/people/${encodeURIComponent(a.id)}?${q}`} className="hover:underline">
                    {a.email}
                  </Link>
                </td>
                <td className="py-1.5 pr-3 font-sans">{SERVICE[u.service]?.label ?? u.service}</td>
                <td className="py-1.5 pr-3 font-sans">
                  {ACTIVITY[u.activity] ?? u.activity}
                  {u.purpose ? <span className="text-muted"> ({u.purpose})</span> : null}
                </td>
                <td className="py-1.5 pr-3">{units(u.units)}</td>
                <td className="py-1.5 text-right">{usdFine(u.cost)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center font-sans text-muted">
                  No paid calls in this period.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {rows.length > LIMIT && <p className="text-[13px] text-muted">Showing the latest {LIMIT} of {int(rows.length)}. Narrow the date range to see older ones.</p>}
    </Shell>
  );
}
