import { Suspense } from "react";
import { healthSub } from "@/components/dash/health";
import { ago, bytes, int, NotConnected, Panel, Rows, Shell, when } from "@/components/dash/ui";
import { adminContext, checkSite, serverInfo, serverState, siteUrl, storage, timeZone } from "@/lib/dash";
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
  const { range, now, accounts, database } = await adminContext(searchParams);
  const tz = timeZone();
  const s = storage(database);
  const state = serverState();
  const health = state.health;
  const checkAge = health ? (now.getTime() - new Date(health.checkedAt).getTime()) / 1000 : null;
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
              { k: "Database up since", v: database.startedAt ? `${when(database.startedAt, tz)} (${ago(database.startedAt, now)})` : "–" },
              { k: "PostgreSQL", v: database.version },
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
        <Panel title="Site settings" hint="Only whether each setting is there, never its value. Read from the file in TALK_SITE_ENV_FILE, when set.">
          {srv.site ? (
            <Rows rows={srv.site.map((c) => ({ k: c.name, v: <span className={c.ok ? "" : "text-bad"}>{c.value}</span> }))} />
          ) : (
            <p className="text-[14px] text-muted">The dashboard doesn&apos;t get the site&apos;s keys. To see which settings are present, set TALK_SITE_ENV_FILE to a file of the setting names.</p>
          )}
        </Panel>
        <Panel title="Dashboard settings" hint="Only whether each setting is there, never its value.">
          <Rows rows={srv.dashboard.map((c) => ({ k: c.name, v: <span className={c.ok ? "" : "text-bad"}>{c.value}</span> }))} />
        </Panel>
      </div>

      <div className="grid gap-10 lg:grid-cols-2">
        <Panel title="Server check" hint="The server checks itself every minute (containers, memory, disk, backups, the site's health page) and leaves the result where this dashboard can read it.">
          {health ? (
            <Rows
              rows={[
                { k: "Status", v: <span className={health.status === "ok" ? "text-good" : "text-bad"}>{health.status === "ok" ? "All fine" : "Failing"}</span> },
                { k: "Checked", v: <span className={checkAge !== null && checkAge > 300 ? "text-bad" : ""}>{ago(health.checkedAt, now)}</span> },
                { k: "Memory available", v: `${int(health.memAvailableMb)} MB` },
                { k: "Swap in use", v: `${int(health.swapUsedMb)} MB` },
                { k: "Disk in use", v: `${health.diskUsedPct}%` },
                ...health.problems.map((p) => ({ k: "Problem", v: <span className="text-bad">{p}</span> })),
              ]}
            />
          ) : (
            <p className="flex flex-wrap items-center gap-2 text-[14px] text-muted">
              {state.connected ? "The server check hasn't written a result yet." : "Not mounted here."} <NotConnected needs={NEEDS.serverState} />
            </p>
          )}
        </Panel>
        <Panel title="Storage and backups" hint="The database holds everyone's rows; audio lives in the S3 store. Backups run every night: the database with pgBackRest, files with restic.">
          <Rows
            rows={[
              { k: "Database", v: bytes(s.database) },
              ...(s.dataDir !== null ? [{ k: "Data folder", v: bytes(s.dataDir) }] : []),
              { k: "Disk free", v: s.diskFree === null ? "–" : bytes(s.diskFree) },
              backupRow("Last database backup", state.backups.db, state.connected, now, tz),
              backupRow("Last file backup", state.backups.files, state.connected, now, tz),
            ]}
          />
        </Panel>
      </div>

      <div className="grid gap-10 lg:grid-cols-2">
        <Panel title="Database size per person" aside="largest first" hint="Roughly how much room each person's recordings, practice and path take in the database.">
          <Rows rows={biggest.slice(0, 10).map((a) => ({ k: a.email, v: bytes(a.dbBytes) }))} />
        </Panel>
      </div>
    </Shell>
  );
}

/** A backup row: when it last succeeded, red after 26 hours (the server check's limit). */
function backupRow(k: string, at: string | null, connected: boolean, now: Date, tz: string) {
  if (!connected) return { k, v: "", needs: NEEDS.serverState };
  if (!at) return { k, v: <span className="text-warn">none yet</span> };
  const old = now.getTime() - new Date(at).getTime() > 26 * 3_600_000;
  return { k, v: <span className={old ? "text-bad" : ""} title={when(at, tz)}>{ago(at, now)}</span> };
}
