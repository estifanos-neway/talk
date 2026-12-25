import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breakdown } from "@/components/dash/charts";
import { ACTIVITY, ago, int, NotConnected, Panel, Rows, SERVICE, Shell, SOURCE, StatusPill, Tile, usd, when } from "@/components/dash/ui";
import { TrendChart } from "@/components/dash/trend-chart";
import { adminContext, bucketIndex, deviceName, personRow, rangeQuery, siteUrl, timeline, timeZone, type SessionRow, type TimelineItem } from "@/lib/dash";
import { NEEDS } from "@/lib/dash/not-connected";

/** Admin, one person: everything they did in the period, their recordings, path, goals, cost and problems. */
export default function AdminPerson(props: PageProps<"/people/[id]">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Page {...props} />
    </Suspense>
  );
}

async function Page({ params, searchParams }: PageProps<"/people/[id]">) {
  const { id } = await params;
  const { range, now, accounts, labels } = await adminContext(searchParams);
  const tz = timeZone();
  const a = accounts.find((x) => x.id === decodeURIComponent(id));
  if (!a) notFound();
  const row = personRow(a, range, now);
  const inR = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= range.from.getTime() && t < range.to.getTime();
  };
  const sessions = a.sessions.filter((s) => inR(s.at)).reverse();
  const usage = a.usage.filter((u) => inR(u.at));
  const byService = new Map<string, number>();
  for (const u of usage) byService.set(u.service, (byService.get(u.service) ?? 0) + u.cost);
  const byActivity = new Map<string, number>();
  for (const u of usage) byActivity.set(u.activity, (byActivity.get(u.activity) ?? 0) + u.cost);
  const per = (times: string[]) => {
    const out = range.buckets.map(() => 0);
    for (const t of times) {
      const i = bucketIndex(range.buckets, new Date(t).getTime());
      if (i >= 0) out[i]++;
    }
    return out;
  };
  const recTrend = per(a.sessions.map((s) => s.at));
  const tryTrend = per([...a.attempts.map((x) => x.at), ...a.drills.map((x) => x.at)]);
  const stepTrend = per(a.steps.map((x) => x.at));
  const items = timeline(a, range);
  const inRange = (at: string) => at >= range.from.toISOString() && at < range.to.toISOString();
  const signInsOk = a.signIns.filter((s) => s.outcome === "ok" && inRange(s.at)).length;
  const signInsBad = a.signIns.filter((s) => (s.outcome === "failed" || s.outcome === "blocked") && inRange(s.at)).length;
  const devices = [...a.devices].sort((x, y) => y.lastAt.localeCompare(x.lastAt));
  // The site only shows its own owner's recordings, so the link is for the owner's, and only when the site address is known.
  const site = a.role === "owner" ? siteUrl() : null;
  const path = `/people/${encodeURIComponent(a.id)}`;

  return (
    <Shell range={range} active="/people" path={path}>
      <div className="flex flex-col gap-1">
        <Link href={`/people?${rangeQuery(range)}`} className="text-[14px] text-muted hover:text-ink">
          Everyone
        </Link>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="serif text-[34px] leading-tight break-all">{a.email}</h2>
          <StatusPill status={row.status} />
        </div>
        <p className="text-[14px] text-muted">
          {a.role === "guest" ? "Started as a guest" : "Joined"} {row.joinedAt ? when(row.joinedAt, tz) : "–"}
          {a.joinedAt ? "" : " (first activity; from before accounts)"}{a.cameFrom ? ` · came from ${[a.cameFrom.source, a.cameFrom.campaign, a.cameFrom.content].filter(Boolean).join(", ")}` : ""} · last activity {ago(row.lastActivity, now)}
          {a.role === "member" && !a.emailVerified ? " · email not checked yet" : ""}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Last activity" value={ago(row.lastActivity, now)} />
        <Tile label="Minutes of speech" value={int(row.minutes)} />
        <Tile label="Recordings" value={int(row.recordings)} />
        <Tile label="Practice tries" value={int(row.practice)} />
        <Tile label="Cost" value={usd(row.cost)} note={`${usd(row.costAllTime)} all time`} />
        <Tile label="Sign-ins" value={int(signInsOk)} note={signInsBad ? `${int(signInsBad)} failed` : a.role === "guest" ? "no account yet" : "none failed"} tone={signInsBad >= 5 ? "bad" : undefined} />
      </div>

      <Panel title="What they did" aside={`per ${range.step}`}>
        <TrendChart
          labels={labels}
          series={[
            { key: "rec", label: "Recordings", color: "var(--ink)", values: recTrend },
            { key: "tries", label: "Practice tries", color: "var(--olive)", values: tryTrend },
            { key: "steps", label: "Steps finished", color: "var(--warn)", values: stepTrend },
          ]}
          height={200}
          empty="Nothing in this period"
        />
      </Panel>

      <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Recordings" aside="in this period" hint="Score is the average of the recording's skill scores, out of 100. Open a transcript to read what they said.">
          {sessions.length === 0 ? (
            <p className="text-[14px] text-muted">No recordings in this period.</p>
          ) : (
            <>
              <ul className="flex flex-col">
                {sessions.slice(0, 8).map((s) => (
                  <RecordingRow key={s.id} s={s} tz={tz} site={site} />
                ))}
              </ul>
              {sessions.length > 8 && (
                <details className="text-[14px]">
                  <summary className="cursor-pointer text-muted">Show the other {sessions.length - 8}</summary>
                  <ul className="mt-1 flex flex-col">
                    {sessions.slice(8).map((s) => (
                      <RecordingRow key={s.id} s={s} tz={tz} site={site} />
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </Panel>

        <div className="flex flex-col gap-8">
          <Panel title="Goals and path" aside="right now">
            {a.goals.length > 0 ? (
              <ul className="flex list-disc flex-col gap-1 pl-5 text-[14px]">
                {a.goals.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            ) : (
              <p className="text-[14px] text-muted">No goals set.</p>
            )}
            {a.path.length > 0 ? (
              <Rows
                rows={a.path.slice(0, 6).map((c) => ({
                  k: `${c.title}${c.state === "current" ? " (now)" : ""}`,
                  v: <span className={c.state === "done" ? "text-good" : "text-muted"}>{c.state === "done" ? "done" : `${c.done} of ${c.steps} steps`}</span>,
                }))}
              />
            ) : (
              <p className="text-[14px] text-muted">No path yet.</p>
            )}
          </Panel>

          <Panel title="Plan and payments" aside="all time">
            <Rows
              rows={[
                {
                  k: "Plan",
                  v:
                    a.billing?.plan === "pro" && a.billing.proUntil && new Date(a.billing.proUntil) > now
                      ? `Pro until ${when(a.billing.proUntil, tz)}${a.billing.cancelAtPeriodEnd ? ", then ends" : ""}${a.billing.status === "past_due" ? ", card failed" : ""}`
                      : a.role === "guest"
                        ? "No account yet"
                        : "Free",
                },
                ...(a.payments ?? [])
                  .slice(-6)
                  .reverse()
                  .map((p) => ({
                    k: `${p.kind === "pro" ? "Pro" : "75 extra minutes"}, ${when(p.at, tz)}${p.livemode ? "" : " (test)"}`,
                    v: <span className={p.status === "paid" ? "" : "text-bad"}>{p.status === "paid" ? usd(p.amount / 100) : `${p.status}${p.refunded ? ` ${usd(p.refunded / 100)}` : ""}`}</span>,
                  })),
              ]}
            />
          </Panel>

          <Panel title="Cost" aside="in this period">
            <Breakdown rows={[...byService.entries()].sort((x, y) => y[1] - x[1]).map(([k, v]) => ({ key: k, label: SERVICE[k]?.label ?? k, value: v, color: SERVICE[k]?.color }))} format={usd} />
            {byActivity.size > 0 && (
              <Rows rows={[...byActivity.entries()].sort((x, y) => y[1] - x[1]).map(([k, v]) => ({ k: ACTIVITY[k] ?? k, v: usd(v) }))} />
            )}
          </Panel>

          <Panel title="Devices">
            <Rows
              rows={[
                ...a.desktopKeys.map((k) => ({ k: `Desktop key: ${k.label}`, v: k.lastUsedAt ? `used ${ago(k.lastUsedAt, now)}` : "never used" })),
                ...(a.desktopLastSeen && !a.desktopKeys.length ? [{ k: "Desktop app (old key)", v: `checked in ${ago(a.desktopLastSeen, now)}` }] : []),
                ...devices.slice(0, 8).map((d) => ({
                  k: `${deviceName(d.userAgent)}${d.ip ? ` · ${d.ip}` : ""}`,
                  v: <span className={d.active ? "" : "text-muted"}>{d.active ? `signed in, ${ago(d.lastAt, now)}` : `signed out, ${ago(d.lastAt, now)}`}</span>,
                })),
                ...(devices.length === 0 && a.desktopKeys.length === 0 ? [{ k: "Browsers and phones", v: <span className="text-muted">{a.role === "guest" ? "none (guest)" : "none signed in"}</span> }] : []),
              ]}
            />
          </Panel>
        </div>
      </div>

      <Panel title="Everything they did" aside={`newest first${items.length >= 150 ? ", latest 150" : ""}`} hint="Every recording, practice try, finished step, lesson, moment and sign-in in the period. Screens visited join this list once they're logged.">
        {items.length === 0 ? (
          <p className="text-[14px] text-muted">Nothing in this period.</p>
        ) : (
          <>
            <Timeline items={items.slice(0, 20)} tz={tz} />
            {items.length > 20 && (
              <details className="text-[14px]">
                <summary className="cursor-pointer text-muted">Show {items.length - 20} older</summary>
                <Timeline items={items.slice(20)} tz={tz} />
              </details>
            )}
          </>
        )}
        <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          Screens visited <NotConnected needs={NEEDS.screens} />
        </p>
      </Panel>
    </Shell>
  );
}

function RecordingRow({ s, tz, site }: { s: SessionRow; tz: string; site: string | null }) {
  const kind = SOURCE[s.source]?.label ?? s.source;
  const minutes = s.durationSec ? `${Math.max(1, Math.round(s.durationSec / 60))} min` : "";
  return (
    <li className="border-t border-line py-2 text-[14px] first:border-t-0">
      <details>
        <summary className="flex cursor-pointer list-none items-baseline justify-between gap-3">
          <span className="min-w-0">
            <span className="font-medium">{s.topic ?? kind}</span>
            <span className="text-muted">{[s.topic ? kind : "", minutes].filter(Boolean).map((x) => ` · ${x}`)}</span>
          </span>
          <span className="shrink-0 text-right tabular-nums">
            {s.status === "done" ? (s.score !== null ? `Score ${s.score}` : "Done") : <span className={s.status === "failed" ? "text-bad" : "text-warn"}>{s.status.replace("_", " ")}</span>}
            <span className="block text-[12px] text-muted">{when(s.at, tz)}</span>
          </span>
        </summary>
        <div className="mt-2 flex flex-col gap-2 bg-tint p-3 text-[14px]">
          {s.error && <p className="text-bad">{s.error}</p>}
          {s.summary && <p>{s.summary}</p>}
          {s.transcript ? <p className="max-h-[220px] overflow-y-auto leading-relaxed text-muted">{s.transcript}</p> : !s.error && <p className="text-muted">No transcript.</p>}
          <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
            Listen to the audio <NotConnected needs={NEEDS.audio} />
            {site && (
              <a href={`${site}/sessions/${s.id}`} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                Open on the site
              </a>
            )}
          </p>
        </div>
      </details>
    </li>
  );
}

function Timeline({ items, tz }: { items: TimelineItem[]; tz: string }) {
  return (
    <ol className="flex flex-col">
      {items.map((it, i) => (
        <li key={i} className="grid grid-cols-[110px_1fr] gap-3 border-t border-line py-1.5 text-[14px] first:border-t-0 sm:grid-cols-[140px_1fr_auto]">
          <span className="text-muted tabular-nums">{when(it.at, tz)}</span>
          <span>{it.text}</span>
          {it.detail && <span className={`col-start-2 text-[13px] sm:col-start-auto ${it.tone === "bad" ? "text-bad" : it.tone === "warn" ? "text-warn" : "text-muted"}`}>{it.detail}</span>}
        </li>
      ))}
    </ol>
  );
}
