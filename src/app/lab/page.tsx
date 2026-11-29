import { Suspense } from "react";
import { revalidatePath } from "next/cache";
import { addGoal, chapterContent, getCurriculum, getPreferences, removeGoal, requestReplan, setPreferences, storedChapterContent } from "@/lib/curriculum/service";
import type { ChapterContent, ClipRef } from "@/lib/curriculum/content";
import type { SkillState } from "@/lib/curriculum/model";
import { AXIS_LABEL, SKILL_LIST, type Axis } from "@/lib/curriculum/skills";
import { listSessions, listUsageEvents } from "@/lib/db";
import { estimateCost } from "@/lib/pricing";
import { currentUserId } from "@/lib/current-user";

/**
 * Behind the scenes: what the curriculum sees. Not linked from the menu; it's for checking the skill model and the
 * path against your own judgement while the curriculum is being tuned.
 */
export default function LabPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Lab />
    </Suspense>
  );
}

const STATUS: Record<SkillState["status"], { label: string; className: string }> = {
  issue: { label: "Issue", className: "bg-bad-soft text-bad" },
  watch: { label: "Watching", className: "bg-warn-soft text-warn" },
  fine: { label: "Fine", className: "bg-tint text-olive" },
  too_early: { label: "Too early", className: "bg-tint text-muted" },
  no_evidence: { label: "Not seen", className: "bg-tint text-muted" },
  unmeasured: { label: "Not measured yet", className: "bg-tint text-muted" },
};

async function savePreferences(form: FormData) {
  "use server";
  const focus = form.getAll("focus").map(String) as Axis[];
  const accentOk = String(form.get("accentOk") || "")
    .split(/[\s,]+/)
    .filter(Boolean);
  const userId = await currentUserId();
  await setPreferences(userId, { ...(await getPreferences(userId)), focus, accentOk });
  revalidatePath("/lab");
}

async function prepareChapter(form: FormData) {
  "use server";
  const id = String(form.get("chapter"));
  const userId = await currentUserId();
  const { model, plan } = await getCurriculum(userId);
  const chapter = plan?.chapters.find((c) => c.id === id);
  if (chapter) await chapterContent(userId, chapter, model);
  revalidatePath("/lab");
}

async function saveGoal(form: FormData) {
  "use server";
  const text = String(form.get("goal") || "").trim();
  if (text) await addGoal(await currentUserId(), text);
  revalidatePath("/lab");
}

async function deleteGoal(form: FormData) {
  "use server";
  await removeGoal(await currentUserId(), String(form.get("id")));
  revalidatePath("/lab");
}

async function refreshPath() {
  "use server";
  await requestReplan(await currentUserId());
  revalidatePath("/lab");
}

function value(s: SkillState) {
  if (s.estimate === null) return "–";
  return s.skill.kind === "rate" ? `${(s.estimate * 100).toFixed(1)}%` : `${Math.round(s.estimate)}/100`;
}

function range(s: SkillState) {
  if (s.low === null || s.high === null) return "";
  return s.skill.kind === "rate" ? `${(s.low * 100).toFixed(1)}–${(s.high * 100).toFixed(1)}%` : `${Math.round(s.low)}–${Math.round(s.high)}`;
}

