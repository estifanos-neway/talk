import { Suspense } from "react";
import { Heatmap } from "@/components/admin/charts";
import { TrendChart } from "@/components/admin/trend-chart";
import { int, NotConnected, Panel, Shell, SOURCE, Tile } from "@/components/admin/ui";
import { adminContext, peopleStats, usageStats } from "@/lib/admin";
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
  const { range, now, accounts, multiUser, invites, labels } = await adminContext(searchParams);
  const active = peopleStats(accounts, range, now, multiUser, invites).didSomething.count;
  const u = usageStats(accounts, range, active);
  const totalMin = u.speechMinutes.recordings + u.speechMinutes.practice;
  const sign = (v: number | null) => (v === null ? "–" : `${v > 0 ? "+" : ""}${v}`);
  const sources = ["meeting", "dictation", "practice", ...Object.keys(u.recordings.trendBySource).filter((k) => !SOURCE[k])];

  return (
    <Shell range={range} active="/admin/usage" path="/admin/usage">
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Minutes of speech" value={int(totalMin)} note={`${int(u.speechMinutes.practice)} in practice`} />
        <Tile label="Recordings" value={int(u.recordings.count)} note={u.perActivePerson === null ? undefined : `${u.perActivePerson.toFixed(1)} per person`} />
        <Tile label="Practice tries" value={int(u.practiceTries)} note={`${int(u.kept)} kept`} />
        <Tile label="Steps finished" value={int(u.stepsFinished)} />
        <Tile label="Goals set (all time)" value={int(u.goalsSet)} note={`by ${int(u.peopleWithGoals)} people`} />
        <Tile label="Screens visited" needs={NEEDS.screens} />
      </div>

      <Panel
        title="What people did"
        aside={`per ${range.step}`}
        hint="Meetings come from the desktop app, dictation from the dictation feature, practice recordings from the practice screen. Practice tries are scored attempts at chapter steps; read-aloud retries are re-recordings of a sentence. The number next to each name is its total for the period."
      >
        <TrendChart
          labels={labels}
          series={[
            ...sources.map((k) => ({ key: k, label: SOURCE[k]?.label ?? k, color: SOURCE[k]?.color ?? "var(--rule)", values: u.recordings.trendBySource[k] ?? [] })),
            { key: "tries", label: "Practice tries", color: "var(--warn)", values: u.trends.attempts },
            { key: "drills", label: "Read-aloud retries", color: "#c9a56a", values: u.trends.drills },
            { key: "steps", label: "Steps finished", color: "#6f8fa6", values: u.trends.steps },
            { key: "lessons", label: "Lessons finished", color: "#9c7aa0", values: u.trends.lessons },
          ]}
          height={260}
        />
      </Panel>

      <div className="grid gap-10 lg:grid-cols-2">
        <Panel title="Minutes of speech" aside={`per ${range.step}`} hint="Recordings count their full length; practice counts the length of each scored try.">
          <TrendChart labels={labels} unit="minutes" series={[{ key: "min", label: "Minutes of speech", color: "var(--olive)", values: u.speechMinutes.trend }]} height={200} />
        </Panel>

        <Panel title="When people use Talk" aside="weekday and hour" hint="Each square counts recordings and practice tries started in that hour of that weekday, over the whole period, in your time zone.">
          <Heatmap grid={u.heatmap} />
        </Panel>

        <Panel
          title="Where people stop in a chapter"
          aside="times each step was finished"
          hint="How many times each step of a chapter was finished in this period. A big drop between two steps means people tend to stop there."
        >
          {u.stepReach.length === 0 ? (
            <p className="text-[14px] text-muted">No chapter steps finished in this period.</p>
          ) : (
            <ol className="flex h-[150px] items-end gap-2" aria-label="Steps finished by position">
              {u.stepReach.map((n, i) => {
                const max = Math.max(...u.stepReach);
                return (
                  <li key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1 text-[12px] text-muted" title={`Step ${i + 1}: finished ${n} times`}>
                    <span className="text-[13px] text-ink tabular-nums">{n}</span>
                    <span className="w-full bg-olive" style={{ height: `${max ? Math.max(2, (n / max) * 100) : 0}px` }} />
                    <span>Step {i + 1}</span>
                  </li>
                );
              })}
            </ol>
          )}
          <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
            Which screen people leave from <NotConnected needs={NEEDS.screens} />
          </p>
        </Panel>

        <Panel
          title="Is Talk helping?"
          aside="all time"
          hint="For each person: the average score (out of 100) of their recordings in their first week, compared with their recordings two weeks and four or more weeks later. Practice recordings are left out. Only people with recordings in both windows count."
        >
          <div className="grid grid-cols-3 gap-x-6">
            <Tile label="People measured" value={int(u.scoreChange.people)} />
            <Tile label="After 2 weeks" value={sign(u.scoreChange.after2)} note="points" tone={u.scoreChange.after2 !== null && u.scoreChange.after2 < 0 ? "bad" : undefined} />
            <Tile label="After 4+ weeks" value={sign(u.scoreChange.after4)} note="points" tone={u.scoreChange.after4 !== null && u.scoreChange.after4 < 0 ? "bad" : undefined} />
          </div>
        </Panel>
      </div>
    </Shell>
  );
}
