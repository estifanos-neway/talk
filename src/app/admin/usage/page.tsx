import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Bars, Heatmap } from "@/components/admin/charts";
import { int, NotConnected, Panel, Rows, Shell, SOURCE, Tile } from "@/components/admin/ui";
import { isAdmin, loadDashboard, parseRange, peopleStats, timeZone, usageStats } from "@/lib/admin";
import { NEEDS } from "@/lib/admin/not-connected";

/** Admin, usage: how much people speak and practise, when, where they stop, and whether Talk is helping. */
export default function AdminUsage(props: PageProps<"/admin/usage">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

async function Page({ searchParams }: PageProps<"/admin/usage">) {
  await connection(); // per request: the page reads the clock and live data
  if (!isAdmin()) notFound();
  const now = new Date();
  const range = parseRange(await searchParams, now, timeZone());
  const { accounts, multiUser, invites } = await loadDashboard();
  const active = peopleStats(accounts, range, now, multiUser, invites).didSomething.count;
  const u = usageStats(accounts, range, active);
  const totalMin = u.speechMinutes.recordings + u.speechMinutes.practice;
  const sign = (v: number | null) => (v === null ? "–" : `${v > 0 ? "+" : ""}${v}`);

  return (
    <Shell range={range} active="/admin/usage" path="/admin/usage">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Minutes of speech" value={int(totalMin)} note={`${int(u.speechMinutes.practice)} in practice`} trend={u.speechMinutes.trend} range={range} format={(v) => `${int(v)} min`} />
        <Tile label="Recordings" value={int(u.recordings.count)} note={u.perActivePerson === null ? undefined : `${u.perActivePerson.toFixed(1)} per active person`} />
        <Tile label="Practice tries" value={int(u.practiceTries)} note={`${int(u.kept)} kept`} />
        <Tile label="Steps finished" value={int(u.stepsFinished)} note={`${int(u.lessonsFinished)} lessons`} />
        <Tile label="Goals set (all time)" value={int(u.goalsSet)} note={`${int(u.peopleWithGoals)} people`} />
        <Tile label="Screens visited" needs={NEEDS.screens} />
      </div>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-10">
        <Panel title="Recordings by kind" aside={`by ${range.step}`} hint="Meetings come from the desktop app, dictation from the dictation feature, practice recordings from the practice screen.">
          <Bars
            buckets={range.buckets}
            series={Object.entries(u.recordings.trendBySource).map(([key, values]) => ({ key, label: SOURCE[key]?.label ?? key, color: SOURCE[key]?.color ?? "var(--rule)", values }))}
            format={(v) => `${int(v)} recordings`}
            empty="No recordings in this period"
          />
          <Rows
            rows={[
              ...Object.entries(u.recordings.bySource).map(([k, v]) => ({ k: SOURCE[k]?.label ?? k, v: int(v) })),
              { k: "Read-aloud retries", v: int(u.readAloud) },
              { k: "Moments practised", v: int(u.momentsPractised) },
            ]}
          />
        </Panel>

        <Panel title="When people use Talk" aside="weekday and hour" hint="Each square counts recordings and practice tries started in that hour of that weekday, over the whole period, in your time zone.">
          <Heatmap grid={u.heatmap} />
        </Panel>

        <Panel
          title="Where people stop in a chapter"
          aside="steps finished, by position"
          hint="How many times each step of a chapter was finished in this period. A big drop between two steps means people tend to stop there. Screen-by-screen visits will add where they leave without finishing."
        >
          {u.stepReach.length === 0 ? (
            <p className="text-[14px] text-muted">No chapter steps finished in this period.</p>
          ) : (
            <ol className="flex items-end gap-2" aria-label="Steps finished by position">
              {u.stepReach.map((n, i) => {
                const max = Math.max(...u.stepReach);
                return (
                  <li key={i} className="flex flex-1 flex-col items-center gap-1 text-[12px] text-muted" title={`Step ${i + 1}: finished ${n} times`}>
                    <span className="tabular-nums text-ink">{n}</span>
                    <span className="w-full rounded-t-[3px] bg-olive" style={{ height: `${max ? Math.max(4, (n / max) * 96) : 0}px` }} />
                    <span>Step {i + 1}</span>
                  </li>
                );
              })}
            </ol>
          )}
          <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
            Which screen they leave from <NotConnected needs={NEEDS.screens} />
          </p>
        </Panel>

        <Panel
          title="Is Talk helping?"
          aside="all time"
          hint="For each person: the average score (out of 100) of their recordings in their first week, compared with their recordings two weeks and four or more weeks later. Practice recordings are left out. Only people with recordings in both windows count."
        >
          <div className="grid grid-cols-3 gap-3">
            <Tile label="People measured" value={int(u.scoreChange.people)} />
            <Tile label="After 2 weeks" value={sign(u.scoreChange.after2)} note="points" tone={u.scoreChange.after2 !== null && u.scoreChange.after2 < 0 ? "bad" : undefined} />
            <Tile label="After 4+ weeks" value={sign(u.scoreChange.after4)} note="points" tone={u.scoreChange.after4 !== null && u.scoreChange.after4 < 0 ? "bad" : undefined} />
          </div>
        </Panel>
      </div>
    </Shell>
  );
}
