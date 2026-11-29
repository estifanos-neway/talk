"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { alignToSentence, type ScoredWord } from "@/lib/align";
import { formatSeconds, useRecorder } from "@/lib/audio/use-recorder";
import type { Moment } from "@/lib/moments";
import { AudioClip } from "./audio-clip";
import { ScoredSentence } from "./scored-sentence";
import { Artwork } from "./gallery";

type Stage = "listen" | "change" | "retry" | "done";
const STAGES: { id: Exclude<Stage, "done">; label: string }[] = [
  { id: "listen", label: "Listen" },
  { id: "change", label: "Change" },
  { id: "retry", label: "Retry" },
];

const speech = (text: string) => `/api/speech?text=${encodeURIComponent(text)}`;
const MAX_RETRY_CHARS = 280;

/** What to say in the retry: the improved sentence, trimmed to a comfortable length to read aloud. */
function retryText(m: Moment) {
  if (m.better.length <= MAX_RETRY_CHARS) return m.better;
  const sentences = m.better.split(/(?<=[.!?])\s+/);
  let out = "";
  for (const s of sentences) {
    if ((out + " " + s).trim().length > MAX_RETRY_CHARS) break;
    out = (out + " " + s).trim();
  }
  return out || m.better.slice(0, MAX_RETRY_CHARS);
}

/**
 * Practise one moment: listen to what you said, choose the change, say it again and compare.
 * Nothing is recorded until you press Record; your retry stays in this browser except for scoring.
 */
export function MomentPractice({
  sessionId,
  sessionTitle,
  moment,
  position,
  nextHref,
  clipSrc,
}: {
  sessionId: string;
  sessionTitle: string;
  moment: Moment;
  position: string;
  nextHref: string | null;
  /** The user's own voice for this moment, when the recording kept a clip. */
  clipSrc: string | null;
}) {
  const [stage, setStage] = useState<Stage>("listen");
  const meta = `${moment.title} · ${sessionTitle}`;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-16">
      {stage !== "done" && (
        <ol
          className="mb-5 flex gap-7 sm:gap-9 lg:col-start-1 lg:row-start-1"
          aria-label="Practice steps"
        >
          {STAGES.map((s) => (
            <li
              key={s.id}
              aria-current={stage === s.id ? "step" : undefined}
              className={`border-b-2 py-1 text-[15px] ${stage === s.id ? "border-ink text-ink" : "border-transparent text-muted"}`}
            >
              {s.label}
            </li>
          ))}
        </ol>
      )}
      <p className="mb-3 text-[13px] text-muted sm:text-[14px] lg:col-start-1 lg:row-start-2 lg:mb-4">
        {meta} · Moment {position}
      </p>
      {stage === "listen" && (
        <Listen
          moment={moment}
          clipSrc={clipSrc}
          onNext={() => setStage("change")}
        />
      )}
      {stage === "change" && (
        <Change moment={moment} onNext={() => setStage("retry")} />
      )}
      {stage === "retry" && (
        <Retry
          moment={moment}
          sessionId={sessionId}
          clipSrc={clipSrc}
          onDone={() => setStage("done")}
        />
      )}
      {stage === "done" && (
        <Done sessionId={sessionId} moment={moment} nextHref={nextHref} />
      )}
    </div>
  );
}

function Heading({
  first,
  second,
  art = true,
}: {
  first: string;
  second?: string;
  art?: boolean;
}) {
  return (
    <div className="mb-5 flex items-start justify-between gap-4 lg:col-start-1 lg:row-start-3 lg:mb-0 lg:flex-col lg:justify-start lg:gap-6">
      <h1 className="serif text-[clamp(38px,10vw,46px)] lg:text-[64px]">
        <span className="block italic">{first}</span>
        {second && (
          <span className="block font-sans text-[0.56em] font-normal tracking-[-0.035em] text-muted">
            {second}
          </span>
        )}
      </h1>
      {art && (
        <Artwork
          className="h-[84px] w-[60px] shrink-0 sm:h-[150px] sm:w-[110px] lg:h-[200px] lg:w-full lg:max-w-[300px]"
          sizes="(min-width: 1024px) 320px, 110px"
        />
      )}
    </div>
  );
}