async function Lab() {
  const userId = await currentUserId();
  const { model, plan, progress, preferences } = await getCurriculum(userId);
  const axes = Object.keys(AXIS_LABEL) as Axis[];

  return (
    <div className="flex flex-col gap-12 pt-2 pb-16 lg:pt-4">
      <header className="flex flex-col gap-3">
        <h1 className="serif text-[clamp(44px,12vw,60px)] italic lg:text-[84px]">What Talk sees.</h1>
        <p className="max-w-[60ch] text-[16px] text-muted">
          The skill model and path, built from {model.recordings} recording{model.recordings === 1 ? "" : "s"}. An issue needs at least 3 minutes of speech, from any number of recordings.
        </p>
      </header>

      <section className="flex flex-col gap-4">
        <h2 className="serif text-[32px]">Top issues</h2>
        <p className="max-w-[70ch] text-[15px] text-muted">
          The three things that most get in the way of people understanding you, across all your recordings, each with examples of what you actually said. Something only counts once
          there are at least 3 minutes of speech and the evidence is clearly over the line.
        </p>
        {model.topIssues.length === 0 && <p className="text-muted">None yet. Talk needs a few more recordings before it calls anything an issue.</p>}
        <ol className="grid gap-3 lg:grid-cols-3">
          {model.topIssues.map((s) => (
            <li key={s.skill.id} className="rounded-[9px] bg-tint p-5">
              <p className="text-[13px] text-muted">{AXIS_LABEL[s.skill.axis]}</p>
              <p className="serif text-[26px] leading-tight">{s.skill.label}</p>
              <p className="mt-1 text-[14px] text-muted">{s.skill.description}</p>
              <ul className="mt-3 flex flex-col gap-1.5 text-[14px]">
                {s.examples.slice(0, 3).map((e, i) => (
                  <li key={i}>
                    “{e.text}”{e.better ? <span className="text-olive"> → {e.better}</span> : null}
                    {e.detail && !e.better ? <span className="text-muted"> ({e.detail})</span> : null}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="serif text-[32px]">Path {plan ? <span className="text-[18px] text-muted">version {plan.version}</span> : null}</h2>
          <form action={refreshPath}>
            <button className="rounded-full bg-tint px-4 py-2 text-[14px] font-medium hover:bg-tint-strong">Refresh on next visit</button>
          </form>
        </div>
        <p className="max-w-[70ch] text-[15px] text-muted">
          Your practice plan: one chapter per issue, in order. A chapter is a handful of short steps (listen, spot the problem, fix it, say it, use it in your own words, a quick
          check). The dark one is where you are; it never changes under you. The plan refreshes after every 3 new recordings, and finished skills come back later for short reviews.
        </p>
        {plan && <p className="text-[15px]">Latest change: {plan.reason}</p>}
        {!!plan?.graduated?.length && (
          <p className="text-[15px] text-olive">Mastered: {plan.graduated.map((id) => SKILL_LIST.find((s) => s.id === id)?.label ?? id).join(", ")}</p>
        )}
        <ol className="flex flex-col gap-2">
          {(plan?.chapters ?? [])
            .filter((c) => c.state !== "set_aside")
            .map((c) => {
              const skill = SKILL_LIST.find((s) => s.id === c.skill);
              const done = progress[c.id]?.done ?? [];
              return (
                <li key={c.id} className={`rounded-[9px] p-4 ${c.state === "current" ? "bg-olive text-white" : "bg-tint"}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[18px] font-medium">
                      {c.title ?? skill?.action ?? c.skill}
                      {c.review ? " (review)" : ""}
                    </p>
                    <p className="text-[13px] opacity-75">{c.state.replace("_", " ")}</p>
                  </div>
                  <p className="text-[14px] opacity-80">{c.line ?? c.reason}</p>
                  {c.state !== "done" && <ChapterExercises userId={userId} id={c.id} light={c.state === "current"} />}
                  <p className="mt-2 flex flex-wrap gap-1.5 text-[13px]">
                    {c.steps.map((st, i) => (
                      <span key={i} className={`rounded-full px-2.5 py-0.5 ${done.includes(i) ? "line-through opacity-60" : ""} ${c.state === "current" ? "bg-white/15" : "bg-paper"}`}>
                        {st.title}
                      </span>
                    ))}
                  </p>
                </li>
              );
            })}
        </ol>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="serif text-[32px]">Goals</h2>
        <ul className="flex flex-col gap-2">
          {preferences.goals.map((g) => (
            <li key={g.id} className="rounded-[9px] bg-tint p-4">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[18px] font-medium">{g.text}</p>
                <form action={deleteGoal}>
                  <input type="hidden" name="id" value={g.id} />
                  <button className="text-[13px] text-muted underline">Remove</button>
                </form>
              </div>
              <p className="mt-1 text-[14px]">
                {Object.entries(g.skills)
                  .sort((a, b) => b[1] - a[1])
                  .map(([id, w]) => `${SKILL_LIST.find((s) => s.id === id)?.label ?? id} ${"●".repeat(w)}`)
                  .join(" · ")}
              </p>
              <ul className="mt-2 list-disc pl-5 text-[14px] text-muted">
                {g.situations.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <form action={saveGoal} className="flex flex-wrap gap-2">
          <input name="goal" placeholder="What do you want to get better at?" className="min-w-[280px] flex-1 rounded-full bg-tint px-4 py-2.5 text-[15px]" />
          <button className="rounded-full bg-ink px-5 py-2.5 text-[15px] font-medium text-white">Add goal</button>
        </form>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="serif text-[32px]">Focus</h2>
        <form action={savePreferences} className="flex flex-col gap-4 rounded-[9px] bg-tint p-5">
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-2 text-[14px] text-muted">Areas to focus on (their skills count double)</legend>
            {axes.map((a) => (
              <label key={a} className="flex items-center gap-2 rounded-full bg-paper px-3 py-1.5 text-[14px]">
                <input type="checkbox" name="focus" value={a} defaultChecked={preferences.focus.includes(a)} />
                {AXIS_LABEL[a]}
              </label>
            ))}
          </fieldset>
          <label className="flex flex-col gap-1 text-[14px]">
            <span className="text-muted">Sounds that are just your accent (e.g. th, dh, r)</span>
            <input name="accentOk" defaultValue={preferences.accentOk.join(", ")} className="max-w-[340px] rounded-[6px] bg-paper px-3 py-2" />
          </label>
          <button className="self-start rounded-full bg-ink px-5 py-2.5 text-[15px] font-medium text-white">Save and refresh the path</button>
        </form>
      </section>

      <Costs />

      <section className="flex flex-col gap-6">
        <h2 className="serif text-[32px]">Every skill</h2>
        <ul className="flex max-w-[75ch] flex-col gap-1 text-[15px] text-muted">
          <li>Everything Talk tracks: about 40 skills in five areas. The top issues and the path are picked from this list.</li>
          <li>
            <b className="font-medium text-ink">Estimate</b>: how you&apos;re doing. A percentage is how often a mistake happens (lower is better); a score is out of 100 (higher is
            better).
          </li>
          <li>
            <b className="font-medium text-ink">90% range</b>: how sure Talk is. A narrow range means it&apos;s confident; a wide one means it needs more recordings.
          </li>
          <li>
            <b className="font-medium text-ink">Evidence</b>: how many recordings and days it&apos;s based on, and for mistakes, how many out of how many chances.
          </li>
          <li>
            <b className="font-medium text-ink">Trend</b>: whether your last few recordings are better or worse than usual. <b className="font-medium text-ink">Priority</b>: how
            strongly the path would work on it (only issues have one).
          </li>
        </ul>
        {axes.map((axis) => (
          <div key={axis} className="flex flex-col gap-2">
            <h3 className="text-[17px] font-medium">{AXIS_LABEL[axis]}</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-[14px]">
                <thead className="text-muted">
                  <tr>
                    <th className="py-1.5 pr-3 font-normal">Skill</th>
                    <th className="py-1.5 pr-3 font-normal">Status</th>
                    <th className="py-1.5 pr-3 font-normal">Estimate</th>
                    <th className="py-1.5 pr-3 font-normal">90% range</th>
                    <th className="py-1.5 pr-3 font-normal">Evidence</th>
                    <th className="py-1.5 pr-3 font-normal">Trend</th>
                    <th className="py-1.5 font-normal">Priority</th>
                  </tr>
                </thead>
                <tbody>
                  {model.states
                    .filter((s) => s.skill.axis === axis)
                    .map((s) => (
                      <tr key={s.skill.id} className="border-t border-rule align-top">
                        <td className="py-2 pr-3">
                          {s.skill.label}
                          <span className="block text-[12px] text-muted">{s.skill.id}</span>
                        </td>
                        <td className="py-2 pr-3">
                          <span className={`rounded-full px-2 py-0.5 text-[12px] ${STATUS[s.status].className}`}>{STATUS[s.status].label}</span>
                        </td>
                        <td className="py-2 pr-3">{value(s)}</td>
                        <td className="py-2 pr-3 text-muted">{range(s)}</td>
                        <td className="py-2 pr-3 text-muted">
                          {s.recordings ? `${s.recordings} rec., ${s.days} day${s.days === 1 ? "" : "s"}${s.skill.kind === "rate" ? `, ${Math.round(s.errors * 10) / 10}/${Math.round(s.opportunities)}` : ""}` : ""}
                        </td>
                        <td className="py-2 pr-3 text-muted">{s.trend ?? ""}</td>
                        <td className="py-2">{s.priority ? s.priority.toFixed(2) : ""}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

async function ChapterExercises({ userId, id, light }: { userId: string; id: string; light: boolean }) {
  const content = await storedChapterContent(userId, id);
  if (!content)
    return (
      <form action={prepareChapter} className="mt-3">
        <input type="hidden" name="chapter" value={id} />
        <button className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium ${light ? "bg-white text-ink" : "bg-ink text-white"}`}>Prepare exercises</button>
      </form>
    );
  return (
    <details className="mt-3 text-[14px]" open={light}>
      <summary className="cursor-pointer opacity-80">Exercises</summary>
      <dl className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-[140px_1fr]">
        {rows(content).map(([k, v], i) => (
          <div key={i} className="contents">
            <dt className="opacity-70">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

const clip = (c: ClipRef | null) => (c ? " (with your clip)" : "");

/** A readable summary of a chapter's exercises, for checking their quality. */
function rows(c: ChapterContent): [string, string][] {
  const out: [string, string][] = [["Rule", c.rule]];
  switch (c.kind) {
    case "grammar":
      out.push(["Your slip", `“${c.spot.said}”${clip(c.spot.clip)}`], ["Tap", `${c.spot.wrong} → ${c.spot.right}`], ["Options", c.spot.options.join(" / ")]);
      c.more.forEach((m) => out.push(["More", `${m.wrong} → ${m.right}`]));
      out.push(["Your way", c.transfer], ["Checkpoint", [...c.checkpoint.say.map((x) => `say “${x}”`), c.checkpoint.prompt].join("; ")]);
      break;
    case "pronunciation":
      out.push(["Your words", c.words.map((w) => w.text + clip(w.clip)).join(", ") || "none"], ["Pairs", c.pairs.map((p) => p.join("/")).join(", ") || "none"]);
      c.sentences.forEach((x) => out.push(["Sentence", x]));
      out.push(["Your way", c.transfer], ["Checkpoint", `${c.checkpoint.words.join(", ")}; “${c.checkpoint.sentence}”`]);
      break;
    case "structure":
      if (c.moment.context) out.push(["Question", c.moment.context]);
      out.push(["You said", `“${c.moment.said}”${clip(c.moment.clip)}`], ["Missing?", c.missing.join(" / ")], ["Order", c.parts.join(" | ") || "(dropped: parts didn't match)"]);
      out.push(["New question", c.transfer], ["Checkpoint", c.checkpoint]);
      break;
    case "fluency":
      out.push(["Topic", c.topic], ["Passage", c.passage || "(dropped)"], ["Checkpoint", c.checkpoint]);
      break;
    case "vocabulary":
      out.push(["You said", `“${c.spot.said}”${clip(c.spot.clip)}`], ["Options", c.spot.options.join(" / ")], ["Your way", c.transfer], ["Checkpoint", c.checkpoint]);
      break;
  }
  return out;
}

const ACTIVITY_LABEL: Record<string, string> = {
  analysis: "Analysing recordings",
  upload: "Finding voices in uploads",
  practice: "Scoring practice",
  exercises: "Making exercises",
  goals: "Understanding goals",
  voice: "Example voices",
  other: "Other",
};

/** Start times (ms) of the spending periods, counted back from the request time. */
function periods() {
  const now = new Date();
  return { day: now.getTime() - 86_400_000, week: now.getTime() - 7 * 86_400_000, month: new Date(now.getFullYear(), now.getMonth(), 1).getTime() };
}

/** Spending: every paid call since the ledger started, plus estimates for recordings analysed before it. */
async function Costs() {
  const userId = await currentUserId();
  const [events, sessions] = await Promise.all([listUsageEvents(userId), listSessions(userId, 15)]);
  const usd = (v: number) => `$${v.toFixed(v < 1 ? 3 : 2)}`;
  const sum = (since: number) => events.filter((e) => new Date(e.at).getTime() >= since).reduce((n, e) => n + e.cost, 0);
  const p = periods();
  const totals: [string, number][] = [
    ["Last 24 hours", sum(p.day)],
    ["Last 7 days", sum(p.week)],
    ["This month", sum(p.month)],
    ["Since tracking began", sum(0)],
  ];
  const byActivity = new Map<string, { cost: number; calls: number }>();
  for (const e of events) {
    const a = byActivity.get(e.activity) ?? { cost: 0, calls: 0 };
    a.cost += e.cost;
    a.calls++;
    byActivity.set(e.activity, a);
  }
  const bySession = new Map<string, number>();
  for (const e of events) if (e.sessionId) bySession.set(e.sessionId, (bySession.get(e.sessionId) ?? 0) + e.cost);
  const recordings = sessions
    .filter((s) => s.status === "done" && s.report)
    .map((s) => {
      const est = estimateCost(s.report!, s.durationSec);
      const tracked = bySession.get(s.id);
      return { s, minutes: est.minutes, cost: tracked ?? est.total, tracked: tracked !== undefined };
    });

  return (
    <section className="flex flex-col gap-4">
      <h2 className="serif text-[32px]">Cost</h2>
      <p className="max-w-[70ch] text-[15px] text-muted">
        Every paid call (AI, speech recognition, example voices) is logged with what it used. Prices are estimates from public price lists, so expect the real bill to be within about
        30%. Anything answered from a cache is free and not counted.
      </p>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {totals.map(([label, v]) => (
          <div key={label} className="rounded-[9px] bg-tint p-4">
            <dt className="text-[13px] text-muted">{label}</dt>
            <dd className="serif text-[30px]">{usd(v)}</dd>
          </div>
        ))}
      </dl>
      {byActivity.size > 0 && (
        <table className="w-full max-w-[560px] text-left text-[14px]">
          <tbody>
            {[...byActivity.entries()]
              .sort((a, b) => b[1].cost - a[1].cost)
              .map(([activity, a]) => (
                <tr key={activity} className="border-t border-rule">
                  <td className="py-2 pr-3">{ACTIVITY_LABEL[activity] ?? activity}</td>
                  <td className="py-2 pr-3 text-muted">
                    {a.calls} call{a.calls === 1 ? "" : "s"}
                  </td>
                  <td className="py-2 text-right">{usd(a.cost)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      )}
      {recordings.length > 0 && (
        <>
          <h3 className="mt-2 text-[17px] font-medium">Recent recordings</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-[14px]">
              <thead className="text-muted">
                <tr>
                  <th className="py-1.5 pr-3 font-normal">Recording</th>
                  <th className="py-1.5 pr-3 font-normal">Length</th>
                  <th className="py-1.5 pr-3 font-normal">Cost</th>
                  <th className="py-1.5 font-normal">Per hour</th>
                </tr>
              </thead>
              <tbody>
                {recordings.map(({ s, minutes, cost, tracked }) => (
                  <tr key={s.id} className="border-t border-rule">
                    <td className="py-2 pr-3">
                      {s.topic ?? s.source} <span className="text-muted">{s.createdAt.slice(0, 10)}</span>
                    </td>
                    <td className="py-2 pr-3">{minutes.toFixed(1)} min</td>
                    <td className="py-2 pr-3">
                      {usd(cost)} {tracked ? "" : <span className="text-muted">(estimated, before tracking)</span>}
                    </td>
                    {/* Short recordings are mostly the coach's fixed cost, so per-hour figures only mean something for longer ones. */}
                    <td className="py-2 text-muted">{minutes >= 5 ? usd((cost / minutes) * 60) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
