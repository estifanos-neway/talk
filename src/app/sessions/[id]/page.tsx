import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProcessingStatus } from "@/components/processing-status";
import { SpeakerPicker } from "@/components/speaker-picker";
import { Tabs } from "@/components/tabs";
import { ButtonLink, formatDate, MomentCard, scoreClass, SectionTitle, SourceTag, toVoiceprintSkills, VerdictChip } from "@/components/ui";
import { Voiceprint } from "@/components/voiceprint";
import type { CoachFeedback } from "@/lib/analysis/coach-schema";
import { getLessonStatuses, getSession } from "@/lib/db";
import type { ConversationTurn, SessionRecord, SessionReport, SkillName } from "@/lib/types";

export default function SessionPage({ params }: PageProps<"/sessions/[id]">) {
  return (
    <Suspense fallback={<p className="py-20 text-center text-ink-soft">Loading…</p>}>
      <SessionContent params={params} />
    </Suspense>
  );
}

async function SessionContent({ params }: { params: PageProps<"/sessions/[id]">["params"] }) {
  const { id } = await params;
  const [session, statuses] = await Promise.all([getSession(id), getLessonStatuses()]);
  if (!session) notFound();

  return (
    <div className="flex flex-col gap-8">
      <header>
        <div className="flex flex-wrap items-center gap-3 text-[15px] text-ink-soft">
          <SourceTag source={session.source} />
          <span>{formatDate(session.createdAt)}</span>
          {session.durationSec && <span>{Math.max(1, Math.round(session.durationSec / 60))} min</span>}
        </div>
        <h1 className="mt-2 font-display text-4xl font-extrabold leading-tight tracking-tight">{session.topic ?? "Untitled recording"}</h1>
      </header>

      {session.status === "processing" && <ProcessingStatus id={session.id} />}

      {session.status === "needs_speaker" && session.speakers && <SpeakerPicker sessionId={session.id} speakers={session.speakers} suggested={session.suggestedSpeaker} />}

      {session.status === "failed" && (
        <div className="rounded-3xl bg-rose-soft p-6">
          <p className="font-display text-xl font-bold text-rose">This recording couldn&apos;t be analysed</p>
          <p className="mt-1">{session.error}</p>
          <div className="mt-4">
            <ButtonLink href="/practice">Record again</ButtonLink>
          </div>
        </div>
      )}

      {session.status === "done" && session.report && <Report session={session} report={session.report} statuses={statuses} />}
    </div>
  );
}

