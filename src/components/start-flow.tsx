"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { MicButton } from "./mic-button";
import { LevelScale } from "./level-scale";
import { Artwork, PrimaryButton } from "./gallery";
import { LimitNotice, type LimitInfo } from "./limit-notice";
import { OpenInBrowser } from "./open-in-browser";
import { PausedStep } from "./paused-step";
import { ProcessingStatus } from "./processing-status";
import { PauseIcon, PlayIcon, useClipAudio, useSpeech } from "./hear-button";
import { formatSeconds, useRecorder } from "@/lib/audio/use-recorder";
import { ANYTHING, REASONS, SECOND_TOPICS, warmUpTopics, type Reason, type ReasonId } from "@/lib/onboarding/reasons";
import { levelFor, type LevelCode } from "@/lib/levels";
import type { Refusal } from "@/lib/limits";

/**
 * "Getting to know you" (approved screens 19 to 25), one screen per step: why you're here, a relaxed warm-up talk,
 * a polite second ask if Talk needs more, "Listen to this bit" in your own voice, "Now try it like this", "Nailed
 * it", and your level from everything you said. Then the path. The server keeps where you are (api/start), so
 * leaving and coming back picks up at the same step. Skip, on every step but the last, leaves all of it for good.
 */

export interface StartFix {
  lessonId: string;
  step: number;
  clip: string | null;
  said: string;
  wrong: string;
  say: string;
  right: string;
  title: string;
  why: string;
}

type Status =
  | { kind: "none" }
  | { kind: "listening"; sessionId: string }
  | { kind: "again"; reason: "short"; message: string }
  | { kind: "again"; reason: "clear" }
  | { kind: "again"; reason: "ours" }
  | { kind: "fix"; fix: StartFix }
  | { kind: "level" };

export interface StartData {
  state: { reason: ReasonId | null; own: string | null; sessions: string[]; fixed: boolean; done: boolean };
  status: Status;
  level: string | null;
}

type Step =
  | { name: "why" }
  | { name: "warm" }
  | { name: "listening"; sessionId: string }
  | { name: "again"; reason: "short" | "clear" | "ours" }
  | { name: "listen"; fix: StartFix }
  | { name: "try"; fix: StartFix }
  | { name: "nailed"; fix: StartFix }
  | { name: "level" };

const ORDER: Step["name"][] = ["why", "warm", "again", "listen", "try", "nailed", "level"];
const position = (s: Step) => (s.name === "listening" ? 2 : ORDER.indexOf(s.name));

/** Where to start from what the server knows. */
function stepFrom(d: StartData): Step {
  const { state, status } = d;
  if (state.fixed) return { name: "level" };
  if (status.kind === "listening") return { name: "listening", sessionId: status.sessionId };
  if (status.kind === "again") return { name: "again", reason: status.reason };
  if (status.kind === "fix") return { name: "listen", fix: status.fix };
  if (status.kind === "level") return { name: "level" };
  return state.reason ? { name: "warm" } : { name: "why" };
}

