import { Suspense } from "react";
import { Checks, healthSub, type Check } from "@/components/dash/health";
import { TrendChart } from "@/components/dash/trend-chart";
import { ago, bytes, int, Panel, Shell, Tile } from "@/components/dash/ui";
import { adminContext, AZURE_FREE_MINUTES, costStats, healthStats, checkSite, rangeQuery, serverInfo, storage, STUCK_AFTER_MIN } from "@/lib/dash";
import { NEEDS } from "@/lib/dash/not-connected";

/** Admin, health overview: a status board of everything that can break, and analysis jobs over time. */
export default function AdminHealth(props: PageProps<"/health">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

function duration(sec: number) {
  if (sec < 3600) return `${Math.round(sec / 60)} min`;
  if (sec < 172_800) return `${Math.round(sec / 3600)} h`;
  return `${Math.round(sec / 86_400)} days`;
}

async function Page({ searchParams }: PageProps<"/health">) {
  const { range, now, accounts, labels } = await adminContext(searchParams);
  const q = rangeQuery(range);
  const h = healthStats(accounts, range, now);
  const s = storage(accounts);
  const [srv, site] = await Promise.all([serverInfo(), checkSite()]);
  const c = costStats(accounts, range, now, 0, 0);
  const diskPct = s.diskFree !== null && s.diskTotal ? Math.round((s.diskFree / s.diskTotal) * 100) : null;
  const missing = srv.site?.filter((x) => !x.ok) ?? [];

  const checks: Check[] = [
    {
      name: "Recording analysis",
      state: h.successRate === null ? "ok" : h.successRate >= 95 ? "ok" : h.successRate >= 80 ? "warn" : "bad",
      value: h.successRate === null ? "no recordings" : `${h.successRate}% of ${int(h.analysed + h.failed)}`,
      detail: "Share of recordings in this period that finished analysis. Below 95% needs a look.",
      href: `/health/jobs?${q}`,
    },
    {
      name: "Stuck jobs",
      state: h.stuck.length ? "bad" : "ok",
      value: int(h.stuck.length),
      detail: `Recordings still processing after ${STUCK_AFTER_MIN} minutes, usually from a restart mid-analysis.`,
      href: `/health/jobs?${q}&status=processing`,
    },
    {
      name: "Last successful analysis",
      state: h.lastSuccess && now.getTime() - new Date(h.lastSuccess).getTime() < 3 * 86_400_000 ? "ok" : "warn",
      value: ago(h.lastSuccess, now),
      detail: "When a recording last finished analysis, across everyone.",
    },
    {
      name: "Main site",
      state: site.state,
      value: site.state === "off" ? "–" : site.status ? `${site.status} in ${int(site.ms ?? 0)} ms` : "no answer",
      detail: site.state === "off" ? "Set TALK_SITE_URL so the dashboard can check the site answers." : site.error ?? "The site's sign-in page answering, timed just now.",
      needs: site.state === "off" ? "Needs TALK_SITE_URL set for the dashboard." : undefined,
    },
    {
      name: "Paid services",
      state: !srv.site ? "warn" : missing.some((m) => m.name.includes("key")) ? "bad" : missing.length ? "warn" : "ok",
      value: !srv.site ? "can't see" : missing.length ? `${missing.length} setting${missing.length === 1 ? "" : "s"} to check` : "keys set",
      detail: srv.site ? "Whether the site has its OpenAI and Azure keys and sign-in password." : "Set TALK_SITE_ENV_FILE to the site's .env.local so the dashboard can see which settings are present.",
      href: `/health/server?${q}`,
    },
    {
      name: "Azure free minutes",
      state: c.month.azureMinutes >= AZURE_FREE_MINUTES ? "bad" : c.month.azureMinutes >= AZURE_FREE_MINUTES * 0.8 ? "warn" : "ok",
      value: `${int(c.month.azureMinutes)} of ${AZURE_FREE_MINUTES}`,
      detail: "Speech minutes used this month against the free tier. Past it, Azure bills by the hour.",
      href: `/cost?${q}`,
    },
    {
      name: "Disk space",
      state: diskPct === null ? "warn" : diskPct < 10 ? "bad" : diskPct < 20 ? "warn" : "ok",
      value: s.diskFree === null ? "unknown" : `${bytes(s.diskFree)} free (${diskPct}%)`,
      detail: "Free space where Talk keeps its data. Audio and caches grow with use.",
      href: `/health/server?${q}`,
    },
    {
      name: "Desktop apps",
      state: h.desktopTotal && !h.desktopRecent ? "warn" : "ok",
      value: `${int(h.desktopRecent)} of ${int(h.desktopTotal)} checked in (24 h)`,
      detail: "Desktop apps that reached the server in the last day.",
      href: `/health/desktop?${q}`,
    },
    { name: "Dashboard process", state: "ok", value: `up ${duration(srv.processUptimeSec)}`, detail: "Time since this dashboard last started. The site runs separately.", href: `/health/server?${q}` },
    { name: "Server errors", state: "off", value: "–", detail: NEEDS.serverErrors, needs: NEEDS.serverErrors },
    { name: "Uptime", state: "off", value: "–", detail: NEEDS.uptime, needs: NEEDS.uptime },
    { name: "Backups", state: "off", value: "–", detail: NEEDS.backups, needs: NEEDS.backups },
    { name: "Alerts", state: "off", value: "–", detail: NEEDS.alerts, needs: NEEDS.alerts },
  ];
  const bad = checks.filter((x) => x.state === "bad").length;
  const warn = checks.filter((x) => x.state === "warn").length;

  return (
    <Shell range={range} active="/health" path="/health" sub={healthSub("/health")}>
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Status" value={bad ? "Problem" : warn ? "Check" : "OK"} tone={bad ? "bad" : warn ? undefined : "good"} note={`${bad} problems, ${warn} to check`} />
        <Tile label="Analysed" value={int(h.analysed)} />
        <Tile label="Failed" value={int(h.failed)} tone={h.failed ? "bad" : undefined} href={`/health/errors?${q}`} />
        <Tile label="Stuck right now" value={int(h.stuck.length)} tone={h.stuck.length ? "bad" : undefined} href={`/health/jobs?${q}&status=processing`} />
        <Tile label="Average analysis time" needs={NEEDS.processingTime} />
        <Tile label="Server errors" needs={NEEDS.serverErrors} />
      </div>

      <Panel title="Status board" aside="right now">
        <Checks checks={checks} />
      </Panel>

      <Panel title="Analysis jobs" aside={`per ${range.step}`} hint="Every recording goes through analysis once. Finished ones succeeded; failed ones show their error under Errors and logs.">
        <TrendChart
          labels={labels}
          series={[
            { key: "ok", label: "Finished", color: "var(--good)", values: h.trend.ok },
            { key: "failed", label: "Failed", color: "var(--bad)", values: h.trend.failed },
          ]}
          stacked
          height={200}
          empty="No recordings in this period"
        />
      </Panel>
    </Shell>
  );
}
