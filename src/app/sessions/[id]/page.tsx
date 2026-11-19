import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProcessingStatus } from "@/components/processing-status";
import { Card, LessonCard, ScoreCard, Section, Stat, tone } from "@/components/ui";
import { getSession } from "@/lib/db";
import { SKILLS, type SessionReport } from "@/lib/types";

export default function SessionPage({ params }: PageProps<"/sessions/[id]">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <SessionContent params={params} />
    </Suspense>
  );
}

async function SessionContent({ params }: { params: PageProps<"/sessions/[id]">["params"] }) {
  const { id } = await params;
  const session = await getSession(id);
  if (!session) notFound();

  const date = new Date(session.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="flex flex-col gap-10">
      <div>
        <p className="text-sm text-muted">{date}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{session.topic ?? "Free practice"}</h1>
      </div>

      {session.status === "processing" && <ProcessingStatus id={session.id} />}

      {session.status === "failed" && (
        <Card className="border-bad bg-bad-soft">
          <p className="font-medium text-bad">The analysis didn&apos;t work</p>
          <p className="mt-1 text-sm">{session.error}</p>
          <Link href="/" className="mt-3 inline-block text-sm font-medium text-accent hover:underline">
            Try another recording
          </Link>
        </Card>
      )}

      {session.status === "done" && session.report && <Report report={session.report} />}
    </div>
  );
}

function Report({ report }: { report: SessionReport }) {
  const { coach, pronunciation, fluency, skills } = report;

  return (
    <>
      <Card>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-lg leading-relaxed">{coach.summary}</p>
        </div>
        <p className="mt-3 text-sm text-muted">
          Estimated speaking level: <span className="font-medium text-fg">{coach.estimatedLevel}</span> (CEFR)
        </p>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {SKILLS.map((s) => (
          <ScoreCard key={s.key} label={s.label} score={skills[s.key]} />
        ))}
      </div>

      {coach.strengths.length > 0 && (
        <Section title="What you did well">
          <ul className="flex flex-col gap-2">
            {coach.strengths.map((s, i) => (
              <li key={i} className="rounded-xl bg-good-soft px-4 py-3 text-sm">
                {s}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Your lessons" subtitle="Built from this recording, most impactful first.">
        <div className="flex flex-col gap-3">
          {coach.lessons.map((lesson, i) => (
            <LessonCard key={i} lesson={lesson} defaultOpen={i === 0} />
          ))}
        </div>
      </Section>

      <Section title="Pronunciation" subtitle="Each word coloured by how clearly it was pronounced. Hover for the score.">
        <Card>
          <p className="leading-loose">
            {pronunciation.words.map((w, i) => {
              const t = tone(w.accuracy);
              const flagged = w.accuracy < 80 || w.errorType === "Mispronunciation";
              return (
                <span key={i}>
                  <span
                    title={`${Math.round(w.accuracy)}/100${w.errorType !== "None" ? ` · ${w.errorType}` : ""}`}
                    className={flagged ? `rounded px-0.5 ${t.soft} ${t.text}` : ""}
                  >
                    {w.word}
                  </span>{" "}
                </span>
              );
            })}
          </p>
        </Card>
        {pronunciation.weakPhonemes.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {pronunciation.weakPhonemes.map((p) => (
              <Card key={p.phoneme} className="flex items-center justify-between gap-4">
                <div>
                  <p className="font-mono text-lg">/{p.phoneme}/</p>
                  {p.exampleWords.length > 0 && <p className="text-sm text-muted">e.g. {p.exampleWords.join(", ")}</p>}
                </div>
                <span className={`text-xl font-semibold tabular-nums ${tone(p.averageAccuracy).text}`}>{p.averageAccuracy}</span>
              </Card>
            ))}
          </div>
        )}
      </Section>

      <Section title="Delivery">
        <Card className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          <Stat label="words per minute" value={fluency.wordsPerMinute} hint="comfortable: 120–170" />
          <Stat label="filler words" value={fluency.fillerCount} hint={`${fluency.fillersPerMinute} per minute`} />
          <Stat label="long pauses" value={fluency.longPauseCount} hint="over 1.5 seconds" />
          <Stat label="word variety" value={`${Math.round(fluency.lexicalDiversity * 100)}%`} hint="unique words per 50" />
        </Card>
        {fluency.fillers.length > 0 && (
          <p className="text-sm text-muted">
            Most used fillers:{" "}
            {fluency.fillers.slice(0, 5).map((f, i) => (
              <span key={f.word}>
                {i > 0 && ", "}&ldquo;{f.word}&rdquo; ×{f.count}
              </span>
            ))}
          </p>
        )}
      </Section>

      {coach.grammarIssues.length > 0 && (
        <Section title="Grammar">
          <div className="flex flex-col gap-3">
            {coach.grammarIssues.map((g, i) => (
              <Card key={i}>
                <p className="text-xs font-medium uppercase tracking-wide text-muted">{g.category}</p>
                <p className="mt-2 text-bad line-through decoration-1">{g.original}</p>
                <p className="mt-1 text-good">{g.corrected}</p>
                <p className="mt-2 text-sm text-muted">{g.explanation}</p>
              </Card>
            ))}
          </div>
        </Section>
      )}

      {(coach.vocabularySuggestions.length > 0 || coach.overusedWords.length > 0) && (
        <Section title="Vocabulary">
          {coach.overusedWords.length > 0 && (
            <p className="text-sm text-muted">
              Words you leaned on: <span className="text-fg">{coach.overusedWords.join(", ")}</span>
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {coach.vocabularySuggestions.map((v, i) => (
              <Card key={i}>
                <p>
                  <span className="text-muted">{v.original}</span> → <span className="font-medium">{v.better}</span>
                </p>
                <p className="mt-1 text-sm text-muted">{v.why}</p>
              </Card>
            ))}
          </div>
        </Section>
      )}

      <Section title="Clarity and structure">
        <Card>
          <p className="leading-relaxed">{coach.clarityFeedback}</p>
        </Card>
        <Card className="bg-accent-soft">
          <p className="text-xs font-medium uppercase tracking-wide text-accent">A stronger way to say it</p>
          <p className="mt-2 leading-relaxed">{coach.betterVersion}</p>
        </Card>
      </Section>

      <Section title="Transcript">
        <Card>
          <p className="leading-relaxed text-muted">{pronunciation.transcript}</p>
        </Card>
        <p className="text-xs text-muted">Analysed by Azure Speech and {report.model}.</p>
      </Section>
    </>
  );
}