export function StartFlow({ initial, guest, email, refusal, label }: {
  initial: StartData;
  guest: boolean;
  /** Their account's address, or null for a guest. */
  email: string | null;
  /** A limit that would refuse a recording now: said before they talk. */
  refusal: Refusal | null;
  /** The post they came from, for "Open Talk in Safari". */
  label: string | null;
}) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [step, setStep] = useState<Step>(() => stepFrom(initial));
  const [lastTopic, setLastTopic] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);

  const refresh = useCallback(async (): Promise<StartData | null> => {
    const res = await fetch("/api/start", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return null;
    const next = (await res.json()) as StartData;
    setData(next);
    return next;
  }, []);

  // Free recordings are paused: nothing to record, so the steps that ask for a talk give way to when they're back.
  const paused = refusal?.until && (step.name === "why" || step.name === "warm" || step.name === "again") ? refusal.until : null;

  const back = (() => {
    if (paused) return null;
    if (step.name === "warm") return () => setStep({ name: "why" });
    if (step.name === "try") return () => setStep({ name: "listen", fix: step.fix });
    return null;
  })();

  return (
    <div className="flex min-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col">
      <header className="flex h-[72px] items-center justify-between lg:h-[88px]">
        <div className="flex items-center gap-1">
          {back ? (
            <button onClick={back} aria-label="Back" className="-ml-3 grid h-11 w-11 place-items-center rounded-full hover:bg-tint">
              <svg width="11" height="19" viewBox="0 0 12 20" aria-hidden className="fill-none stroke-ink stroke-[1.7]">
                <path d="m9.5 2-7.5 8 7.5 8" />
              </svg>
            </button>
          ) : (
            <span className="-ml-3 w-3" />
          )}
          <span className="text-[19px] font-medium tracking-[-0.01em]">Getting to know you</span>
        </div>
        {/* The last step has one button and it leaves, so there's nothing to skip. */}
        {step.name !== "level" && <SkipStart guest={guest} recording={recording} />}
      </header>
      <Progress at={position(step)} />

      <div key={paused ? "paused" : step.name} className="step-in flex flex-1 flex-col pt-6 pb-4 lg:mx-auto lg:w-full lg:max-w-[560px] lg:pt-10">
        {paused && <PausedStep until={paused} email={email} />}
        {!paused && step.name === "why" && (
          <Why
            onPick={async (id, own) => {
              await fetch("/api/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reason", reason: id, own }) });
              setData((d) => ({ ...d, state: { ...d.state, reason: id, own: own ?? null } }));
              setStep({ name: "warm" });
            }}
          />
        )}
        {!paused && step.name === "warm" && (
          <WarmUp
            refusal={refusal}
            label={label}
            reason={data.state.reason}
            own={data.state.own}
            onRecording={setRecording}
            onSent={(sessionId, topic) => {
              setLastTopic(topic);
              setStep({ name: "listening", sessionId });
            }}
          />
        )}
        {step.name === "listening" && (
          <ProcessingStatus
            id={step.sessionId}
            title="Listening to you."
            onDone={async () => {
              const next = await refresh();
              if (next) setStep(stepFrom(next));
            }}
          />
        )}
        {!paused && step.name === "again" && (
          <SecondAsk
            refusal={refusal}
            label={label}
            reason={step.reason}
            lastTopic={lastTopic}
            onRecording={setRecording}
            onSent={(sessionId, topic) => {
              setLastTopic(topic);
              setStep({ name: "listening", sessionId });
            }}
          />
        )}
        {step.name === "listen" && <Listen fix={step.fix} onNext={() => setStep({ name: "try", fix: step.fix })} />}
        {step.name === "try" && (
          <TryIt
            label={label}
            fix={step.fix}
            onRecording={setRecording}
            onDone={async (clear) => {
              await fetch("/api/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "fixed" }) });
              await refresh();
              setStep(clear ? { name: "nailed", fix: step.fix } : { name: "level" });
            }}
          />
        )}
        {step.name === "nailed" && <Nailed fix={step.fix} onNext={() => setStep({ name: "level" })} />}
        {step.name === "level" && (
          <Level
            code={data.level}
            onNext={async () => {
              await fetch("/api/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "done" }) });
              router.push("/path?welcome=1");
            }}
          />
        )}
      </div>
    </div>
  );
}

/**
 * Skip: out of all the steps at once. A guest is asked one thing, because the way out differs: people with an account
 * go to sign in, everyone else goes straight to Today. A new account is signed in already, so nothing is asked, unless
 * a recording is running and would be lost.
 */
