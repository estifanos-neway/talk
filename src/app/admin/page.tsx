import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminBars } from "@/components/admin-bars";
import { AZURE_FREE_MINUTES, isAdmin, loadAdmin, STUCK_AFTER_MIN, type AdminPage } from "@/lib/admin";

/**
 * Admin: how Talk is running, on one screen. Spending, activity, problems and users, read straight from the
 * database (read-only). Not in the menu; linked from /lab. See src/lib/admin for who may open it.
 */
export default function AdminRoute() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Admin />
    </Suspense>
  );
}

const SERVICE: Record<string, { label: string; color: string }> = {
  llm: { label: "AI model", color: "var(--ink)" },
  "azure-pronunciation": { label: "Azure pronunciation", color: "var(--olive)" },
  "azure-transcribe": { label: "Azure transcription", color: "#a5a98a" },
  "openai-transcribe": { label: "OpenAI transcription", color: "var(--warn)" },
  "openai-tts": { label: "Example voices", color: "#c9a56a" },
};

const ACTIVITY: Record<string, string> = {
  analysis: "Analysing recordings",
  upload: "Finding voices in uploads",
  practice: "Scoring practice",
  exercises: "Making exercises",
  goals: "Understanding goals",
  voice: "Example voices",
  other: "Other",
};

const SOURCE: Record<string, { label: string; color: string }> = {
  meeting: { label: "Meetings", color: "var(--ink)" },
  dictation: { label: "Dictation", color: "var(--olive)" },
  practice: { label: "Practice", color: "#a5a98a" },
};

const usd = (v: number) => (v === 0 ? "$0" : v < 0.01 ? "<$0.01" : `$${v.toFixed(v < 10 ? 2 : 0)}`);
const usdFine = (v: number) => (v === 0 ? "$0" : `$${v.toFixed(v < 1 ? 3 : 2)}`);