function Report({ session, report, statuses }: { session: SessionRecord; report: SessionReport; statuses: Map<string, string> }) {
  const { coach, skills } = report;
  const overallScores = Object.values(skills).filter((v): v is number => typeof v === "number");
  const overall = overallScores.length ? Math.round(overallScores.reduce((a, b) => a + b, 0) / overallScores.length) : null;
  const vp = toVoiceprintSkills(
    (Object.keys(skills) as SkillName[]).map((key) => ({ key, current: typeof skills[key] === "number" ? skills[key] : null, change: null })),
    (key) => coach.lessons.find((l) => l.skill === key)?.why,
  );
  const missed = coach.conversationFeedback?.moments.filter((m) => m.verdict !== "answered well").length ?? 0;
  const hasConversation = Boolean(report.conversation?.some((t) => t.speaker === "others"));

  return (
    <>
      <section className="flex flex-col gap-6 rounded-[2.5rem] bg-paper/70 p-6 sm:p-8">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div>
            <p className="font-display text-xl font-semibold leading-snug sm:text-2xl">{coach.summary}</p>
            <p className="mt-4 text-ink-soft">
              Estimated level <span className="font-display text-lg font-bold text-ink">{coach.estimatedLevel}</span>
            </p>
          </div>
          {coach.strengths.length > 0 && (
            <div>
              <p className="font-display text-lg font-bold">What went well</p>
              <ul className="mt-2 flex flex-col gap-2">
                {coach.strengths.map((s, i) => (
                  <li key={i} className="flex gap-2 text-[15px]">
                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-mint" aria-hidden />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <Voiceprint skills={vp} overall={overall} size={360} />
      </section>

      <Tabs
        tabs={[
          {
            id: "conversation",
            label: hasConversation ? "Conversation" : "What you said",
            badge: missed ? String(missed) : undefined,
            content: hasConversation ? <ConversationView turns={report.conversation!} coach={coach} /> : <MonologueView report={report} />,
          },
          { id: "lessons", label: `Lessons (${coach.lessons.length})`, content: <LessonsView sessionId={session.id} coach={coach} statuses={statuses} /> },
          { id: "language", label: "Grammar & words", content: <LanguageView coach={coach} /> },
          { id: "pronunciation", label: "Pronunciation & pace", content: <PronunciationView report={report} /> },
        ]}
      />
    </>
  );
}

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9']+/g) ?? []);
function similarity(a: string, b: string) {
  const wa = words(a);
  const wb = words(b);
  if (!wa.size || !wb.size) return 0;
  let n = 0;
  for (const w of wa) if (wb.has(w)) n++;
  return n / Math.min(wa.size, wb.size);
}

function ConversationView({ turns, coach }: { turns: ConversationTurn[]; coach: CoachFeedback }) {
  const moments = coach.conversationFeedback?.moments ?? [];
  // Attach each feedback moment to the reply it's about.
  const byTurn = new Map<number, typeof moments>();
  const unplaced: typeof moments = [];
  for (const m of moments) {
    let best = -1;
    let bestScore = 0.45;
    turns.forEach((t, i) => {
      if (t.speaker !== "me") return;
      const score = similarity(m.whatYouSaid, t.text);
      if (score > bestScore) [best, bestScore] = [i, score];
    });
    if (best >= 0) byTurn.set(best, [...(byTurn.get(best) ?? []), m]);
    else unplaced.push(m);
  }

  return (
    <div className="flex flex-col gap-6">
      {coach.conversationFeedback?.overall && <p className="max-w-2xl text-lg">{coach.conversationFeedback.overall}</p>}
      <ol className="flex flex-col gap-3">
        {turns.map((t, i) => (
          <li key={i} className={`flex flex-col ${t.speaker === "me" ? "items-end" : "items-start"}`}>
            <span className="mb-1 px-2 text-xs text-ink-soft">
              {t.speaker === "me" ? "You" : "Others"}, {Math.floor(t.startMs / 60000)}:{String(Math.floor((t.startMs % 60000) / 1000)).padStart(2, "0")}
            </span>
            <p
              className={`max-w-[85%] rounded-3xl px-4 py-2.5 text-[15px] sm:max-w-[70%] ${
                t.speaker === "me" ? "rounded-br-md bg-ultra text-paper" : "rounded-bl-md bg-paper"
              }`}
            >
              {t.text}
            </p>
            {byTurn.get(i)?.map((m, j) => (
              <div key={j} className="mt-2 w-full max-w-[85%] rounded-3xl border-2 border-dashed border-line bg-sky/60 p-4 sm:max-w-[70%]">
                <VerdictChip verdict={m.verdict} />
                <p className="mt-2 text-[15px]">{m.feedback}</p>
                {m.verdict !== "answered well" && (
                  <Link
                    href={`/practice?topic=${encodeURIComponent(m.context)}`}
                    className="mt-2 inline-block rounded-full bg-paper px-4 py-1.5 text-sm font-semibold text-ultra shadow-[0_2px_0_var(--line)] hover:bg-ultra-soft"
                  >
                    Practise this answer
                  </Link>
                )}
                {m.strongerAnswer && (
                  <details className="group mt-2 rounded-2xl bg-marigold-soft px-4 py-2.5">
                    <summary className="cursor-pointer list-none font-semibold">
                      <span className="group-open:hidden">Show a stronger answer</span>
                      <span className="hidden group-open:inline">A stronger answer</span>
                    </summary>
                    <p className="mt-1.5 text-[15px]">{m.strongerAnswer}</p>
                  </details>
                )}
              </div>
            ))}
          </li>
        ))}
      </ol>
      {unplaced.length > 0 && (
        <div className="flex flex-col gap-8">
          <SectionTitle>More moments</SectionTitle>
          {unplaced.map((m, i) => (
            <MomentCard key={i} {...m} />
          ))}
        </div>
      )}
    </div>
  );
}

function MonologueView({ report }: { report: SessionReport }) {
  const { coach } = report;
  return (
    <div className="flex flex-col gap-8">
      {coach.conversationFeedback?.overall && (
        <div className="max-w-2xl">
          <SectionTitle>Did you get your point across?</SectionTitle>
          <p className="text-lg">{coach.conversationFeedback.overall}</p>
        </div>
      )}
      <div>
        <SectionTitle>A stronger way to say it</SectionTitle>
        <p className="max-w-2xl rounded-3xl bg-marigold-soft p-5 text-lg leading-relaxed">{coach.betterVersion}</p>
      </div>
      <div>
        <SectionTitle>What you said</SectionTitle>
        <p className="max-w-2xl rounded-3xl rounded-br-md bg-ultra p-5 leading-relaxed text-paper">{report.pronunciation.transcript}</p>
      </div>
    </div>
  );
}

function LessonsView({ sessionId, coach, statuses }: { sessionId: string; coach: CoachFeedback; statuses: Map<string, string> }) {
  return (
    <ul className="flex flex-col gap-3">
      {coach.lessons.map((l, i) => {
        const done = statuses.get(`${sessionId}:${i}`) === "done";
        return (
          <li key={i}>
            <Link href={`/lessons/${sessionId}/${i}`} className="flex items-center gap-4 rounded-3xl bg-paper p-5 hover:bg-ultra-soft">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display font-bold ${
                  done ? "bg-mint text-paper" : l.priority === "high" ? "bg-rose-soft text-rose" : "bg-sky-deep text-ink"
                }`}
                aria-label={done ? "Done" : `${l.priority} priority`}
              >
                {done ? "✓" : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-lg font-bold leading-snug">{l.title}</span>
                <span className="block text-[15px] text-ink-soft">{l.why}</span>
              </span>
              <span className="hidden shrink-0 rounded-full bg-ultra px-4 py-2 text-[15px] font-semibold text-paper sm:block">
                {done ? "Review" : "Start"}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function LanguageView({ coach }: { coach: CoachFeedback }) {
  return (
    <div className="flex flex-col gap-10">
      <section>
        <SectionTitle>Grammar</SectionTitle>
        {coach.grammarIssues.length ? (
          <ul className="flex flex-col gap-3">
            {coach.grammarIssues.map((g, i) => (
              <li key={i} className="rounded-3xl bg-paper p-5">
                <p className="text-sm font-semibold text-ink-soft">{g.category}</p>
                <p className="mt-2 text-lg">
                  <del className="decoration-rose decoration-2">{g.original}</del>
                </p>
                <p className="text-lg font-semibold text-mint">{g.corrected}</p>
                <p className="mt-2 text-[15px] text-ink-soft">{g.explanation}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-soft">No grammar mistakes worth fixing in this recording.</p>
        )}
      </section>
      <section>
        <SectionTitle>Word choice</SectionTitle>
        {coach.overusedWords.length > 0 && (
          <p className="mb-3 text-[15px]">
            You leaned on{" "}
            {coach.overusedWords.map((w, i) => (
              <span key={w}>
                {i > 0 && (i === coach.overusedWords.length - 1 ? " and " : ", ")}
                <span className="rounded-md bg-amber-soft px-1.5 font-semibold">{w}</span>
              </span>
            ))}
            .
          </p>
        )}
        <ul className="grid gap-3 sm:grid-cols-2">
          {coach.vocabularySuggestions.map((v, i) => (
            <li key={i} className="rounded-3xl bg-paper p-5">
              <p className="text-lg">
                <span className="text-ink-soft line-through decoration-1">{v.original}</span>{" "}
                <span className="font-semibold">{v.better}</span>
              </p>
              <p className="mt-1 text-[15px] text-ink-soft">{v.why}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="max-w-2xl">
        <SectionTitle>Clarity</SectionTitle>
        <p className="text-lg">{coach.clarityFeedback}</p>
        <p className="mt-4 rounded-3xl bg-marigold-soft p-5 leading-relaxed">{coach.betterVersion}</p>
      </section>
    </div>
  );
}

function PronunciationView({ report }: { report: SessionReport }) {
  const { pronunciation, fluency } = report;
  const pace = fluency.wordsPerMinute;
  return (
    <div className="flex flex-col gap-10">
      <section>
        <SectionTitle>How clearly each word came across</SectionTitle>
        <p className="max-w-3xl rounded-3xl bg-paper p-5 text-lg leading-loose">
          {pronunciation.words.map((w, i) => {
            const weak = w.accuracy < 80 || w.errorType === "Mispronunciation";
            return (
              <span key={i}>
                <span
                  title={`${Math.round(w.accuracy)} out of 100`}
                  className={weak ? `rounded-md px-1 ${w.accuracy < 60 ? "bg-rose-soft text-rose" : "bg-amber-soft text-amber"}` : ""}
                >
                  {w.word}
                </span>{" "}
              </span>
            );
          })}
        </p>
        <p className="mt-2 text-sm text-ink-soft">Highlighted words were hard to understand. Hover a word to see its score.</p>
      </section>

      {pronunciation.weakPhonemes.length > 0 && (
        <section>
          <SectionTitle>Sounds to practise</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {pronunciation.weakPhonemes.map((p) => (
              <Link
                key={p.phoneme}
                href={`/practice/sound/${encodeURIComponent(p.phoneme)}`}
                className="flex items-center gap-3 rounded-full bg-paper py-2 pl-4 pr-2 hover:bg-ultra-soft"
              >
                <span className="font-display text-xl font-bold">/{p.phoneme}/</span>
                {p.exampleWords.length > 0 && <span className="text-[15px] text-ink-soft">{p.exampleWords.slice(0, 3).join(", ")}</span>}
                <span className={`rounded-full bg-sky px-2.5 py-0.5 font-display font-bold ${scoreClass(p.averageAccuracy)}`}>{p.averageAccuracy}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionTitle>Pace and flow</SectionTitle>
        <div className="max-w-xl rounded-3xl bg-paper p-5">
          <PaceGauge wpm={pace} />
          <dl className="mt-5 grid grid-cols-3 gap-4">
            <div>
              <dd className="font-display text-3xl font-extrabold tabular-nums">{fluency.fillerCount}</dd>
              <dt className="text-sm text-ink-soft">filler words ({fluency.fillersPerMinute}/min)</dt>
            </div>
            <div>
              <dd className="font-display text-3xl font-extrabold tabular-nums">{fluency.longPauseCount}</dd>
              <dt className="text-sm text-ink-soft">long hesitations</dt>
            </div>
            <div>
              <dd className="font-display text-3xl font-extrabold tabular-nums">{Math.round(fluency.lexicalDiversity * 100)}%</dd>
              <dt className="text-sm text-ink-soft">word variety</dt>
            </div>
          </dl>
          {fluency.fillers.length > 0 && (
            <p className="mt-4 text-[15px] text-ink-soft">
              Most used:{" "}
              {fluency.fillers.slice(0, 4).map((f, i) => (
                <span key={f.word}>
                  {i > 0 && ", "}&ldquo;{f.word}&rdquo; {f.count}×
                </span>
              ))}
            </p>
          )}
        </div>
      </section>
      <p className="text-sm text-ink-soft">Analysed with Azure Speech and {report.model.replace(/^\w+\//, "")}.</p>
    </div>
  );
}

/** Words per minute on a track from 80 to 220, with the comfortable 120-170 zone marked. */
function PaceGauge({ wpm }: { wpm: number }) {
  const min = 80;
  const max = 220;
  const pos = (v: number) => `${((Math.min(max, Math.max(min, v)) - min) / (max - min)) * 100}%`;
  const verdict = wpm > 170 ? "a bit fast" : wpm < 120 ? "a bit slow" : "comfortable";
  return (
    <div>
      <p>
        <span className="font-display text-3xl font-extrabold tabular-nums">{wpm}</span> words a minute, {verdict}
      </p>
      <div className="relative mt-3 h-3 rounded-full bg-sky-deep">
        <div className="absolute inset-y-0 rounded-full bg-mint-soft" style={{ left: pos(120), width: `calc(${pos(170)} - ${pos(120)})` }} />
        <div className="absolute -top-1.5 h-6 w-1.5 -translate-x-1/2 rounded-full bg-ink" style={{ left: pos(wpm) }} />
      </div>
      <div className="mt-1 flex justify-between text-xs text-ink-soft">
        <span>slow</span>
        <span>comfortable</span>
        <span>fast</span>
      </div>
    </div>
  );
}