function SkipStart({ guest, recording }: { guest: boolean; recording: boolean }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  // Next keeps a page you have left in the document, hidden: a modal left open there blocks the next page.
  useEffect(() => {
    const el = dialog.current;
    return () => el?.close();
  }, []);

  async function skip() {
    setState("busy");
    const res = await fetch("/api/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "skip" }) }).catch(() => null);
    if (!res?.ok) {
      setState("failed");
      if (!dialog.current?.open) dialog.current?.showModal();
      return;
    }
    dialog.current?.close();
    router.replace("/");
  }

  const secondary = "inline-flex min-h-[52px] items-center justify-center rounded-[7px] border border-[#b9b6ae] px-[22px] text-[17px] font-medium hover:bg-tint disabled:opacity-45";
  return (
    <>
      <button
        type="button"
        disabled={state === "busy"}
        onClick={() => (guest || recording ? dialog.current?.showModal() : skip())}
        className="inline-flex h-11 items-center justify-center rounded-[7px] bg-ink px-5 text-[16px] font-medium text-white hover:bg-[#41413e] disabled:opacity-45"
      >
        Skip
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="skip-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close(); // a tap outside the sheet
        }}
        className="mx-auto mt-auto mb-0 w-full max-w-[560px] rounded-t-[22px] bg-paper p-0 text-ink shadow-[0_-20px_48px_-24px_rgba(0,0,0,0.45)] backdrop:bg-[#29292966] lg:mb-auto lg:max-w-[460px] lg:rounded-[22px]"
      >
        <div className="flex flex-col gap-3 px-6 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <h2 id="skip-title" className="serif text-[36px] italic">
            {guest ? "Have you used Talk before?" : "Skip all this?"}
          </h2>
          {recording && <p className="text-[15px] text-muted">You&apos;re recording. If you leave now, what you&apos;ve said so far won&apos;t be saved.</p>}
          {state === "failed" && (
            <p className="text-[15px] text-bad" role="alert">
              That didn&apos;t work. Try again.
            </p>
          )}
          {guest ? (
            <>
              {/* A button, not a link: while recording, links ask again before leaving (use-recorder), and this sheet has said it. */}
              <PrimaryButton
                type="button"
                className="mt-1"
                onClick={() => {
                  dialog.current?.close();
                  router.push("/login?next=/");
                }}
              >
                Yes, sign me in
              </PrimaryButton>
              <button type="button" onClick={skip} disabled={state === "busy"} className={secondary}>
                No, just let me look around
              </button>
            </>
          ) : (
            <PrimaryButton type="button" className="mt-1" onClick={skip} disabled={state === "busy"}>
              Skip to Today
            </PrimaryButton>
          )}
          <button type="button" onClick={() => dialog.current?.close()} className="self-center py-1 text-[15px] underline underline-offset-[5px]">
            Keep going
          </button>
        </div>
      </dialog>
    </>
  );
}

function Progress({ at }: { at: number }) {
  return (
    <div className="flex gap-1.5" aria-label={`Step ${at + 1} of ${ORDER.length}`} role="progressbar" aria-valuenow={at + 1} aria-valuemin={1} aria-valuemax={ORDER.length}>
      {ORDER.map((_, i) => (
        <span key={i} className={`h-[3px] flex-1 rounded-full transition-colors ${i < at ? "bg-ink" : i === at ? "bg-[#a9a69e]" : "bg-tint-strong"}`} />
      ))}
    </div>
  );
}

function Title({ eyebrow, children, sub }: { eyebrow?: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <div>
      {eyebrow && <p className="mb-2 text-[13px] font-semibold tracking-[0.12em] text-olive uppercase">{eyebrow}</p>}
      <h1 className="serif text-[clamp(36px,10vw,46px)] italic lg:text-[56px]">{children}</h1>
      {sub && <p className="mt-4 text-[17px] text-muted">{sub}</p>}
    </div>
  );
}

// --- 19. Why are you here? ---------------------------------------------------------------------------------------

/**
 * Why they're here: eight reasons, or their own words under "Something else" (Continue appears once something is
 * typed), or "I'm not sure yet", so nobody is stuck on this step.
 */
