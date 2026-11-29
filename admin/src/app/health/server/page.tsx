import { Suspense } from "react";
import { healthSub } from "@/components/dash/health";
import { bytes, int, Panel, Rows, Shell } from "@/components/dash/ui";
import { adminContext, checkSite, serverInfo, siteUrl, storage } from "@/lib/dash";
import { NEEDS } from "@/lib/dash/not-connected";

/** Admin, health: the machine, the main site and this dashboard, storage per person, and which settings are in place. */
export default function AdminServer(props: PageProps<"/health/server">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

function duration(sec: number) {
  const d = Math.floor(sec / 86_400);
  const h = Math.floor((sec % 86_400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
}

async function Page({ searchParams }: PageProps<"/health/server">) {
  const { range, accounts } = await adminContext(searchParams);
  const s = storage(accounts);
  const [srv, site] = await Promise.all([serverInfo(), checkSite()]);
  const usedPct = s.diskFree !== null && s.diskTotal ? Math.round(((s.diskTotal - s.diskFree) / s.diskTotal) * 100) : null;
  const memPct = Math.round(((srv.systemMemoryMb.total - srv.systemMemoryMb.free) / srv.systemMemoryMb.total) * 100);
  const biggest = [...accounts].sort((a, b) => b.dbBytes - a.dbBytes);

  return (
    <Shell range={range} active="/health" path="/health/server" sub={healthSub("/health/server")}>
      <p className="text-[13px] text-muted">Right now, whatever the date filter says.</p>
      <div className="grid gap-10 lg:grid-cols-3">
        <Panel title="Main site" hint="The site is a separate app. This times its sign-in page and reads which of its settings are present.">
          <Rows
            rows={[
              {
                k: "Answers",
                v:
                  site.state === "off" ? "" : site.status ? <span className={site.state === "bad" ? "text-bad" : ""}>{`${site.status} in ${int(site.ms ?? 0)} ms`}</span> : <span className="text-bad">{site.error ?? "no answer"}</span>,
                needs: site.state === "off" ? "Needs TALK_SITE_URL set for the dashboard." : undefined,
              },
              { k: "Address", v: siteUrl() ?? "not set" },
              { k: "Up since", v: "", needs: NEEDS.uptime },
            ]}
          />
        </Panel>
        <Panel title="Machine" hint="Load is the average number of processes waiting for the CPU over 1, 5 and 15 minutes; above the number of CPUs means the server is busier than it can keep up with.">
          <Rows
            rows={[
              { k: "System", v: srv.platform },
              { k: "CPUs", v: int(srv.cpus) },
              { k: "Load (1, 5, 15 min)", v: srv.load.join(", ") },
              { k: "Memory in use", v: `${memPct}% of ${int(srv.systemMemoryMb.total / 1024)} GB` },
              { k: "Disk in use", v: usedPct === null ? "–" : `${usedPct}% of ${bytes(s.diskTotal ?? 0)}` },
            ]}
          />
          {usedPct !== null && (
            <div className="h-2 bg-tint">
              <div className={`h-full ${usedPct > 90 ? "bg-bad" : usedPct > 80 ? "bg-warn" : "bg-olive"}`} style={{ width: `${usedPct}%` }} />
            </div>
          )}
        </Panel>
        <Panel title="This dashboard">
          <Rows
            rows={[
              { k: "Up for", v: duration(srv.processUptimeSec) },
              { k: "Memory", v: `${int(srv.memoryMb.rss)} MB (heap ${int(srv.memoryMb.heapUsed)} MB)` },
              { k: "Node.js", v: srv.node },
            ]}
          />
        </Panel>
      </div>

      <div className="grid gap-10 lg:grid-cols-2">
        <Panel title="Site settings" hint="Only whether each setting is there, never its value. Read from the file in TALK_SITE_ENV_FILE.">
          {srv.site ? (
            <Rows rows={srv.site.map((c) => ({ k: c.name, v: <span className={c.ok ? "" : "text-bad"}>{c.value}</span> }))} />
          ) : (
            <p className="text-[14px] text-muted">Set TALK_SITE_ENV_FILE to the site&apos;s .env.local to see which settings it has.</p>
          )}
        </Panel>
        <Panel title="Dashboard settings" hint="Only whether each setting is there, never its value.">
          <Rows rows={srv.dashboard.map((c) => ({ k: c.name, v: <span className={c.ok ? "" : "text-bad"}>{c.value}</span> }))} />
        </Panel>
      </div>

      <div className="grid gap-10 lg:grid-cols-2">
        <Panel title="Storage" hint="Databases are every account's talk.db. All data adds audio clips, the analysis cache and the voice model.">
          <Rows
            rows={[
              { k: "All databases", v: bytes(s.databases) },
              { k: "All data", v: bytes(s.dataDir) },
              { k: "Disk free", v: s.diskFree === null ? "–" : bytes(s.diskFree) },
              { k: "Last backup", v: "", needs: NEEDS.backups },
            ]}
          />
        </Panel>
        <Panel title="Database size per person" aside="largest first">
          <Rows rows={biggest.slice(0, 10).map((a) => ({ k: a.email, v: bytes(a.dbBytes) }))} />
        </Panel>
      </div>
    </Shell>
  );
}
