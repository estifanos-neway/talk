import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RecordingActions } from "@/components/recording-actions";
import { formatDate } from "@/components/ui";
import type { CoachFeedback } from "@/lib/analysis/coach-schema";
import { getSession } from "@/lib/db";
import { momentsFor } from "@/lib/moments";
import { getCurriculum, chapterHref, momentHref, momentLedger } from "@/lib/curriculum/service";
import { SKILL_FOR_PHONEME } from "@/lib/curriculum/skills";
import type { ConversationTurn, SessionRecord, SessionReport } from "@/lib/types";
import { currentUserId } from "@/lib/current-user";

/**
 * A closer listen: one screen. The summary and level first; every area folds out with its detail, and practice links
 * inside point to the lesson on the path (a moment's lesson, or the stop for a sound).
 */
export default function DetailsPage({ params }: PageProps<"/sessions/[id]/details">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <SessionContent params={params} />
    </Suspense>
  );
}

async function SessionContent({ params }: { params: PageProps<"/sessions/[id]/details">["params"] }) {
  const { id } = await params;
  const userId = await currentUserId();
  const session = await getSession(userId, id);
  if (!session) notFound();
  const meta = [session.topic ?? formatDate(session.createdAt, false), session.durationSec ? `${Math.max(1, Math.round(session.durationSec / 60))} min` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="screen flex flex-col pt-1 lg:max-w-[720px]">
      <p className="text-[13px] text-muted">{meta}</p>
      {session.status === "done" && session.report ? (
        <Report userId={userId} session={session} report={session.report} />
      ) : (
        <>
          <h1 className="serif mt-1 text-[clamp(36px,9.5vw,46px)] italic">A closer listen.</h1>
          <p className="mt-3 text-muted">Feedback appears here once the recording has been analysed.</p>
        </>
      )}
      <div className="mt-10">
        <RecordingActions id={session.id} keep={Boolean(session.keep)} />
      </div>
    </div>
  );
}