function Why({ onPick }: { onPick: (id: ReasonId, own?: string) => Promise<void> }) {
  const [busy, setBusy] = useState<ReasonId | "unsure" | null>(null);
  const [own, setOwn] = useState("");
  const typed = own.trim();
  async function pick(id: ReasonId, mark: ReasonId | "unsure", words?: string) {
    setBusy(mark);
    await onPick(id, words).catch(() => setBusy(null));
  }
  return (
    <div className="flex flex-col gap-7">
      <Title>What would you like to speak better for?</Title>
      <ul className="grid grid-cols-2 gap-2.5">
        {REASONS.filter((r) => r.id !== "other").map((r) => (
          <li key={r.id}>
            <button
              disabled={Boolean(busy)}
              onClick={() => pick(r.id, r.id)}
              className={`flex h-full min-h-[96px] w-full flex-col items-start justify-between gap-3 rounded-[14px] p-3.5 text-left text-[16px] transition-colors ${busy === r.id ? "bg-ink text-white" : "bg-tint hover:bg-tint-strong"}`}
            >
              <span className={`grid h-10 w-10 place-items-center rounded-full ${busy === r.id ? "bg-white/15" : "bg-paper"}`}>
                <ReasonIcon name={r.icon} />
              </span>
              {r.label}
            </button>
          </li>
        ))}
      </ul>
      <form
        className="-mt-3 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (typed && !busy) pick("other", "other", typed);
        }}
      >
        <input
          value={own}
          onChange={(e) => setOwn(e.target.value)}
          maxLength={120}
          disabled={Boolean(busy)}
          aria-label="Something else"
          placeholder="Something else? Type it here"
          className="min-h-[54px] rounded-[14px] bg-white px-4 text-[16px] shadow-[inset_0_0_0_1.5px_var(--line)] outline-none placeholder:text-muted focus:shadow-[inset_0_0_0_1.5px_var(--ink)]"
        />
        {typed && <PrimaryButton disabled={Boolean(busy)}>{busy === "other" ? "Saving…" : "Continue"}</PrimaryButton>}
      </form>
      <button type="button" disabled={Boolean(busy)} onClick={() => pick("other", "unsure")} className="-mt-2 self-center py-1 text-[16px] text-olive underline underline-offset-[5px]">
        {busy === "unsure" ? "One moment…" : "I'm not sure yet"}
      </button>
    </div>
  );
}