function ago(at: string | null, now: string): string {
  if (!at) return "never";
  const min = Math.round((new Date(now).getTime() - new Date(at).getTime()) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

function bytes(n: number) {
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function Admin() {
  // Today everyone signed in is the owner; with accounts, pass the signed-in user's email here.
  if (!isAdmin()) notFound();
  const data = await loadAdmin();

  return (
    <div className="flex flex-col gap-8 pt-2 pb-16 lg:gap-9">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="flex flex-col gap-1">
          <h1 className="serif text-[clamp(40px,11vw,56px)] leading-none italic lg:text-[52px]">How Talk is running.</h1>
          <p className="text-[15px] text-muted">
            {data ? `Spending, use and problems, read live from the database. Days are UTC.` : "No database yet: nothing has been recorded."}
          </p>
        </div>
        <Link href="/lab" className="text-[14px] text-muted underline underline-offset-4 hover:text-ink">
          What Talk sees (skills and path)
        </Link>
      </header>
      {data && <Dashboard d={data} />}
    </div>
  );
}

function Dashboard({ d }: { d: AdminPage }) {
  const azurePct = Math.min(100, (d.spend.azureMinutesMonth / AZURE_FREE_MINUTES) * 100);
  const problems = d.tiles.problems7d;

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Tile label="Users" value={String(d.tiles.users)} note={d.multiUser ? undefined : "one account for now"} />
        <Tile label="Recordings, 7 days" value={String(d.tiles.recordings7d)} note={`${Math.round(d.activity.minutes7d)} min of audio`} />
        <Tile label="Practice tries, 7 days" value={String(d.tiles.practice7d)} note={`${d.activity.kept7d} kept`} />
        <Tile label="Spent this month" value={usd(d.tiles.spendMonth)} note="estimated" />
        <Tile
          label="Problems, 7 days"
          value={String(problems)}
          note={problems ? "see Health" : "all clear"}
          tone={problems ? "bad" : "good"}
          className="col-span-2 sm:col-span-1"
        />
      </dl>

      <div className="grid gap-8 lg:grid-cols-3 lg:gap-10">
        <Panel
          title="Spending"
          aside={`${usd(d.spend.total30d)} in 30 days`}
          hint="Every paid call (AI, speech recognition, example voices) is logged with what it used and priced from public price lists, so the real bill should be within about 30%. Answers from the cache are free and not counted."
        >
          <AdminBars
            days={d.spend.days}
            series={Object.entries(SERVICE).map(([key, s]) => ({ key, ...s }))}
            format={usdFine}
            empty="No paid calls in the last 30 days"
          />
          <Rows
            rows={[
              ["Per analysed recording", d.spend.perRecording === null ? "–" : usdFine(d.spend.perRecording)],
              ...d.spend.byActivity.slice(0, 4).map((a): [string, string] => [ACTIVITY[a.key] ?? a.key, `${usd(a.cost)}`]),
            ]}
          />
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between text-[14px]">
              <span>Azure free minutes this month</span>
              <span className={azurePct >= 80 ? "text-bad" : "text-muted"}>
                {Math.round(d.spend.azureMinutesMonth)} of {AZURE_FREE_MINUTES}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-tint" role="progressbar" aria-valuenow={Math.round(azurePct)} aria-valuemin={0} aria-valuemax={100}>
              <div className={`h-full rounded-full ${azurePct >= 80 ? "bg-bad" : "bg-olive"}`} style={{ width: `${azurePct}%` }} />
            </div>
          </div>
          {d.spend.topCalls.length > 0 && (
            <details className="text-[14px]">
              <summary className="cursor-pointer text-muted">Most expensive calls (30 days)</summary>
              <ul className="mt-2 flex flex-col gap-1">
                {d.spend.topCalls.map((c, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span>
                      {SERVICE[c.service]?.label ?? c.service}, {(ACTIVITY[c.activity] ?? c.activity).toLowerCase()}
                      {c.purpose ? <span className="text-muted"> ({c.purpose})</span> : null}
                    </span>
                    <span className="shrink-0 text-muted" title={c.at}>
                      {usdFine(c.cost)} · {ago(c.at, d.now)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Panel>

        <Panel
          title="Activity"
          aside={`last active ${ago(d.activity.lastActivity, d.now)}`}
          hint="Recordings are meetings from the desktop app, dictation and practice sessions. Practice tries are scored attempts at path steps plus read-aloud retries; a kept try is the one the learner moved on with."
        >
          <AdminBars
            days={d.activity.days}
            series={Object.entries(SOURCE).map(([key, s]) => ({ key, ...s }))}
            format={(v) => plural(v, "recording")}
            empty="No recordings in the last 30 days"
          />
          <Rows
            caption="Last 7 days"
            rows={[
              ["Recordings", String(d.activity.recordings7d)],
              ["Path step tries", `${d.activity.attempts7d} (${d.activity.kept7d} kept)`],
              ["Read-aloud retries", String(d.activity.drills7d)],
              ["Path steps finished", String(d.activity.steps7d)],
              ["Lessons finished", String(d.activity.lessons7d)],
              ["Moments practised", String(d.activity.moments7d)],
            ]}
          />
        </Panel>

        <Panel
          // Problems are what matter most on a phone, so they come first there.
          className={problems ? "order-first lg:order-none" : ""}
          title="Health"
          aside={problems ? plural(problems, "problem") : "all clear"}
          hint={`A recording is stuck when it has been processing for more than ${STUCK_AFTER_MIN} minutes, usually because the server restarted mid-analysis; it can be retried from the recording's page. Failed recordings show the error the pipeline gave.`}
        >
          <Rows
            rows={[
              ["Desktop app last checked in", ago(d.health.desktopLastSeen, d.now)],
              ["Waiting for 'which voice is yours'", String(d.health.waitingOnSpeaker)],
              ["Failed, last 7 days", String(d.health.failed7d)],
              ["Stuck processing", String(d.health.stuck.length)],
              ["Storage (database / all data)", `${bytes(d.storage.databaseBytes)} / ${bytes(d.storage.dataDirBytes)}`],
            ]}
          />
          {d.health.stuck.length > 0 && <Issues title="Stuck" tone="warn" items={d.health.stuck.map((s) => ({ ...s, error: null }))} now={d.now} />}
          {d.health.failed.length > 0 ? (
            <Issues title="Latest failures" tone="bad" items={d.health.failed} now={d.now} />
          ) : (
            <p className="text-[14px] text-muted">No recording has ever failed.</p>
          )}
        </Panel>
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="serif text-[28px]">People</h2>
          {!d.multiUser && <p className="text-[13px] text-muted">One shared password today; each account gets its own row once accounts arrive. Spent is all time.</p>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[340px] text-left text-[14px]">
            <thead className="text-muted">
              <tr>
                <th className="py-1.5 pr-3 font-normal">Person</th>
                <th className="py-1.5 pr-3 text-right font-normal">Recordings</th>
                <th className="py-1.5 pr-3 text-right font-normal">Practice</th>
                <th className="py-1.5 pr-3 text-right font-normal">Spent</th>
                <th className="py-1.5 text-right font-normal">Last seen</th>
              </tr>
            </thead>
            <tbody>
              {d.users.map((u) => (
                <tr key={u.id} className="border-t border-line">
                  <td className="py-2 pr-3">{u.name}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{u.recordings}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{u.practice}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{usd(u.spend)}</td>
                  <td className="py-2 text-right text-muted" title={u.lastSeen ?? undefined}>
                    {ago(u.lastSeen, d.now)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function Tile({ label, value, note, tone, className = "" }: { label: string; value: string; note?: string; tone?: "good" | "bad"; className?: string }) {
  const bg = tone === "bad" ? "bg-bad-soft" : "bg-tint";
  return (
    <div className={`flex flex-col justify-between gap-1 rounded-[9px] p-4 ${bg} ${className}`}>
      <dt className="text-[13px] leading-snug text-muted">{label}</dt>
      <dd className="flex items-baseline gap-2">
        <span className={`serif text-[34px] leading-none tabular-nums ${tone === "bad" ? "text-bad" : ""}`}>{value}</span>
        {note && <span className={`text-[13px] ${tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : "text-muted"}`}>{note}</span>}
      </dd>
    </div>
  );
}

function Panel({ title, aside, hint, children, className = "" }: { title: string; aside: string; hint: string; children: ReactNode; className?: string }) {
  return (
    <section className={`flex min-w-0 flex-col gap-4 ${className}`}>
      <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
        <h2 className="serif text-[28px] leading-none">{title}</h2>
        <span className="text-[13px] text-muted">{aside}</span>
      </div>
      {children}
      <details className="text-[13px] text-muted">
        <summary className="cursor-pointer">What this means</summary>
        <p className="mt-1.5 max-w-[60ch]">{hint}</p>
      </details>
    </section>
  );
}

function Rows({ rows, caption }: { rows: [string, string][]; caption?: string }) {
  return (
    <dl className="flex flex-col text-[14px]">
      {caption && <p className="pb-1 text-[13px] text-muted">{caption}</p>}
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-3 border-t border-line py-1.5 first-of-type:border-t-0">
          <dt>{k}</dt>
          <dd className="text-right tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Issues({
  title,
  tone,
  items,
  now,
}: {
  title: string;
  tone: "bad" | "warn";
  items: { id: string; at: string; source: string; topic: string | null; error: string | null }[];
  now: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-[13px] text-muted">{title}</p>
      <ul className="flex flex-col gap-1.5">
        {items.map((s) => (
          <li key={s.id}>
            <Link href={`/sessions/${s.id}`} className={`block rounded-[6px] px-3 py-2 text-[14px] hover:brightness-95 ${tone === "bad" ? "bg-bad-soft" : "bg-warn-soft"}`}>
              <span className="flex justify-between gap-3">
                <span className="truncate">{s.topic ?? SOURCE[s.source]?.label ?? s.source}</span>
                <span className="shrink-0 text-muted" title={s.at}>
                  {ago(s.at, now)}
                </span>
              </span>
              {s.error && <span className={`mt-0.5 line-clamp-2 block text-[13px] ${tone === "bad" ? "text-bad" : "text-warn"}`}>{s.error}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
