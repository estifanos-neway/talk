import { Suspense } from "react";
import Link from "next/link";
import { Card, Section, Stat, tone } from "@/components/ui";
import { listSessions } from "@/lib/db";
import { buildProfile, type SkillSummary } from "@/lib/profile";

export default function ProgressPage() {
  return (
    <div className="flex flex-col gap-10">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Your progress</h1>
        <p className="mt-2 text-muted">Scores are averaged over your last three sessions, so one off day doesn&apos;t swing them.</p>
      </div>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <ProgressContent />
      </Suspense>
    </div>
  );
}

async function ProgressContent() {
  const sessions = await listSessions();
  const profile = buildProfile(sessions);

  if (profile.sessionCount === 0) {
    return (
      <Card className="text-center">
        <p className="font-medium">No sessions yet</p>
        <p className="mt-1 text-sm text-muted">Record your first practice session to see your skill profile.</p>
        <Link href="/" className="mt-4 inline-block rounded-full bg-accent px-5 py-2 text-sm font-medium text-white">
          Start practising
        </Link>
      </Card>
    );
  }

  const focus = profile.skills
    .filter((s) => s.current !== null)
    .sort((a, b) => (a.current ?? 0) - (b.current ?? 0))
    .slice(0, 2);

  return (
    <>
      <Card className="grid grid-cols-3 gap-6">
        <Stat label="sessions" value={profile.sessionCount} />
        <Stat label="minutes of speaking analysed" value={profile.totalSpeakingMinutes} />
        <Stat label="estimated level (latest)" value={profile.latestLevel ?? "–"} />
      </Card>

      {focus.length > 0 && (
        <Section title="Focus areas" subtitle="Your lowest-scoring skills right now. The lessons in your recent sessions target these.">
          <div className="grid gap-3 sm:grid-cols-2">
            {focus.map((s) => (
              <Card key={s.key} className="bg-warn-soft">
                <p className="font-medium">{s.label}</p>
                <p className="mt-1 text-sm text-muted">{s.description}</p>
              </Card>
            ))}
          </div>
        </Section>
      )}

      <Section title="Skills">
        <div className="grid gap-3 sm:grid-cols-2">
          {profile.skills.map((s) => (
            <SkillCard key={s.key} skill={s} />
          ))}
        </div>
      </Section>

      {profile.recurringWeakSounds.length > 0 && (
        <Section title="Sounds to work on" subtitle="Sounds that scored low across your recent sessions.">
          <div className="grid gap-3 sm:grid-cols-3">
            {profile.recurringWeakSounds.map((p) => (
              <Card key={p.phoneme}>
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-lg">/{p.phoneme}/</span>
                  <span className={`font-semibold tabular-nums ${tone(p.averageAccuracy).text}`}>{p.averageAccuracy}</span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  in {p.sessions} session{p.sessions > 1 ? "s" : ""}
                  {p.exampleWords.length > 0 && ` · ${p.exampleWords.join(", ")}`}
                </p>
              </Card>
            ))}
          </div>
        </Section>
      )}

      <Section title="History">
        <Card className="divide-y divide-line p-0">
          {sessions.map((s) => {
            const scores = s.report ? Object.values(s.report.skills).filter((v): v is number => v !== null) : [];
            const overall = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
            return (
              <Link key={s.id} href={`/sessions/${s.id}`} className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-bg">
                <div className="min-w-0">
                  <p className="truncate">{s.topic ?? "Free practice"}</p>
                  <p className="text-xs text-muted">
                    {new Date(s.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} · {s.source}
                  </p>
                </div>
                {s.status === "done" ? (
                  <span className={`font-semibold tabular-nums ${tone(overall).text}`}>{overall}</span>
                ) : (
                  <span className={`text-xs ${s.status === "failed" ? "text-bad" : "text-muted"}`}>{s.status}</span>
                )}
              </Link>
            );
          })}
        </Card>
      </Section>
    </>
  );
}

function SkillCard({ skill }: { skill: SkillSummary }) {
  const t = tone(skill.current);
  const recent = skill.history.slice(-12);
  return (
    <Card>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium">{skill.label}</p>
          <p className="mt-0.5 text-xs text-muted">{skill.description}</p>
        </div>
        <div className="text-right">
          <p className={`text-2xl font-semibold tabular-nums ${t.text}`}>{skill.current ?? "–"}</p>
          {skill.change !== null && (
            <p className={`text-xs tabular-nums ${skill.change > 0 ? "text-good" : skill.change < 0 ? "text-bad" : "text-muted"}`}>
              {skill.change > 0 ? "+" : ""}
              {skill.change} vs previous
            </p>
          )}
        </div>
      </div>
      {recent.length > 1 && (
        <div className="mt-4 flex h-10 items-end gap-1" aria-label={`Last ${recent.length} scores`}>
          {recent.map((h) => (
            <div
              key={h.sessionId}
              title={`${h.score} · ${new Date(h.date).toLocaleDateString()}`}
              className={`flex-1 rounded-sm ${tone(h.score).bg} opacity-80`}
              // Bars start at 40 so the differences between typical scores (60-90) are visible.
              style={{ height: `${Math.max(((h.score - 40) / 60) * 100, 6)}%` }}
            />
          ))}
        </div>
      )}
    </Card>
  );
}
