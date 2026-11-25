import { Suspense } from "react";
import { healthSub } from "@/components/admin/health";
import { bytes, int, Panel, Rows, Shell } from "@/components/admin/ui";
import { adminContext, serverInfo, storage } from "@/lib/admin";
import { NEEDS } from "@/lib/admin/not-connected";

/** Admin, health: the machine and the app process, storage per person, and which settings are in place. */
export default function AdminServer(props: PageProps<"/admin/health/server">) {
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

async function Page({ searchParams }: PageProps<"/admin/health/server">) {
  const { range, accounts } = await adminContext(searchParams);
  const s = storage(accounts);
  const srv = await serverInfo();
  const usedPct = s.diskFree !== null && s.diskTotal ? Math.round(((s.diskTotal - s.diskFree) / s.diskTotal) * 100) : null;
  const memPct = Math.round(((srv.systemMemoryMb.total - srv.systemMemoryMb.free) / srv.systemMemoryMb.total) * 100);
  const biggest = [...accounts].sort((a, b) => b.dbBytes - a.dbBytes);

  return (
    <Shell range={range} active="/admin/health" path="/admin/health/server" sub={healthSub("/admin/health/server")}>
      <p className="text-[13px] text-muted">Right now, whatever the date filter says.</p>
      <div className="grid gap-10 lg:grid-cols-3">
        <Panel title="App process">
          <Rows
            rows={[
              { k: "Up for", v: duration(srv.processUptimeSec) },
              { k: "Memory used by the app", v: `${int(srv.memoryMb.rss)} MB` },
              { k: "Of which JavaScript heap", v: `${int(srv.memoryMb.heapUsed)} MB` },
              { k: "Node.js", v: srv.node },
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
        <Panel title="Settings" hint="Only whether each setting is there, never its value.">
          <Rows rows={srv.config.map((c) => ({ k: c.name, v: <span className={c.ok ? "" : "text-bad"}>{c.value}</span> }))} />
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