async function Report({ userId, session, report }: { userId: string; session: SessionRecord; report: SessionReport }) {
  const { coach, fluency, pronunciation } = report;
  const moments = momentsFor(report);
  const momentFor = (said: string) => moments.find((m) => m.choice.wrong.toLowerCase() === said.toLowerCase());
  const [{ plan }, ledger] = await Promise.all([getCurriculum(userId), momentLedger(userId)]);
  const openHere = ledger.filter((m) => m.sessionId === session.id && !m.practised).length;
  // A sound's practice is its stop on the path when there is one, else the accent check for it.
  const soundHref = (phoneme: string) => {
    const skill = SKILL_FOR_PHONEME.get(phoneme);
    if (!skill) return null;
    const c = plan?.chapters.find((x) => x.skill === skill && x.state !== "done" && x.state !== "set_aside");
    return c ? chapterHref(c.id) : `/accent/${encodeURIComponent(skill)}`;
  };
  const answered = coach.conversationFeedback?.moments ?? [];
  const missed = answered.filter((m) => m.verdict !== "answered well").length;
  const pointVerdict = !answered.length ? null : missed === 0 ? "Yes" : missed <= answered.length / 2 ? "Mostly" : "Not always";
  const pace = fluency.wordsPerMinute;
  const paceWord = pace > 170 ? "a bit fast" : pace < 120 ? "a bit slow" : "comfortable";
  const hasConversation = Boolean(report.conversation?.some((t) => t.speaker === "others"));
  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

  return (
    <>
      <h1 className="serif mt-2 text-[clamp(24px,6.5vw,30px)] leading-[1.25] tracking-[-0.02em] lg:text-[36px]">{coach.summary}</h1>
      <p className="mt-2 text-[14px] text-muted">
        Estimated level <span className="serif text-[24px] text-ink">{coach.estimatedLevel}</span>
      </p>

      <div className="mt-5 border-t border-line">
        {coach.strengths.length > 0 && (
          <Fold title="What went well" line={plural(coach.strengths.length, "thing")}>
            <ul className="flex flex-col gap-2">
              {coach.strengths.map((s, i) => (
                <li key={i} className="text-[15px]">
                  {s}
                </li>
              ))}
            </ul>
          </Fold>
        )}

        <Fold title="Grammar" line={coach.grammarIssues.length ? `${plural(coach.grammarIssues.length, "slip")} · on your path` : "Nothing worth fixing"}>
          <ul className="flex flex-col gap-4">
            {coach.grammarIssues.map((g, i) => {
              const m = momentFor(g.original);
              return (
                <li key={i}>
                  <p className="text-[16px]">
                    <span className="rounded-[5px] bg-bad-soft px-1 text-bad">{g.original}</span> → <span className="font-medium">{g.corrected}</span>
                  </p>
                  {g.explanation && <p className="mt-0.5 text-[14px] text-muted">{g.explanation}</p>}
                  {m && <PracticeLink href={momentHref(session.id, m.index)} />}
                </li>
              );
            })}
          </ul>
        </Fold>

        <Fold
          title="Word choice"
          line={coach.vocabularySuggestions.length ? plural(coach.vocabularySuggestions.length, "stronger word") : coach.overusedWords.length ? `You leaned on “${coach.overusedWords[0]}”` : "Nothing worth changing"}
        >
          <ul className="flex flex-col gap-4">
            {coach.vocabularySuggestions.map((v, i) => {
              const m = momentFor(v.original);
              return (
                <li key={i}>
                  <p className="text-[16px]">
                    <span className="text-muted line-through decoration-1">{v.original}</span> <span className="font-medium">{v.better}</span>
                  </p>
                  {v.why && <p className="mt-0.5 text-[14px] text-muted">{v.why}</p>}
                  {m && <PracticeLink href={momentHref(session.id, m.index)} />}
                </li>
              );
            })}
          </ul>
          {coach.overusedWords.length > 0 && <p className="mt-3 text-[14px] text-muted">You leaned on {coach.overusedWords.map((w) => `“${w}”`).join(", ")}.</p>}
        </Fold>

        <Fold
          title="Sounds"
          line={
            pronunciation.weakPhonemes.length
              ? pronunciation.weakPhonemes
                  .slice(0, 2)
                  .map((p) => `/${p.phoneme}/${p.exampleWords[0] ? ` in “${p.exampleWords[0]}”` : ""}`)
                  .join(", ")
              : "Every sound came across clearly"
          }
        >
          <p className="mb-3 text-[15px] leading-relaxed">
            {pronunciation.words.map((w, i) => {
              const weak = w.accuracy < 80 || w.errorType === "Mispronunciation";
              return (
                <span key={i}>
                  <span className={weak ? "underline decoration-bad decoration-2 underline-offset-4" : ""}>{w.word}</span>{" "}
                </span>
              );
            })}
          </p>
          <ul className="flex flex-col gap-3">
            {pronunciation.weakPhonemes.map((p) => {
              const href = soundHref(p.phoneme);
              return (
                <li key={p.phoneme} className="flex items-baseline justify-between gap-4">
                  <span>
                    <span className="serif text-[20px]">/{p.phoneme}/</span>{" "}
                    <span className="text-[14px] text-muted">{p.exampleWords.slice(0, 3).join(", ")}</span>
                  </span>
                  {href && <PracticeLink href={href} inline />}
                </li>
              );
            })}
          </ul>
        </Fold>

        <Fold title="Pace and pauses" line={`${pace} words a minute, ${paceWord}`}>
          <dl className="grid grid-cols-3 gap-4">
            <Stat value={String(fluency.fillerCount)} label={`filler words (${fluency.fillersPerMinute}/min)`} />
            <Stat value={String(fluency.longPauseCount)} label="long hesitations" />
            <Stat value={`${Math.round(fluency.lexicalDiversity * 100)}%`} label="word variety" />
          </dl>
          {fluency.fillers.length > 0 && (
            <p className="mt-3 text-[14px] text-muted">
              Most used: {fluency.fillers.slice(0, 4).map((f) => `“${f.word}” ${f.count}×`).join(", ")}
            </p>
          )}
        </Fold>

        {(pointVerdict || coach.conversationFeedback?.overall) && (
          <Fold title="Did you get your point across?" line={pointVerdict ?? "See how it came across"}>
            {coach.conversationFeedback?.overall && <p className="text-[15px]">{coach.conversationFeedback.overall}</p>}
            {coach.betterVersion && (
              <>
                <p className="mt-3 text-[13px] text-muted">A stronger way to say it</p>
                <p className="serif mt-0.5 text-[18px] leading-[1.35]">{coach.betterVersion}</p>
              </>
            )}
          </Fold>
        )}

        <Fold title={hasConversation ? "The conversation" : "What you said"} line={hasConversation ? plural(report.conversation!.length, "turn") : plural(fluency.wordCount, "word")}>
          {hasConversation ? <Conversation turns={report.conversation!} coach={coach} /> : <p className="text-[15px] leading-relaxed">{pronunciation.transcript}</p>}
        </Fold>
      </div>

      <div className="mt-auto flex items-center gap-3 pt-6 text-[14px] text-muted">
        <span className="h-7 w-7 flex-none rounded-full bg-[url(/art/sky-and-fields.png)] bg-[length:220%_auto] bg-[50%_72%]" aria-hidden />
        {openHere ? (
          <Link href="/path" className="underline-offset-4 hover:underline">
            {plural(openHere, "moment")} from this recording {openHere === 1 ? "is" : "are"} on your path
          </Link>
        ) : moments.length ? (
          "Everything from this recording is practised"
        ) : (
          "Nothing from this recording needed a stop on your path"
        )}
      </div>
      <p className="mt-3 text-[12px] text-muted">Analysed with Azure Speech and {report.model.replace(/^\w+\//, "")}.</p>
    </>
  );
}

/** One area: its name and a one-line summary; tap to fold out the detail. */
function Fold({ title, line, children }: { title: string; line: string; children: React.ReactNode }) {
  return (
    <details className="group border-b border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-[17px] font-medium">{title}</span>
          <span className="block truncate text-[14px] text-muted">{line}</span>
        </span>
        <svg width="12" height="8" viewBox="0 0 12 8" className="shrink-0 fill-none stroke-ink stroke-[1.5] transition-transform group-open:rotate-180" aria-hidden>
          <path d="m1 1.5 5 5 5-5" />
        </svg>
      </summary>
      <div className="pb-5">{children}</div>
    </details>
  );
}

function PracticeLink({ href, inline = false }: { href: string; inline?: boolean }) {
  return (
    <Link href={href} className={`${inline ? "" : "mt-1.5 inline-block"} shrink-0 text-[14px] underline underline-offset-4`}>
      Practise it
    </Link>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <dd className="serif text-[28px] tabular-nums">{value}</dd>
      <dt className="text-[13px] text-muted">{label}</dt>
    </div>
  );
}

/** The conversation as two voices, with what Talk noticed under the replies it was about. */
function Conversation({ turns, coach }: { turns: ConversationTurn[]; coach: CoachFeedback }) {
  const notes = coach.conversationFeedback?.moments ?? [];
  const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9']+/g) ?? []);
  const similarity = (a: string, b: string) => {
    const wa = words(a);
    const wb = words(b);
    if (!wa.size || !wb.size) return 0;
    let n = 0;
    for (const w of wa) if (wb.has(w)) n++;
    return n / Math.min(wa.size, wb.size);
  };
  const byTurn = new Map<number, typeof notes>();
  for (const m of notes) {
    let best = -1;
    let bestScore = 0.45;
    turns.forEach((t, i) => {
      if (t.speaker !== "me") return;
      const score = similarity(m.whatYouSaid, t.text);
      if (score > bestScore) [best, bestScore] = [i, score];
    });
    if (best >= 0) byTurn.set(best, [...(byTurn.get(best) ?? []), m]);
  }
  return (
    <ol className="flex flex-col gap-2.5">
      {turns.map((t, i) => (
        <li key={i} className={`flex flex-col ${t.speaker === "me" ? "items-end" : "items-start"}`}>
          <p className={`max-w-[85%] rounded-[16px] px-3.5 py-2 text-[15px] ${t.speaker === "me" ? "rounded-br-[4px] bg-ink text-white" : "rounded-bl-[4px] bg-tint"}`}>{t.text}</p>
          {byTurn.get(i)?.map((m, j) =>
            m.verdict === "answered well" ? null : (
              <p key={j} className="mt-1.5 max-w-[85%] text-right text-[14px] text-muted">
                {m.feedback}
              </p>
            ),
          )}
        </li>
      ))}
    </ol>
  );
}