function Listen({
  moment,
  clipSrc,
  onNext,
}: {
  moment: Moment;
  clipSrc: string | null;
  onNext: () => void;
}) {
  return (
    <>
      <Heading first="A moment worth" second="another listen." />
      <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:self-center">
        {moment.context && (
          <div className="mb-6 text-[16px]">
            <span className="mb-0.5 block text-[14px] text-muted">
              {moment.kind === "answer"
                ? "You were asked"
                : "Just before, someone said"}
            </span>
            {moment.context}
          </div>
        )}
        <div className="border-t border-line pt-5">
          <p className="serif mb-6 max-w-[22em] text-[clamp(24px,6.5vw,30px)] leading-[1.2] lg:text-[40px] tracking-[-0.03em]">
            &ldquo;{moment.said}&rdquo;
          </p>
          {clipSrc ? (
            <AudioClip
              src={clipSrc}
              label="what you said"
              caption="Your voice, from the recording"
            />
          ) : (
            <AudioClip
              src={speech(moment.said)}
              label="what you said"
              caption="Read back in a computer voice: this recording was analysed before clips were kept."
            />
          )}
        </div>
        <p className="mt-6 mb-3 text-[18px]">
          {moment.kind === "answer"
            ? "Did that answer the question?"
            : "What would you change?"}
        </p>
        <button
          onClick={onNext}
          className="inline-flex min-h-12 items-center rounded-[7px] bg-ink px-[22px] font-medium text-white hover:bg-[#41413e]"
        >
          Try a change
        </button>
      </div>
    </>
  );
}