function ReasonIcon({ name }: { name: Reason["icon"] }) {
  const paths: Record<Reason["icon"], ReactNode> = {
    laptop: <path d="M5 6h14v9H5zM3 18h18" />,
    briefcase: <path d="M4 8h16v11H4zM9 8V5h6v3" />,
    screen: <path d="M4 4h16v11H4zM12 15v4M8 20h8" />,
    cap: <path d="m2 9 10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5" />,
    pen: <path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />,
    plane: <path d="M21 3 3 10l7 3 3 7z" />,
    people: <path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6M18 15c2 .6 3 2.4 3 5" />,
    home: <path d="M4 11 12 4l8 7v9H4zM10 20v-5h4v5" />,
    more: <path d="M6 12h.01M12 12h.01M18 12h.01" />,
  };
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden className={`fill-none stroke-current ${name === "more" ? "stroke-[3]" : "stroke-[1.6]"}`} strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

// --- 20 and 21. The warm-up talk, and the polite second ask --------------------------------------------------------

function TopicList({ options, value, onChange, onMore }: { options: string[]; value: string; onChange: (t: string) => void; onMore?: () => void }) {
  return (
    <div className="flex flex-col gap-2" role="radiogroup" aria-label="Topic">
      {options.map((t) => {
        const on = t === value;
        return (
          <button
            key={t}
            role="radio"
            aria-checked={on}
            onClick={() => onChange(t)}
            className={`flex min-h-12 items-center gap-3 rounded-[12px] px-4 py-2.5 text-left text-[16px] ${on ? "bg-paper font-medium shadow-[inset_0_0_0_1.5px_var(--ink)]" : "bg-tint hover:bg-tint-strong"}`}
          >
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${on ? "bg-ink" : "border border-[#a9a69e]"}`} aria-hidden />
            {t}
          </button>
        );
      })}
      {onMore && (
        <button onClick={onMore} className="mt-1 flex items-center gap-2 self-start py-1.5 text-[15px] underline underline-offset-[5px]">
          <svg width="15" height="15" viewBox="0 0 24 24" className="fill-none stroke-current stroke-2" aria-hidden>
            <path d="M4 7h11l-3-3M20 17H9l3 3" />
          </svg>
          Other topics
        </button>
      )}
    </div>
  );
}

type BeforeTalking = { refusal: Refusal | null; label: string | null; /** Skip says what is lost while a recording runs. */ onRecording: (on: boolean) => void };

/** Tells the header when a recording starts and ends, also when its step goes away. */
function useTellRecording(on: boolean, tell: (on: boolean) => void) {
  useEffect(() => {
    if (!on) return;
    tell(true);
    return () => tell(false);
  }, [on, tell]);
}

/** Talk for at least this long before you can finish: enough for a useful first look. */
const MIN_SECONDS = 30;

function Speak({ topic, onSent, hint, refusal, label, onRecording }: { topic: string | null; onSent: (sessionId: string, topic: string | null) => void; hint: string } & BeforeTalking) {
  const [limit, setLimit] = useState<LimitInfo | null>(null);
  const rec = useRecorder({
    maxSeconds: 5 * 60,
    onDone: async (wav) => {
      const body = new FormData();
      body.append("audio", wav, "warm-up.wav");
      body.append("source", "practice");
      if (topic) body.append("topic", topic);
      const res = await fetch("/api/sessions", { method: "POST", body });
      const json = await res.json();
      setLimit(json.limit ?? null);
      if (!res.ok) throw new Error(json.error || "That didn't send. Try again.");
      await fetch("/api/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "warm-up", sessionId: json.id }) });
      onSent(json.id, topic);
    },
  });
  const recording = rec.state === "recording";
  const sending = rec.state === "processing";
  useTellRecording(recording, onRecording);
  const tooShort = recording && rec.seconds < MIN_SECONDS;
  if (refusal) {
    return (
      <div className="mt-auto flex justify-center pt-8">
        <LimitNotice message={refusal.message} action={refusal.action} />
      </div>
    );
  }
  return (
    <div className="mt-auto flex flex-col items-center gap-3 pt-8">
      {rec.blockedIn && <OpenInBrowser where={rec.blockedIn} reason="mic-blocked" label={label} onStay={rec.reset} stay="Try the microphone again" />}
      {rec.error && limit ? (
        <LimitNotice message={rec.error} action={limit.action} />
      ) : rec.error ? (
        <p className="max-w-sm text-center text-[15px] text-bad" role="alert">
          {rec.error}
        </p>
      ) : null}
      <MicButton
        large
        recording={recording}
        level={rec.level}
        busy={sending}
        disabled={tooShort}
        label={recording ? "Finish" : "Start talking"}
        onClick={recording ? rec.stop : rec.start}
      />
      <p className="relative z-10 h-5 text-center text-[14px] text-muted tabular-nums" role="status">
        {sending ? "Sending…" : recording ? (tooShort ? `${formatSeconds(rec.seconds)} · keep going for ${MIN_SECONDS - rec.seconds}s` : `${formatSeconds(rec.seconds)} · tap to finish`) : hint}
      </p>
    </div>
  );
}

function WarmUp({ reason, own, onSent, ...before }: { reason: ReasonId | null; own: string | null; onSent: (sessionId: string, topic: string | null) => void } & BeforeTalking) {
  const [round, setRound] = useState(0);
  // What they typed under "Something else" comes first, ready to talk about.
  const [topic, setTopic] = useState(own ?? ANYTHING);
  const options = [ANYTHING, ...(own && round === 0 ? [own] : []), ...warmUpTopics(reason, round)];
  return (
    <div className="flex flex-1 flex-col gap-6">
      <Title eyebrow="Let's warm up" sub="No right or wrong answers. Just talk to me like you would to a friend.">
        Talk about anything you like.
      </Title>
      <TopicList
        options={options}
        value={options.includes(topic) ? topic : ANYTHING}
        onChange={setTopic}
        onMore={() => {
          setRound((r) => r + 1);
          setTopic(ANYTHING);
        }}
      />
      <Speak topic={topic === ANYTHING ? null : topic} onSent={onSent} hint="Tap and talk for a minute" {...before} />
    </div>
  );
}

const SAME = "Keep going on the same topic";

function SecondAsk({ reason, lastTopic, onSent, ...before }: { reason: "short" | "clear" | "ours"; lastTopic: string | null; onSent: (sessionId: string, topic: string | null) => void } & BeforeTalking) {
  const clear = reason === "clear";
  const [round, setRound] = useState(0);
  const first = clear ? HARDER : [SAME, ANYTHING, ...SECOND_TOPICS.slice(0, 2)];
  const pool = clear ? HARDER : [...SECOND_TOPICS, ...warmUpTopics(null, round + 1)];
  const options = round === 0 ? first : clear ? rotate(HARDER, round) : [SAME, ANYTHING, ...pool.slice((round * 2) % pool.length, (round * 2) % pool.length + 2)];
  const [topic, setTopic] = useState(options[0]);
  const chosen = topic === SAME ? lastTopic : topic === ANYTHING ? null : topic;
  return (
    <div className="flex flex-1 flex-col gap-6">
      {clear ? (
        <Title eyebrow="That was clear" sub="Nothing worth fixing in that one. Here's something that asks a little more of you.">
          Let&apos;s try a harder one.
        </Title>
      ) : reason === "ours" ? (
        <Title eyebrow="Our mistake" sub="That one didn't come through because of a problem on our side, not anything you did. It doesn't count as a try. Same topic or a new one, as you like.">
          Sorry, once more?
        </Title>
      ) : (
        <Title eyebrow="Thank you" sub="Sorry to ask again. I just need a little more to get it right. Same topic or a new one, as you like.">
          Let&apos;s hear you one last time.
        </Title>
      )}
      <TopicList
        options={options.slice(0, 4)}
        value={options.includes(topic) ? topic : options[0]}
        onChange={setTopic}
        onMore={() => {
          setRound((r) => r + 1);
        }}
      />
      <Speak topic={chosen} onSent={onSent} hint="Tap and talk for a minute" {...before} />
    </div>
  );
}

const HARDER = [
  "A decision you'd make differently now, and why",
  "Explain how something you use every day works",
  "Something people often get wrong about your job or studies",
  "Convince me to try your favourite hobby",
  "A problem in your town and how you'd fix it",
  "What makes a good teacher, or a good boss",
];
const rotate = <T,>(xs: T[], n: number) => xs.map((_, i) => xs[(i + n * 4) % xs.length]);

// --- 22 and 23. Hear the slip in your own voice, then say it the clearer way ----------------------------------------

/** The sentence with one part marked: the slip in red, or the fix in olive. */
function Marked({ text, part, tone }: { text: string; part: string; tone: "bad" | "good" }) {
  const i = text.toLowerCase().indexOf(part.toLowerCase());
  const mark = tone === "bad" ? "bg-bad-soft text-bad" : "bg-olive-soft text-olive";
  return (
    <p className="serif text-[clamp(28px,8vw,36px)] leading-[1.25] tracking-[-0.02em] lg:text-[40px]">
      “
      {i < 0 ? (
        text
      ) : (
        <>
          {text.slice(0, i)}
          <mark className={`rounded-[6px] px-1 ${mark}`}>{text.slice(i, i + part.length)}</mark>
          {text.slice(i + part.length)}
        </>
      )}
      ”
    </p>
  );
}

function PlayRow({ playing, onClick, label, dark }: { playing: boolean; onClick: () => void; label: string; dark: boolean }) {
  return (
    <button onClick={onClick} className="flex items-center gap-4 self-start py-1" aria-label={playing ? `Stop ${label.toLowerCase()}` : `Play ${label.toLowerCase()}`}>
      <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full ${dark ? "bg-ink text-white" : "border border-[#b9b6ae] text-ink"}`}>
        {playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
      </span>
      <span className="text-[15px] text-muted">{label}</span>
    </button>
  );
}

function Arrow({ onClick, label, disabled }: { onClick: () => void; label: string; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={label} className="grid h-14 w-14 place-items-center rounded-full bg-ink text-white hover:bg-[#41413e] disabled:opacity-40">
      <svg width="20" height="20" viewBox="0 0 24 24" className="fill-none stroke-current stroke-2" aria-hidden>
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </button>
  );
}

function Listen({ fix, onNext }: { fix: StartFix; onNext: () => void }) {
  const own = useClipAudio(fix.clip ?? "");
  return (
    <div className="flex flex-1 flex-col gap-8">
      <Title>Listen to this bit.</Title>
      <Marked text={fix.said} part={fix.wrong} tone="bad" />
      {fix.clip ? <PlayRow playing={own.playing} onClick={own.toggle} label="You, a minute ago" dark /> : <p className="text-[15px] text-muted">{fix.why}</p>}
      <div className="mt-auto flex items-end justify-between gap-4">
        <p className="max-w-[30ch] text-[15px] text-muted">{fix.clip ? fix.why : ""}</p>
        <Arrow onClick={onNext} label="Next" />
      </div>
    </div>
  );
}

interface Attempt {
  ok: boolean;
  say: string;
  attemptId: string;
}

function TryIt({ fix, label, onRecording, onDone }: { fix: StartFix; label: string | null; onRecording: (on: boolean) => void; onDone: (clear: boolean) => Promise<void> }) {
  const voice = useSpeech(fix.say);
  const [result, setResult] = useState<Attempt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState<LimitInfo | null>(null);
  const [saving, setSaving] = useState(false);
  const [tries, setTries] = useState(0);

  const keep = async (a: Attempt) => {
    setSaving(true);
    const res = await fetch(`/api/chapters/${encodeURIComponent(fix.lessonId)}/steps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step: fix.step, attemptId: a.attemptId }),
    }).catch(() => null);
    if (!res?.ok) {
      setSaving(false);
      setError("That didn't save. Try once more.");
      return;
    }
    await onDone(a.ok);
  };

  const rec = useRecorder({
    maxSeconds: 45,
    onDone: async (wav) => {
      setError(null);
      const body = new FormData();
      body.append("audio", wav, "fix.wav");
      body.append("step", String(fix.step));
      const res = await fetch(`/api/chapters/${encodeURIComponent(fix.lessonId)}/attempt`, { method: "POST", body });
      const json = await res.json();
      rec.reset();
      if (!res.ok) {
        setLimit(json.limit ?? null);
        setError(json.error || "That didn't work. Try again.");
        return;
      }
      setTries((n) => n + 1);
      const a = { ok: Boolean(json.ok), say: String(json.say ?? ""), attemptId: String(json.attemptId) };
      setResult(a);
      if (a.ok) {
        navigator.vibrate?.([20, 40, 20]);
        await keep(a);
      }
    },
  });
  const recording = rec.state === "recording";
  const scoring = rec.state === "processing" || saving;
  useTellRecording(recording, onRecording);

  return (
    <div className="flex flex-1 flex-col gap-8">
      <Title>Now try it like this.</Title>
      <Marked text={fix.say} part={fix.right} tone="good" />
      <PlayRow playing={voice.playing} onClick={voice.toggle} label="Clear voice" dark={false} />
      <div className="mt-auto flex flex-col items-center gap-3 pt-6">
        {rec.blockedIn && <OpenInBrowser where={rec.blockedIn} reason="mic-blocked" label={label} onStay={rec.reset} stay="Try the microphone again" />}
        {error && limit ? <LimitNotice message={error} action={limit.action} /> : null}
        <MicButton
          large
          recording={recording}
          level={rec.level}
          busy={scoring}
          label={recording ? "Finish" : result ? "Try again" : "Say it"}
          onClick={recording ? rec.stop : rec.start}
        />
        <p className="relative z-10 min-h-5 max-w-[34ch] text-center text-[14px] text-muted" role="status">
          {scoring
            ? "Listening…"
            : recording
              ? `${formatSeconds(rec.seconds)} · tap when you're done`
              : error && !limit
                ? <span className="text-bad">{error}</span>
                : result && !result.ok
                  ? result.say || "Close. Have another go."
                  : "Tap and read it out at your normal speed"}
        </p>
        {error && limit && !recording && !scoring && (
          // Out of minutes before the try: they can still see their level and path (TAL-51), as after a missed try.
          <button onClick={() => onDone(false)} className="py-1 text-[15px] underline underline-offset-[5px]">
            Move on for now
          </button>
        )}
        {result && !result.ok && !recording && !scoring && tries >= 1 && !(error && limit) && (
          <button onClick={() => keep(result)} className="py-1 text-[15px] underline underline-offset-[5px]">
            {tries >= 2 ? "Keep going" : "Move on for now"}
          </button>
        )}
      </div>
    </div>
  );
}

// --- 24. Nailed it ---------------------------------------------------------------------------------------------------

function Nailed({ fix, onNext }: { fix: StartFix; onNext: () => void }) {
  useEffect(() => {
    navigator.vibrate?.(30);
  }, []);
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        <Sun />
        <h1 className="serif text-[clamp(48px,13vw,64px)] italic">Nailed it.</h1>
        <p className="text-[17px] text-muted">“{fix.right}”, said clearly.</p>
      </div>
      <PrimaryButton onClick={onNext} className="w-full">
        Continue
      </PrimaryButton>
    </div>
  );
}

/** The small win: an olive tick with rays around it (the screen's one olive touch). */
function Sun() {
  return (
    <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden className="token-pop">
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        const r1 = 44;
        const r2 = i % 2 ? 56 : 62;
        return <line key={i} x1={66 + r1 * Math.cos(a)} y1={66 + r1 * Math.sin(a)} x2={66 + r2 * Math.cos(a)} y2={66 + r2 * Math.sin(a)} stroke="#a9a69e" strokeWidth="4" strokeLinecap="round" />;
      })}
      <circle cx="66" cy="66" r="32" fill="var(--olive)" />
      <path d="m52 66 10 10 18-20" fill="none" stroke="white" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// --- 25. Here's where you are ----------------------------------------------------------------------------------------

function Level({ code, onNext }: { code: string | null; onNext: () => Promise<void> }) {
  const level = levelFor(code);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-1 flex-col gap-5">
      <div>
        <p className="mb-2 text-[13px] font-semibold tracking-[0.12em] text-olive uppercase">Here&apos;s where you are</p>
        <h1 className="serif text-[clamp(48px,13vw,64px)] italic lg:text-[72px]">
          {level?.band ?? "Finding your"}
          <span className="-mt-1 block font-sans text-[0.5em] font-normal tracking-[-0.035em] text-muted not-italic">{level ? "speaker" : "level"}</span>
        </h1>
      </div>
      <div className="grid min-h-[240px] flex-1 grid-cols-[1fr_76px] gap-4">
        <div className="flex flex-col justify-center">
          <LevelScale current={(level?.code as LevelCode) ?? null} note="You, today" />
        </div>
        <Artwork className="h-full min-h-[216px]" sizes="76px" position="40% 50%" />
      </div>
      <p className="text-[15px] text-muted">
        {level ? "From everything you told me today, fixes included. Your path is ready, made from how you talk." : "Your path is ready. Your level appears as I hear a little more of you."}
      </p>
      <PrimaryButton
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await onNext().catch(() => setBusy(false));
        }}
        className="w-full"
      >
        Let&apos;s see your path
      </PrimaryButton>
    </div>
  );
}