function Change({ moment, onNext }: { moment: Moment; onNext: () => void }) {
  const [picked, setPicked] = useState<"wrong" | "right" | null>(null);
  const [showWhy, setShowWhy] = useState(false);
  // Stable order that isn't always "right answer second".
  const options = useMemo(
    () =>
      moment.index % 2 === 0
        ? (["right", "wrong"] as const)
        : (["wrong", "right"] as const),
    [moment.index],
  );
  const isAnswer = moment.kind === "answer";
  const solved = picked === "right";

  // The sentence with a gap where the change goes (or the change filled in, once solved).
  const sentence = useMemo(() => {
    const i = moment.said
      .toLowerCase()
      .indexOf(moment.choice.wrong.toLowerCase());
    if (isAnswer || i < 0) return null;
    return {
      before: moment.said.slice(0, i),
      after: moment.said.slice(i + moment.choice.wrong.length),
    };
  }, [moment, isAnswer]);

  return (
    <>
      <Heading
        first={isAnswer ? "A clearer answer." : "One small change."}
        art={false}
      />
      <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:self-center">
        {isAnswer ? (
          <>
            {moment.context && (
              <p className="mb-6 text-[18px]">{moment.context}</p>
            )}
            <p className="mb-3 text-[15px] text-muted">
              Which reply answers it?
            </p>
          </>
        ) : sentence ? (
          <p className="serif mb-8 text-[clamp(26px,7vw,34px)] leading-[1.25] lg:text-[44px] tracking-[-0.03em]">
            {sentence.before}
            {solved ? (
              <span className="rounded-[4px] bg-olive-soft px-1 text-olive">
                {moment.choice.right}
              </span>
            ) : (
              <span
                className="inline-block min-w-[3.5em] border-b-2 border-ink align-baseline"
                aria-label="blank"
              >
                &nbsp;
              </span>
            )}
            {sentence.after}
          </p>
        ) : (
          <p className="serif mb-8 text-[clamp(28px,7vw,40px)] leading-[1.25]">
            &ldquo;{moment.said}&rdquo;
          </p>
        )}

        <div
          className={`flex ${isAnswer ? "flex-col" : "flex-wrap"} gap-3`}
          role="group"
          aria-label="Choices"
        >
          {options.map((key) => {
            const text = moment.choice[key];
            const chosen = picked === key;
            return (
              <button
                key={key}
                onClick={() => setPicked(key)}
                disabled={solved}
                aria-pressed={chosen}
                className={`flex items-center justify-between gap-3 rounded-[7px] border text-left transition-colors ${
                  isAnswer
                    ? "px-4 py-3 text-[16px]"
                    : "min-w-[110px] px-5 py-3 text-[20px]"
                } ${chosen && key === "right" ? "border-olive bg-olive-soft text-olive" : chosen ? "border-bad text-bad" : "border-[#b9b6ae] hover:bg-tint"} disabled:cursor-default disabled:opacity-100`}
              >
                <span>{isAnswer ? `“${text}”` : text}</span>
                {chosen && key === "right" && (
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 20 20"
                    className="shrink-0"
                    aria-label="Correct"
                  >
                    <circle cx="10" cy="10" r="10" fill="var(--olive)" />
                    <path
                      d="m5.5 10 3 3 6-6"
                      className="fill-none stroke-white stroke-2"
                    />
                  </svg>
                )}
              </button>
            );
          })}
        </div>

        <p className="mt-4 min-h-6 text-[15px]" aria-live="polite">
          {picked === "wrong" && (
            <span className="text-bad">
              That&apos;s what you said. Try the other one.
            </span>
          )}
          {solved && (
            <span className="text-olive">Yes, that&apos;s the change.</span>
          )}
        </p>

        {solved && (
          <>
            <button
              onClick={() => setShowWhy((v) => !v)}
              aria-expanded={showWhy}
              className="mt-2 py-1 text-[15px] underline underline-offset-[5px]"
            >
              {showWhy ? "Hide why" : "Show me why"}
            </button>
            {showWhy && (
              <p className="mt-2 max-w-[60ch] text-[16px] text-muted">
                {moment.why}
              </p>
            )}
            <div className="mt-8">
              <button
                onClick={onNext}
                className="inline-flex min-h-12 items-center rounded-[7px] bg-ink px-[22px] font-medium text-white hover:bg-[#41413e]"
              >
                Say it again
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}

interface DrillResult {
  scores: { pronunciation: number };
  words: ScoredWord[];
}

function Retry({
  moment,
  sessionId,
  clipSrc,
  onDone,
}: {
  moment: Moment;
  sessionId: string;
  clipSrc: string | null;
  onDone: () => void;
}) {
  const target = retryText(moment);
  const [result, setResult] = useState<DrillResult | null>(null);
  const [mine, setMine] = useState<string | null>(null);

  // Free the local recording when it's replaced or the page closes.
  useEffect(() => () => void (mine && URL.revokeObjectURL(mine)), [mine]);

  const rec = useRecorder({
    maxSeconds: 30,
    onDone: async (wav) => {
      setMine(URL.createObjectURL(wav));
      const body = new FormData();
      body.append("audio", wav, "retry.wav");
      body.append("text", target);
      body.append("sessionId", sessionId);
      body.append("momentIndex", String(moment.index));
      const res = await fetch("/api/drills", { method: "POST", body });
      const json = await res.json();
      if (!res.ok)
        throw new Error(json.error || "Scoring didn't work. Try again.");
      setResult(json);
      rec.reset();
    },
  });

  const aligned = result ? alignToSentence(target, result.words) : null;
  // Share of the sentence said clearly: skipped words count against it, unlike the raw pronunciation score.
  const clarity = aligned
    ? aligned.filter((w) => w.errorType !== "Omission" && w.accuracy >= 80)
        .length / aligned.length
    : null;

  return (
    <>
      <Heading first="Make it yours." art={false} />
      <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:self-center">
        <div className="mb-6">
          {result ? (
            <ScoredSentence
              key={mine ?? "result"}
              text={target}
              words={result.words}
              recording={mine}
              className="serif max-w-[24em] text-[clamp(22px,6vw,28px)] leading-[1.35] tracking-[-0.03em] lg:text-[36px]"
            />
          ) : (
            <p className="serif max-w-[24em] text-[clamp(22px,6vw,28px)] leading-[1.25] tracking-[-0.03em] lg:text-[36px]">{target}</p>
          )}
        </div>

        <div className="flex max-w-[560px] flex-col gap-4">
          {clipSrc && (
            <div>
              <p className="mb-1 text-[14px] text-muted">
                You, in the recording
              </p>
              <AudioClip
                compact
                src={clipSrc}
                label="what you said in the recording"
              />
            </div>
          )}
          <div>
            <p className="mb-1 text-[14px] text-muted">Example</p>
            <AudioClip compact src={speech(target)} label="the example" />
          </div>
          {mine && (
            <div>
              <p className="mb-1 text-[14px] text-muted">
                Your retry
                {clarity !== null
                  ? ` · ${clarity >= 0.85 ? "clear" : clarity >= 0.6 ? "nearly there" : "some words were missed, try again"}`
                  : ""}
              </p>
              <AudioClip compact src={mine} label="your retry" />
            </div>
          )}
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-5">
          {rec.state === "recording" ? (
            <button
              onClick={rec.stop}
              className="flex min-h-12 items-center gap-3 rounded-[7px] bg-bad px-5 font-medium text-white"
              aria-label="Stop recording"
            >
              <span className="flex h-4 items-end gap-0.5" aria-hidden>
                {[0.6, 1, 0.75].map((m, i) => (
                  <span
                    key={i}
                    className="w-[3px] rounded-full bg-white"
                    style={{ height: `${Math.max(25, rec.level * 100 * m)}%` }}
                  />
                ))}
              </span>
              Stop {formatSeconds(rec.seconds)}
            </button>
          ) : rec.state === "processing" ? (
            <span className="flex min-h-12 items-center text-muted">
              Listening…
            </span>
          ) : (
            <button
              onClick={rec.start}
              className="flex min-h-12 items-center gap-3 rounded-[7px] bg-ink px-5 font-medium text-white hover:bg-[#41413e]"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                className="fill-none stroke-current stroke-2"
                aria-hidden
              >
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
              {mine ? "Record again" : "Record"}
            </button>
          )}
          {result ? (
            <button
              onClick={onDone}
              className="py-2 text-[15px] underline underline-offset-[5px]"
            >
              Finish
            </button>
          ) : (
            rec.state !== "recording" && (
              <button
                onClick={onDone}
                className="py-2 text-[15px] text-muted underline underline-offset-[5px]"
              >
                Can&apos;t speak now
              </button>
            )
          )}
        </div>
        {rec.error && (
          <p className="mt-3 text-bad" role="alert">
            {rec.error}
          </p>
        )}
      </div>
    </>
  );
}

function Done({
  sessionId,
  moment,
  nextHref,
}: {
  sessionId: string;
  moment: Moment;
  nextHref: string | null;
}) {
  // Reaching the end counts as practising it, with or without a scored retry. "Next" waits for it to be saved, so the
  // path never sends you back to the moment you just finished.
  const router = useRouter();
  const saved = useRef<Promise<unknown> | null>(null);
  useEffect(() => {
    saved.current = fetch(`/api/sessions/${sessionId}/moments/${moment.index}`, { method: "POST" }).catch(() => {});
  }, [sessionId, moment.index]);
  return (
    <>
      <Heading first="One step" second="clearer." />
      <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:self-center">
        <p className="mb-2 text-[16px] text-muted">You practised</p>
        <p className="serif mb-8 max-w-[24em] text-[clamp(24px,6vw,34px)] leading-[1.25]">
          &ldquo;{retryText(moment)}&rdquo;
        </p>
        <div className="flex flex-wrap items-center gap-6">
          {nextHref ? (
            <Link
              href={nextHref}
              onClick={async (e) => {
                e.preventDefault();
                await saved.current;
                router.push(nextHref);
              }}
              className="inline-flex min-h-12 items-center rounded-[7px] bg-ink px-[22px] font-medium text-white hover:bg-[#41413e]"
            >
              Next moment
            </Link>
          ) : (
            <Link
              href="/"
              className="inline-flex min-h-12 items-center rounded-[7px] bg-ink px-[22px] font-medium text-white hover:bg-[#41413e]"
            >
              Back to today
            </Link>
          )}
          <Link
            href={`/sessions/${sessionId}?m=${moment.index}`}
            className="py-2 text-[15px] underline underline-offset-[5px]"
          >
            Back to the recording
          </Link>
        </div>
      </div>
    </>
  );
}
