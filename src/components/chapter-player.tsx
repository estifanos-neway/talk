"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRecorder } from "@/lib/audio/use-recorder";
import type { ClipRef } from "@/lib/curriculum/content";
import type { AttemptResult } from "@/lib/curriculum/judge";
import type {
  Bubble as BubbleData,
  PlayerStep,
  StepUI,
} from "@/lib/curriculum/player";
import type { ChapterPlayerView, FinishView, SavedStep } from "@/lib/curriculum/service";
import { STEP_LABEL } from "@/lib/curriculum/minutes";
import { setPageTitle } from "@/lib/nav-history";
import { playReward } from "@/lib/rewards/sound";
import { GoalRing } from "./goal-ring";
import { InviteSheet } from "./guest-cards";
import { LimitNotice, type LimitInfo } from "./limit-notice";
import { UpgradePrompt } from "./upgrade-prompt";
import { MicButton } from "./mic-button";
import { ScoredSentence } from "./scored-sentence";
import { playFailedForGood, watchPlaybackEnd } from "@/lib/audio/playback-end";
import { sayInBrowser } from "@/lib/audio/browser-voice";
import { scoringBack, whyUnscored, type Unscored } from "@/lib/limits/words";

const speech = (text: string) => `/api/speech?text=${encodeURIComponent(text)}`;

/** While a limit stops scoring, example voices come only from those already made, else from the browser's own voice. */
const FreeVoice = createContext(false);

type Foot = {
  text: string;
  tone: "ok" | "muted" | "bad";
  ready: boolean;
  /** A try below the bar: offer "Keep this score" instead of the arrow. */
  keep?: boolean;
  result?: Record<string, unknown>;
};
type Finish = Partial<Omit<FinishView, "finished" | "kept">> & {
  finished: boolean;
  kept: boolean;
  pills: AttemptResult["pills"];
};
const EMPTY: Foot = { text: "", tone: "muted", ready: false };

/**
 * The chapter player: one step at a time, each with a big title, one hint and one thing to do. A small round arrow
 * wakes up once the step is done. Spoken steps are scored on the server; after any try the user can try again or keep
 * that score and move on. The kept score is the step's result and joins the learner model. The last check ends the
 * chapter: passed, or with the kept score (then it comes back sooner).
 */
export function ChapterPlayer({ view }: { view: ChapterPlayerView }) {
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => setPageTitle(pathname, view.title), [pathname, view.title]);

  const n = view.steps.length;
  const firstOpen = view.steps.findIndex((_, i) => !view.done.includes(i));
  const [cur, setCur] = useState(firstOpen < 0 ? 0 : firstOpen);
  const [done, setDone] = useState<Set<number>>(() => new Set(view.done));
  const [results, setResults] = useState<Record<number, SavedStep>>(
    view.results,
  );
  const [foot, setFoot] = useState<Foot>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [finish, setFinish] = useState<Finish | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unscored, setUnscored] = useState<Unscored | null>(view.unscored ?? null);
  const lastPills = useRef<AttemptResult["pills"]>([]);
  const lastMeasure = useRef<AttemptResult["measure"]>(undefined);

  const step = view.steps[cur];
  const saved = useMemo(
    () => (done.has(cur) ? (results[cur] ?? { ok: true }) : null),
    [done, results, cur],
  );
  // Back on a finished step: it stays finished (its kept result shows) and the arrow goes on, unless a new try is made.
  const onFoot = useCallback(
    (f: Foot) =>
      setFoot(
        saved && !f.ready && !f.result
          ? {
              text: saved.say || "Done before.",
              tone: "muted",
              ready: true,
              result: { revisit: true },
            }
          : f,
      ),
    [saved],
  );

  const goTo = (i: number) => {
    setFoot(EMPTY);
    setError(null);
    setCur(i);
  };

  async function next(keeping = false) {
    if (!(foot.ready || (keeping && foot.keep)) || busy) return;
    setError(null);
    if (foot.result?.revisit) {
      if (step.checkpoint)
        setFinish({
          finished: Boolean(saved?.ok),
          kept: !saved?.ok,
          next: null,
          pills: saved?.pills ?? [],
        });
      else goTo(cur + 1);
      return;
    }
    setBusy(true);
    try {
      const { attemptId, ...result } = foot.result ?? { ok: true };
      const res = await fetch(
        `/api/chapters/${encodeURIComponent(view.id)}/steps`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ step: cur, result, attemptId, quick: view.moment?.quick ?? false }),
        },
      );
      const json = await res.json();
      if (!res.ok && json.scoring) {
        setUnscored(null);
        setFoot(EMPTY);
      }
      if (!res.ok) throw new Error(json.error || "Couldn't save that step.");
      setDone((d) => new Set(d).add(cur));
      setResults((r) => ({
        ...r,
        [cur]: {
          ok: Boolean(result.ok),
          pills: step.ui.type === "speak" && !result.unscored ? lastPills.current : undefined,
          measure: step.ui.type === "speak" && !result.unscored ? lastMeasure.current : undefined,
          say: foot.text,
        },
      }));
      if (step.checkpoint) {
        const f = json as FinishView;
        // Quick fixes go straight on to the next slip, in the same player.
        if (f.continueTo) {
          router.push(f.continueTo);
          return;
        }
        setFinish({ ...f, pills: f.unscored ? [] : lastPills.current });
      } else {
        goTo(cur + 1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that step.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <FreeVoice.Provider value={Boolean(unscored)}>
    <div className="screen-fixed flex flex-col">
      <div
        className={`flex flex-none items-center gap-[5px] ${finish ? "invisible" : ""}`}
        aria-label={`Step ${cur + 1} of ${n}`}
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={n}
        aria-valuenow={cur + 1}
      >
        {view.steps.map((_, i) => (
          <button
            key={i}
            disabled={
              i === cur ||
              !(done.has(i) || i < cur || (i === cur + 1 && done.has(cur))) ||
              busy
            }
            onClick={() => goTo(i)}
            aria-label={`Go to step ${i + 1}`}
            className={`flex-1 rounded-full transition-all duration-300 ${
              i === cur
                ? "h-[11px] bg-olive"
                : done.has(i) || i < cur
                  ? "h-[7px] bg-ink"
                  : "h-[7px] shadow-[inset_0_0_0_1.5px_var(--line)]"
            }`}
          />
        ))}
      </div>

      {!finish && <StepLine view={view} cur={cur} done={done} />}

      <div className="flex min-h-0 flex-1 flex-col pt-[18px] lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-[72px] lg:pt-9">
        <div className="flex min-h-0 flex-1 flex-col">
          {finish ? (
            <Done title={view.title} finish={finish} moment={Boolean(view.moment)} />
          ) : (
            <section key={cur} className="step-in flex min-h-0 flex-1 flex-col">
              <h1 className="serif mb-1.5 text-[clamp(30px,8.5vw,40px)] italic lg:text-[56px]">
                {step.title}
              </h1>
              <p className="text-[15px] text-muted">{step.hint}</p>
              {/* Where the material came from, for anyone who wants it. */}
              {view.source && (step.kind === "hear" || step.kind === "spot" || step.kind === "fix" || step.kind === "say") ? (
                <SourceNote text={view.source} />
              ) : (
                <div className="mb-4" />
              )}
              <div className="flex min-h-0 flex-1 flex-col justify-start gap-3.5 overflow-y-auto pt-1 lg:max-w-[560px] lg:pt-[18px]">
                <StepBody
                  chapterId={view.id}
                  index={cur}
                  step={step}
                  saved={saved}
                  unscored={unscored}
                  onUnscored={setUnscored}
                  onFoot={onFoot}
                  onPills={(p, m) => {
                    lastPills.current = p;
                    lastMeasure.current = m;
                  }}
                />
                {/* What Talk listens for here, without giving the answer away. */}
                {step.expect && <ExpectNote text={unscored ? step.expect.replace("We'll listen for", "Listen back for") : step.expect} />}
              </div>
              <div className="flex min-h-16 flex-none items-center justify-between gap-3.5 pt-2.5 lg:max-w-[560px]">
                {foot.keep && !error ? (
                  <button
                    onClick={() => next(true)}
                    disabled={busy}
                    className="py-3 text-[16px] font-medium underline underline-offset-[5px]"
                  >
                    Keep this score
                  </button>
                ) : (
                  <span
                    className={`text-[15px] ${error || foot.tone === "bad" ? "text-bad" : foot.tone === "ok" ? "font-medium text-ink" : "text-muted"}`}
                    role="status"
                  >
                    {error ?? foot.text}
                  </span>
                )}
                <button
                  onClick={() => next()}
                  disabled={!foot.ready || busy}
                  aria-label={step.checkpoint ? "Finish" : "Next"}
                  className="grid h-[60px] w-[60px] flex-none place-items-center rounded-full bg-ink text-white transition-[transform,opacity] hover:enabled:scale-105 disabled:cursor-default disabled:opacity-20"
                >
                  {busy ? <Spinner /> : <Arrow />}
                </button>
              </div>
            </section>
          )}
        </div>
        <div
          className="hidden rounded-[4px] bg-[url(/art/sky-and-fields.png)] bg-cover bg-[40%_50%] lg:block"
          aria-hidden
        />
      </div>
    </div>
    </FreeVoice.Provider>
  );
}

/**
 * Under the step bar: the step's short name and where it is ("Hear yourself · step 1 of 6"), and on the right how
 * long the lesson takes ("about 6 min" before starting, then "3 min left").
 */
function StepLine({ view, cur, done }: { view: ChapterPlayerView; cur: number; done: Set<number> }) {
  const n = view.steps.length;
  const started = done.size > 0 || cur > 0;
  const left = view.stepMinutes.reduce((sum, m, i) => (i >= cur && !done.has(i) ? sum + m : sum), 0);
  const total = view.stepMinutes.reduce((a, b) => a + b, 0);
  const minutes = Math.max(1, Math.round(started ? left : total));
  const where = view.moment?.position ? `${view.moment.position}, step ${cur + 1} of ${n}` : `step ${cur + 1} of ${n}`;
  return (
    <div className="mt-2.5 flex flex-none items-baseline justify-between gap-3 text-[13px] text-muted">
      <span className="min-w-0 truncate">
        <b className="font-semibold text-ink">{STEP_LABEL[view.steps[cur].kind]}</b> · {where}
      </span>
      <span className="shrink-0">{started ? `${minutes} min left` : `about ${minutes} min`}</span>
    </div>
  );
}

function ExpectNote({ text }: { text: string }) {
  return (
    <p className="flex flex-none items-start gap-2.5 rounded-[12px] bg-tint px-3.5 py-3 text-[14px] leading-snug">
      <svg width="15" height="15" viewBox="0 0 24 24" className="mt-px flex-none fill-none stroke-current stroke-[1.8] text-muted" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 7.5v.5" />
      </svg>
      {text}
    </p>
  );
}

function SourceNote({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-1 mb-3 text-[13px] text-muted">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center gap-1 py-1 underline-offset-4 hover:underline">
        Where&apos;s this from?
        <svg width="10" height="10" viewBox="0 0 12 12" className={`fill-none stroke-current stroke-[1.6] transition-transform ${open ? "rotate-180" : ""}`} aria-hidden>
          <path d="m2 4 4 4 4-4" />
        </svg>
      </button>
      {open && <p className="mt-0.5">{text}</p>}
    </div>
  );
}

function StepBody({
  chapterId,
  index,
  step,
  saved,
  unscored,
  onUnscored,
  onFoot,
  onPills,
}: {
  chapterId: string;
  index: number;
  step: PlayerStep;
  saved: SavedStep | null;
  unscored: Unscored | null;
  onUnscored: (u: Unscored) => void;
  onFoot: (f: Foot) => void;
  onPills: (p: AttemptResult["pills"], m?: AttemptResult["measure"]) => void;
}) {
  const ui = step.ui;
  switch (ui.type) {
    case "listen":
      return <Listen ui={ui} onFoot={onFoot} />;
    case "compare":
      return <Compare ui={ui} onFoot={onFoot} />;
    case "words":
      return <Words ui={ui} onFoot={onFoot} />;
    case "choose":
      return <Choose ui={ui} onFoot={onFoot} />;
    case "tap":
      return <Tap ui={ui} onFoot={onFoot} />;
    case "order":
      return <Order ui={ui} onFoot={onFoot} />;
    case "rounds":
      return <Rounds ui={ui} onFoot={onFoot} />;
    case "speak":
      return (
        <Speak
          ui={ui}
          chapterId={chapterId}
          index={index}
          saved={saved}
          unscored={unscored}
          onUnscored={onUnscored}
          onFoot={onFoot}
          onPills={onPills}
        />
      );
  }
}

// --- Steps --------------------------------------------------------------------------------------------------------

type UI<T extends StepUI["type"]> = Extract<StepUI, { type: T }>;

function Listen({
  ui,
  onFoot,
}: {
  ui: UI<"listen">;
  onFoot: (f: Foot) => void;
}) {
  const needsPlay = Boolean(ui.clip || ui.example);
  useEffect(() => {
    onFoot(
      needsPlay
        ? { ...EMPTY, text: "Tap play" }
        : { text: "", tone: "muted", ready: true },
    );
  }, [needsPlay, onFoot]);
  const played = () =>
    onFoot({
      text: ui.clip ? "That's how it went." : "That's how it can sound.",
      tone: "muted",
      ready: true,
    });
  // A moment from a recording: what was said, with the slip marked, and the user's own voice under it.
  if (ui.mark !== undefined && ui.said)
    return (
      <>
        {ui.question && <Bubble data={ui.question} />}
        <div>
          <div className="mb-1 text-[13px] text-muted">You said</div>
          <p className="serif text-[clamp(24px,6.5vw,30px)] leading-[1.25] tracking-[-0.02em]">
            “<Marked text={ui.said} part={ui.mark} tone="bad" />”
          </p>
        </div>
        {ui.clip && <ClipPlayer clip={ui.clip} label="what you said" onEnded={played} />}
      </>
    );
  return (
    <>
      {ui.question && <Bubble data={ui.question} />}
      {ui.clip ? (
        <div className="w-[86%] self-end rounded-[18px] rounded-br-[6px] bg-ink px-4 py-3.5 text-white">
          <div className="mb-1 text-[12px] opacity-70">You</div>
          <ClipPlayer
            clip={ui.clip}
            label="your answer"
            dark
            onEnded={played}
          />
        </div>
      ) : (
        ui.said && (
          <div className="w-[86%] self-end rounded-[18px] rounded-br-[6px] bg-ink px-4 py-3.5 text-white">
            <div className="mb-1 text-[12px] opacity-70">You said</div>
            <p className="serif text-[20px] leading-[1.25] tracking-[-0.015em]">
              “{ui.said}”
            </p>
          </div>
        )
      )}
      {ui.example && (
        <div className="rounded-[18px] bg-tint px-4 py-3.5">
          <div className="mb-2 text-[12px] text-muted">How it can sound</div>
          <ClipPlayer
            clip={{ url: speech(ui.example) }}
            label="the example"
            onEnded={played}
          />
          {ui.example.length <= 90 && (
            <p className="mt-2 text-[15px] text-muted">{ui.example}</p>
          )}
        </div>
      )}
      {ui.note && (
        <p className="serif max-w-[22ch] text-[28px] leading-[1.15] lg:text-[34px]">
          {ui.note}
        </p>
      )}
    </>
  );
}

/** "See why": the sentence as said and as it could be, each with the changed words marked, and the clear voice. */
function Compare({ ui, onFoot }: { ui: UI<"compare">; onFoot: (f: Foot) => void }) {
  // Reading it is enough to go on; the clear voice is there to hear it said.
  useEffect(() => onFoot({ text: "", tone: "muted", ready: true }), [onFoot]);
  const played = () => onFoot({ text: "That's the change.", tone: "muted", ready: true });
  const long = ui.better.length > 160;
  return (
    <>
      <div>
        <div className="mb-1 text-[13px] text-muted">You said</div>
        <p className={`serif leading-[1.25] tracking-[-0.02em] ${long ? "text-[19px]" : "text-[clamp(22px,6vw,28px)]"}`}>
          “<Marked text={ui.said} part={ui.wrong} tone="bad" />”
        </p>
      </div>
      <div>
        <div className="mb-1 text-[13px] text-muted">Say it like this</div>
        <p className={`serif leading-[1.25] tracking-[-0.02em] ${long ? "text-[19px]" : "text-[clamp(22px,6vw,28px)]"}`}>
          “<Marked text={ui.better} part={ui.right} tone="good" />”
        </p>
      </div>
      <div>
        <PlayPill clip={{ url: speech(ui.better) }} label="Clear voice" onEnded={played} />
      </div>
    </>
  );
}

/** A sentence with one part marked: red for the slip, a quiet tint for the fix. Plain when the part isn't in it. */
function Marked({ text, part, tone }: { text: string; part: string; tone: "bad" | "good" }) {
  const i = part ? text.toLowerCase().indexOf(part.toLowerCase()) : -1;
  if (i < 0 || part.length >= text.length) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <span className={`rounded-[6px] px-1 ${tone === "bad" ? "bg-bad-soft text-bad" : "bg-tint-strong"}`}>{text.slice(i, i + part.length)}</span>
      {text.slice(i + part.length)}
    </>
  );
}

function Words({ ui, onFoot }: { ui: UI<"words">; onFoot: (f: Foot) => void }) {
  useEffect(() => onFoot({ ...EMPTY, text: "Tap to hear them" }), [onFoot]);
  const heard = () =>
    onFoot({ text: "Hear the difference?", tone: "muted", ready: true });
  return (
    <div className="flex flex-col divide-y divide-line">
      {ui.words.map((w) => (
        <div
          key={w.text}
          className="flex items-center justify-between gap-3 py-3"
        >
          <span className="serif text-[28px]">{w.text}</span>
          <span className="flex gap-2">
            {w.clip && <PlayPill clip={w.clip} label="You" onEnded={heard} />}
            <PlayPill
              clip={{ url: speech(w.text) }}
              label="Clear"
              dark
              onEnded={heard}
            />
          </span>
        </div>
      ))}
    </div>
  );
}

function Choose({
  ui,
  onFoot,
}: {
  ui: UI<"choose">;
  onFoot: (f: Foot) => void;
}) {
  const [right, setRight] = useState(false);
  const [wrong, setWrong] = useState<number | null>(null);
  const tries = useRef(0);
  useEffect(() => onFoot(EMPTY), [onFoot]);
  const pick = (i: number) => {
    if (right) return;
    tries.current++;
    if (i === ui.answer) {
      setRight(true);
      onFoot({
        text: ui.explain,
        tone: "ok",
        ready: true,
        result: { ok: tries.current === 1, tries: tries.current },
      });
    } else {
      setWrong(i);
      setTimeout(() => setWrong(null), 900);
    }
  };
  const [before, after] = ui.sentence?.split("____") ?? [];
  return (
    <>
      {ui.question && <Bubble data={ui.question} />}
      {ui.sentence && (
        <p className="serif mb-1 text-[24px] leading-[1.25] tracking-[-0.015em]">
          {after !== undefined ? (
            <>
              {before}
              <span
                className={`rounded-[6px] px-1.5 ${right ? "bg-olive-soft text-olive" : "bg-tint text-muted"}`}
              >
                {right ? ui.options[ui.answer] : "____"}
              </span>
              {after}
            </>
          ) : (
            ui.sentence
          )}
        </p>
      )}
      {ui.options.map((o, i) => (
        <ChoiceButton
          key={o}
          text={o}
          state={
            right && i === ui.answer ? "right" : wrong === i ? "wrong" : null
          }
          onClick={() => pick(i)}
        />
      ))}
    </>
  );
}

function Tap({ ui, onFoot }: { ui: UI<"tap">; onFoot: (f: Foot) => void }) {
  const [found, setFound] = useState(false);
  const [wrong, setWrong] = useState<number | null>(null);
  const tries = useRef(0);
  useEffect(() => onFoot(EMPTY), [onFoot]);
  const tap = (i: number) => {
    if (found) return;
    tries.current++;
    if (ui.targets.includes(i)) {
      setFound(true);
      onFoot({
        text: ui.explain,
        tone: "ok",
        ready: true,
        result: { ok: tries.current === 1, tries: tries.current },
      });
    } else {
      setWrong(i);
      setTimeout(() => setWrong(null), 700);
    }
  };
  return (
    <>
      {ui.clip && (
        <div className="rounded-[18px] bg-tint px-4 py-3">
          <ClipPlayer clip={ui.clip} label="what you said" />
        </div>
      )}
      <p className="serif -mx-[3px] text-[26px] leading-[1.5] tracking-[-0.015em] lg:text-[30px]">
        {ui.tokens.map((t, i) => (
          <span key={i}>
            <button
              onClick={() => tap(i)}
              className={`rounded-[6px] px-[3px] transition-colors ${found && ui.targets.includes(i) ? "bg-olive-soft text-olive" : wrong === i ? "nudge bg-bad-soft text-bad" : "hover:bg-tint"}`}
            >
              {t}
            </button>{" "}
          </span>
        ))}
      </p>
    </>
  );
}

function Order({ ui, onFoot }: { ui: UI<"order">; onFoot: (f: Foot) => void }) {
  const [placed, setPlaced] = useState(0);
  const [nudged, setNudged] = useState<number | null>(null);
  const tries = useRef(0);
  useEffect(() => onFoot(EMPTY), [onFoot]);
  const tap = (pieceIndex: number) => {
    tries.current++;
    if (ui.order[placed] !== pieceIndex) {
      setNudged(pieceIndex);
      setTimeout(() => setNudged(null), 260);
      return;
    }
    const p = placed + 1;
    setPlaced(p);
    if (p === ui.order.length)
      onFoot({
        text: ui.explain,
        tone: "ok",
        ready: true,
        result: { ok: tries.current === ui.order.length, tries: tries.current },
      });
  };
  const used = new Set(ui.order.slice(0, placed));
  return (
    <>
      <div className="flex flex-col gap-2">
        {ui.order.map((pi, k) => (
          <div
            key={k}
            className={`flex min-h-[54px] items-center gap-3 rounded-[14px] border-[1.5px] px-3.5 py-2 text-[17px] ${k < placed ? "border-ink bg-white text-ink" : "border-dashed border-rule text-muted"}`}
          >
            <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-tint text-[13px] font-semibold text-muted">
              {k + 1}
            </span>
            {k < placed && ui.pieces[pi]}
          </div>
        ))}
      </div>
      <div className="mt-2 flex min-h-[52px] flex-wrap gap-2">
        {ui.pieces.map((p, i) =>
          used.has(i) ? null : (
            <button
              key={i}
              onClick={() => tap(i)}
              className={`rounded-full bg-ink px-4 py-[11px] text-left text-[16px] text-white ${nudged === i ? "nudge" : ""}`}
            >
              {p}
            </button>
          ),
        )}
      </div>
    </>
  );
}

function Rounds({
  ui,
  onFoot,
}: {
  ui: UI<"rounds">;
  onFoot: (f: Foot) => void;
}) {
  const [round, setRound] = useState(0);
  const [right, setRight] = useState(false);
  const [wrong, setWrong] = useState<number | null>(null);
  const [heard, setHeard] = useState(false);
  const misses = useRef(0);
  const r = ui.rounds[round];
  useEffect(
    () => onFoot({ ...EMPTY, text: `1 of ${ui.rounds.length}` }),
    [onFoot, ui.rounds.length],
  );
  const pick = (i: number) => {
    if (right || (r.play && !heard)) return;
    if (i !== r.answer) {
      misses.current++;
      setWrong(i);
      setTimeout(() => setWrong(null), 900);
      return;
    }
    setRight(true);
    if (round + 1 < ui.rounds.length) {
      onFoot({ ...EMPTY, text: `${round + 2} of ${ui.rounds.length}` });
      setTimeout(() => {
        setRound(round + 1);
        setRight(false);
        setHeard(false);
      }, 700);
    } else {
      onFoot({
        text: misses.current ? ui.explain : "All right.",
        tone: "ok",
        ready: true,
        result: {
          ok: misses.current === 0,
          tries: ui.rounds.length + misses.current,
        },
      });
    }
  };
  return (
    <div key={round} className="step-in flex flex-col gap-3.5">
      {r.play && (
        <div className="flex flex-col items-center gap-2 py-2">
          <PlayButton
            src={speech(r.play)}
            big
            label="Play the word"
            onEnded={() => setHeard(true)}
          />
          <span className="text-[14px] text-muted">
            {heard ? "Which one was it?" : "Tap to listen"}
          </span>
        </div>
      )}
      {r.sentence && <p className="serif text-[22px]">{r.sentence}</p>}
      {r.options.map((o, i) => (
        <ChoiceButton
          key={o}
          text={o}
          disabled={Boolean(r.play && !heard)}
          state={
            right && i === r.answer ? "right" : wrong === i ? "wrong" : null
          }
          onClick={() => pick(i)}
        />
      ))}
    </div>
  );
}

function Speak({
  ui,
  chapterId,
  index,
  saved,
  unscored,
  onUnscored,
  onFoot,
  onPills,
}: {
  ui: UI<"speak">;
  chapterId: string;
  index: number;
  saved: SavedStep | null;
  unscored: Unscored | null;
  onUnscored: (u: Unscored) => void;
  onFoot: (f: Foot) => void;
  onPills: (p: AttemptResult["pills"], m?: AttemptResult["measure"]) => void;
}) {
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [scoring, setScoring] = useState(false);
  // A limit stopped the try (minutes used up): say so plainly, with the way to keep going, instead of the mic.
  const [limit, setLimit] = useState<{ message: string; action: LimitInfo["action"] } | null>(null);
  // Practised without a score: the take stays in this browser, to listen back to.
  const [take, setTake] = useState<string | null>(null);
  useEffect(() => () => void (take && URL.revokeObjectURL(take)), [take]);
  const keepTake = (wav: Blob, u: Unscored) => {
    setTake(URL.createObjectURL(wav));
    onFoot({ text: scoringBack(u), tone: "muted", ready: true, result: { unscored: true } });
  };
  const tries = useRef(0);
  useEffect(() => onFoot({ ...EMPTY, text: "Tap the mic" }), [onFoot]);

  const rec = useRecorder({
    maxSeconds: ui.limitSec,
    onDone: async (wav, durationSec) => {
      if (unscored) {
        if (durationSec < 1) onFoot({ ...EMPTY, text: "That was very short. Try again.", tone: "bad" });
        else keepTake(wav, unscored);
        rec.reset();
        return;
      }
      setTake(null);
      setScoring(true);
      onFoot({ ...EMPTY, text: "Listening…" });
      try {
        const body = new FormData();
        body.append("audio", wav, "attempt.wav");
        body.append("step", String(index));
        const res = await fetch(
          `/api/chapters/${encodeURIComponent(chapterId)}/attempt`,
          { method: "POST", body },
        );
        const json = await res.json();
        if (!res.ok && json.unscored) {
          // The minutes ran out with this take: it isn't lost, they can hear it and go on.
          onUnscored(json.unscored);
          setResult(null);
          keepTake(wav, json.unscored);
          return;
        }
        if (!res.ok && json.limit && json.error) {
          setLimit({ message: json.error, action: json.limit.action ?? null });
          onFoot({ ...EMPTY, text: "" });
          return;
        }
        if (!res.ok)
          throw new Error(json.error || "That didn't work. Try again.");
        const r = json as AttemptResult & { attemptId: string };
        tries.current++;
        setResult(r);
        onPills(r.pills, r.measure);
        // The small reward: one marimba note and a light tap, over in half a second.
        if (r.ok) playReward("try");
        // After any try: try again, or keep this score and move on.
        // Passed: the arrow goes on, and the praise (which names what was good) sits under the olive tick.
        onFoot({
          text: r.ok ? (r.pills.find((p) => p.good && p.text !== "Clear")?.text ?? "") : "",
          tone: r.ok ? "ok" : "muted",
          ready: r.ok,
          keep: !r.ok,
          result: { ok: r.ok, tries: tries.current, attemptId: r.attemptId },
        });
      } catch (err) {
        onFoot({
          ...EMPTY,
          text:
            err instanceof Error ? err.message : "That didn't work. Try again.",
          tone: "bad",
        });
      } finally {
        setScoring(false);
        rec.reset();
      }
    },
  });

  const recording = rec.state === "recording";
  const passed = result?.ok && !recording && !scoring;
  // Without a new try, a finished step shows the score that was kept.
  const shown: Pick<
    AttemptResult,
    "ok" | "pills" | "hits" | "say" | "measure"
  > | null =
    result ??
    (saved?.pills
      ? {
          ok: saved.ok,
          pills: saved.pills,
          hits: saved.hits ?? [],
          say: saved.say ?? "",
          measure: saved.measure,
        }
      : null);
  const showCues =
    ui.cues.length > 0 && (ui.showCues || shown) && !shown?.measure;
  const left = ui.limitSec - rec.seconds;

  return (
    <>
      {ui.question && <Bubble data={ui.question} />}
      {ui.read &&
        (result?.words ? (
          <div className="rounded-[18px] bg-tint px-4 py-3.5">
            <ScoredSentence
              text={ui.read}
              words={result.words}
              soundsOnly
              autoOpen={false}
              compact
              className="serif text-[22px] leading-[1.45] tracking-[-0.015em]"
            />
          </div>
        ) : (
          <div className="rounded-[18px] bg-tint px-4 py-3.5">
            <p className="serif text-[22px] leading-[1.3] tracking-[-0.015em]">
              {ui.read}
            </p>
            <div className="mt-2">
              <PlayPill clip={{ url: speech(ui.read) }} label="Hear it" />
            </div>
          </div>
        ))}
      {/* The question stays near the top; the score and mic share the space under it, centred in it. */}
      <div className="flex min-h-[260px] flex-1 flex-col items-center justify-center gap-4 py-4">
        {shown?.measure && !recording && !scoring && (
          <MeasureView m={shown.measure} ok={shown.ok} />
        )}
        <div className="flex flex-col items-center gap-3.5">
          {limit && !recording && !scoring ? (
            <LimitNotice message={limit.message} action={limit.action} />
          ) : passed ? (
            <div className="flex flex-col items-center gap-2" role="status">
              <div className="relative grid h-24 w-24 place-items-center">
                <span
                  className="celebrate-burst absolute inset-0 rounded-full border-2 border-olive"
                  aria-hidden
                />
                <span
                  className="celebrate-burst absolute inset-0 rounded-full border-2 border-olive [animation-delay:150ms]"
                  aria-hidden
                />
                <span className="token-pop grid h-24 w-24 place-items-center rounded-full bg-olive text-white shadow-[0_0_0_10px_var(--olive-soft)]">
                  <svg
                    width="40"
                    height="40"
                    viewBox="0 0 24 24"
                    className="fill-none stroke-current stroke-[2.4]"
                    aria-hidden
                  >
                    <path className="tick-draw" d="m6 12.5 4 4 8-9" />
                  </svg>
                </span>
              </div>
              <span className="serif mt-1 max-w-[18ch] text-center text-[30px] leading-tight italic text-olive">
                {result.say || CHEERS[Math.round(result.seconds) % CHEERS.length]}
              </span>
              <button
                onClick={rec.start}
                className="text-[14px] text-muted underline underline-offset-4"
              >
                Record again
              </button>
            </div>
          ) : (
            <MicButton
              recording={recording}
              level={rec.level}
              busy={scoring || rec.state === "processing"}
              label={
                recording ? "Stop recording" : result || take ? "Try again" : "Record"
              }
              onClick={recording ? rec.stop : rec.start}
            />
          )}
          {recording && (
            <span className="relative z-10 text-[14px] text-muted tabular-nums">
              {left <= 15 ? `${left} s left` : "Tap to stop"}
            </span>
          )}
          {unscored && !recording && rec.state !== "processing" && (
            <div className="flex flex-col items-center gap-3 text-center">
              {take && (
                <div className="flex gap-2">
                  <PlayPill clip={{ url: take }} label="You" dark />
                  {ui.read && <PlayPill clip={{ url: speech(ui.read) }} label="Example" />}
                </div>
              )}
              <span className="max-w-[34ch] text-[14px] text-muted">
                {take ? "Listen back, then go on or say it again." : `${whyUnscored(unscored)}, so this is practice without a score. What you say stays in this browser.`}
              </span>
            </div>
          )}
          {result && !result.ok && !recording && !scoring && (
            <span className="text-[14px] text-muted">Tap to try again</span>
          )}
          {rec.error && (
            <span className="max-w-sm text-center text-[14px] text-bad">
              {rec.error}
            </span>
          )}
          {showCues && !recording && (
            <div className="flex flex-wrap justify-center gap-1.5">
              {ui.cues.map((c) => (
                <span
                  key={c}
                  className={`rounded-full px-[11px] py-[5px] text-[13px] ${shown?.hits.includes(c) ? "bg-tint-strong font-medium text-ink" : "bg-tint text-muted"}`}
                >
                  {shown?.hits.includes(c) ? (
                    <>
                      <Check /> {c}
                    </>
                  ) : (
                    c
                  )}
                </span>
              ))}
            </div>
          )}
          {shown && !shown.measure && !recording && (
            <div className="flex flex-wrap justify-center gap-2">
              {shown.pills
                .filter(
                  (p) =>
                    !(
                      showCues &&
                      ui.cues.some(
                        (c) => p.text.replace(/^\u2713\s*/, "").toLowerCase() === c.toLowerCase(),
                      )
                    ),
                )
                .map((p) => (
                  <span
                    key={p.text}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[14px] ${p.good ? "bg-tint-strong font-medium text-ink" : "bg-tint text-muted"}`}
                  >
                    <PillText pill={p} />
                  </span>
                ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/** A calm, fixed waveform shape for clips (the real one would need the whole file downloaded first). */
const CLIP_BARS = Array.from({ length: 46 }, (_, i) =>
  Math.round(18 + Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.45)) * 82),
);

/** The one number that matters against its target, big: 5 / 2, with dots for small counts. */
function MeasureView({
  m,
  ok,
}: {
  m: NonNullable<AttemptResult["measure"]>;
  ok: boolean;
}) {
  return (
    <p className="step-in text-center text-[16px] text-muted">
      <b
        className={`text-[20px] font-semibold ${ok ? "text-olive" : "text-bad"}`}
      >
        {m.value}
      </b>{" "}
      {m.label} · aim for{" "}
      <span className="font-medium text-ink">
        {m.target} {m.targetLabel}
      </span>
    </p>
  );
}

const CHEERS = ["Nailed it.", "Lovely.", "That's it.", "Spot on."];

/**
 * The ending: what got better, the totals that only go up, and the next stop ready to start. Right after a win is
 * where people leave, so the next stop is already open. A finished lesson opens with the medium reward (a burst around
 * the stop's picture and two rising notes); the first lesson that meets the daily goal closes the goal ring instead
 * and offers a real stopping point, "Done for today".
 */
function Done({ title, finish, moment }: { title: string; finish: Finish; moment: boolean }) {
  const goal = finish.goal?.justMet ? finish.goal : null;
  useEffect(() => {
    if (goal) playReward("goal");
    else if (finish.finished) playReward("lesson");
  }, [goal, finish.finished]);

  const heading = goal ? "Today's goal, done." : finish.finished ? `${title}, done.` : finish.unscored ? "Practised." : finish.kept ? "On to the next." : "Nearly there.";
  const note = finish.finished
    ? finish.reviewAfterMinutes
      ? `It comes back for a short review after ${finish.reviewAfterMinutes} more minutes of speech.`
      : moment
        ? "Talk will listen for it in your next recordings."
        : "Talk will listen for it in your next meetings."
    : finish.unscored
      ? `The last check of “${title}” waits for a score. ${scoringBack(finish.unscored)}`
      : finish.kept
      ? `Score kept. “${title}” comes back for a short check after ${finish.reviewAfterMinutes ?? 3} more minutes of speech.`
      : `Come back to “${title}” for the last check when you're ready.`;
  return (
    <div className="step-in flex flex-1 flex-col">
      {/* A guest's win: after the reward has played, the invite to keep it (closable). */}
      {finish.invite && <InviteSheet kind={finish.invite} delayMs={1800} />}
      {goal ? (
        <div className="flex flex-col items-start gap-1">
          <GoalRing minutes={goal.today} goal={goal.goal} size={88} animate />
          <h1 className="serif mt-2 text-[clamp(36px,10vw,46px)] italic lg:text-[60px]">{heading}</h1>
          <p className="text-[15px] text-muted">
            {goal.goal} minutes of practice. That&apos;s {goal.daysThisWeek} day{goal.daysThisWeek === 1 ? "" : "s"} this week.
          </p>
          {/* One small tally instead of the full totals, so the stopping point fits on one screen. */}
          <div className="mt-5 grid w-full grid-cols-2 gap-4 border-t border-line pt-4">
            {finish.improved && (
              <div>
                <span className="serif block text-[30px] leading-none">{finish.improved.after}</span>
                <span className="mt-1.5 block text-[13px] text-muted">{finish.improved.label.toLowerCase()}, from {finish.improved.before}</span>
              </div>
            )}
            {finish.spokenMinutes !== undefined && (
              <div>
                <span className="serif block text-[30px] leading-none">{finish.spokenMinutes} min</span>
                <span className="mt-1.5 block text-[13px] text-muted">spoken in total</span>
              </div>
            )}
          </div>
        </div>
      ) : finish.finished ? (
        <div className="flex items-center gap-2 lg:flex-col lg:items-start">
          <Burst />
          <h1 className="serif min-w-0 text-[clamp(26px,7.5vw,36px)] leading-[1.05] italic lg:text-[56px]">{heading}</h1>
        </div>
      ) : (
        <h1 className="serif text-[clamp(38px,10vw,48px)] italic lg:text-[64px]">{heading}</h1>
      )}
      {goal ? null : finish.improved ? (
        <div className="mt-3">
          <p className="text-[15px] text-muted">{finish.improved.label}</p>
          <div className="mt-1 grid grid-cols-[auto_auto_auto] items-center justify-start gap-x-5">
            <span className="serif text-[clamp(32px,8.5vw,56px)] leading-none text-muted">{finish.improved.before}</span>
            <svg width="22" height="12" viewBox="0 0 22 12" className="fill-none stroke-muted stroke-[1.5]" aria-label="to">
              <path d="M1 6h19m-5-5 5 5-5 5" />
            </svg>
            <span className="serif text-[clamp(32px,8.5vw,56px)] leading-none">{finish.improved.after}</span>
            <span className="mt-1.5 text-[13px] text-muted">first try</span>
            <span />
            <span className="mt-1.5 text-[13px] text-muted">just now</span>
          </div>
        </div>
      ) : (
        finish.pills.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {finish.pills
              .filter((p) => !/long pause/.test(p.text))
              .map((p) => (
                <span key={p.text} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[14px] ${p.good ? "bg-tint-strong font-medium text-ink" : "bg-tint text-muted"}`}>
                  <PillText pill={p} />
                </span>
              ))}
          </div>
        )
      )}
      {!goal && finish.spokenMinutes !== undefined && (
        <div className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-3">
          <div>
            <span className="serif block text-[30px] leading-none">{finish.spokenMinutes} min</span>
            <span className="mt-1.5 block text-[13px] text-muted">
              spoken in total{finish.addedMinutes ? `, +${finish.addedMinutes}` : ""}
            </span>
          </div>
          <div>
            <span className="serif block text-[30px] leading-none">{finish.stopsFinished}</span>
            <span className="mt-1.5 block text-[13px] text-muted">stop{finish.stopsFinished === 1 ? "" : "s"} finished</span>
          </div>
        </div>
      )}
      {!goal && <p className="mt-3 max-w-[44ch] text-[13px] text-muted">{note}</p>}
      {/* The lesson is over: if minutes are low or used up, the calm prompt (once per session; never mid-lesson). */}
      {!finish.invite && <UpgradePrompt compact className="mt-4 lg:max-w-[460px]" />}

      {/* Everything to the next step fits one short phone screen (390 x 664), "Back to your path" included. */}
      <div className="mt-auto flex flex-col gap-2 pt-4 lg:max-w-[460px] lg:gap-3 lg:pt-8">
        {finish.next ? (
          <>
            <span className="text-[13px] text-muted">{goal ? "Want more? Next on your path" : "Next on your path"}</span>
            <Link href={finish.next.href} className="flex items-center gap-3.5 rounded-[14px] border border-line bg-white px-4 py-2.5 hover:border-rule">
              <span className="h-11 w-11 flex-none rounded-full bg-[url(/art/sky-and-fields.png)] bg-[length:220%_auto] bg-[50%_72%]" aria-hidden />
              <span className="min-w-0">
                <span className="block truncate text-[17px]">{finish.next.title}</span>
                <span className="block text-[13px] text-muted">about {finish.next.minutes} min</span>
              </span>
            </Link>
            <Link href={finish.next.href} className="mt-1 flex min-h-[52px] items-center justify-center rounded-[10px] bg-ink text-[17px] font-medium text-white hover:bg-[#41413e]">
              Continue
            </Link>
            <Link href={goal ? "/" : "/path"} className="self-center py-1 text-[15px] underline underline-offset-[5px]">
              {goal ? "Done for today" : "Back to your path"}
            </Link>
          </>
        ) : (
          <Link href={goal ? "/" : "/path"} className="flex min-h-[52px] items-center justify-center rounded-[10px] bg-ink text-[17px] font-medium text-white hover:bg-[#41413e]">
            {goal ? "Done for today" : "Back to your path"}
          </Link>
        )}
      </div>
    </div>
  );
}

/** The medium reward: short olive rays burst out around the stop's picture (the painting), then settle. */
function Burst() {
  const rays = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    const r1 = i % 2 ? 31 : 29;
    const r2 = i % 2 ? 40 : 46;
    return { x1: 50 + Math.cos(a) * r1, y1: 50 + Math.sin(a) * r1, x2: 50 + Math.cos(a) * r2, y2: 50 + Math.sin(a) * r2 };
  });
  return (
    <svg viewBox="0 0 100 100" className="-ml-3 h-[80px] w-[80px] flex-none lg:h-[120px] lg:w-[120px]" aria-hidden>
      <g className="burst-rays" stroke="var(--olive)" strokeWidth="3" strokeLinecap="round">
        {rays.map((r, i) => (
          <line key={i} x1={r.x1.toFixed(1)} y1={r.y1.toFixed(1)} x2={r.x2.toFixed(1)} y2={r.y2.toFixed(1)} />
        ))}
      </g>
      <defs>
        <pattern id="burst-art" width="1" height="1" patternContentUnits="objectBoundingBox">
          <image href="/art/sky-and-fields.png" width="2.2" height="1" x="-0.7" preserveAspectRatio="xMidYMid slice" />
        </pattern>
      </defs>
      <circle className="token-pop" cx="50" cy="50" r="22" fill="url(#burst-art)" />
    </svg>
  );
}

// --- Pieces -------------------------------------------------------------------------------------------------------

function Bubble({ data }: { data: BubbleData }) {
  return (
    <div className="relative z-10 max-w-[92%] self-start rounded-[18px] rounded-bl-[6px] bg-tint px-4 py-3.5">
      <div className="mb-1 text-[12px] text-muted">{data.who}</div>
      <div className="flex items-start gap-3">
        {data.audio && (
          <PlayButton src={speech(data.text)} label="Hear the question" />
        )}
        <p className="serif text-[20px] leading-[1.25] tracking-[-0.015em]">
          “{data.text}”
        </p>
      </div>
    </div>
  );
}

function ChoiceButton({
  text,
  state,
  disabled,
  onClick,
}: {
  text: string;
  state: "right" | "wrong" | null;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center gap-3.5 rounded-[14px] border-[1.5px] px-4 py-[15px] text-left text-[18px] transition-colors disabled:opacity-50 ${
        state === "right"
          ? "border-ink bg-white"
          : state === "wrong"
            ? "nudge border-bad bg-bad-soft"
            : "border-line bg-paper hover:border-rule"
      }`}
    >
      <span
        className={`grid h-[26px] w-[26px] flex-none place-items-center rounded-full border-[1.5px] text-[14px] text-white ${
          state === "right"
            ? "border-ink bg-ink"
            : state === "wrong"
              ? "border-bad bg-bad"
              : "border-rule"
        }`}
        aria-hidden
      >
        {state === "right" ? <Check size={12} /> : state === "wrong" ? <Cross /> : null}
      </span>
      {text}
    </button>
  );
}

function ClipPlayer({
  clip,
  label,
  dark = false,
  onEnded,
}: {
  clip: ClipRef;
  label: string;
  dark?: boolean;
  onEnded?: () => void;
}) {
  const { playing, progress, duration, toggle } = useClip(clip, onEnded);
  return (
    <div className="flex items-center gap-3">
      <button
        onClick={toggle}
        aria-label={`${playing ? "Pause" : "Play"} ${label}`}
        className={`grid h-11 w-11 flex-none place-items-center rounded-full ${dark ? "bg-white text-ink" : "bg-ink text-white"}`}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <div className="flex h-[30px] flex-1 items-center gap-[2px]" aria-hidden>
        {CLIP_BARS.map((h, i) => (
          <b
            key={i}
            className="flex-1 rounded-sm bg-current transition-opacity"
            style={{
              height: `${h}%`,
              opacity: i / CLIP_BARS.length < progress ? 1 : 0.4,
            }}
          />
        ))}
      </div>
      <span className="min-w-[34px] text-right text-[13px] tabular-nums opacity-70">
        {duration ? fmt(duration) : ""}
      </span>
    </div>
  );
}

export function PlayPill({
  clip,
  label,
  dark = false,
  onEnded,
}: {
  clip: ClipRef;
  label: string;
  dark?: boolean;
  onEnded?: () => void;
}) {
  const { playing, toggle } = useClip(clip, onEnded);
  return (
    <button
      onClick={toggle}
      aria-label={`${playing ? "Pause" : "Play"}: ${label}`}
      className={`inline-flex items-center gap-2 rounded-full py-2 pr-3.5 pl-3 text-[14px] ${dark ? "bg-ink text-white" : "border-[1.5px] border-line bg-paper"}`}
    >
      {playing ? <PauseIcon /> : <PlayIcon />}
      {label}
    </button>
  );
}

function PlayButton({
  src,
  label,
  big = false,
  onEnded,
}: {
  src: string;
  label: string;
  big?: boolean;
  onEnded?: () => void;
}) {
  const { playing, toggle } = useClip({ url: src }, onEnded);
  return (
    <button
      onClick={toggle}
      aria-label={`${playing ? "Pause" : "Play"}: ${label}`}
      className={`grid flex-none place-items-center rounded-full bg-ink text-white ${big ? "h-20 w-20" : "h-9 w-9"}`}
    >
      {playing ? <PauseIcon /> : <PlayIcon size={big ? 20 : 12} />}
    </button>
  );
}

/** One audio element per clip; respects a clip's start and end; only one plays at a time. */
function useClip(clip: ClipRef, onEnded?: () => void) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const ended = useRef(onEnded);
  useEffect(() => {
    ended.current = onEnded;
  });
  const from = (clip.fromMs ?? 0) / 1000;
  const to = clip.toMs !== undefined ? clip.toMs / 1000 : null;
  // An example sentence while a limit stops scoring: no new paid voice, so the browser says it if it isn't made yet.
  const free = useContext(FreeVoice) && clip.url.startsWith("/api/speech?");
  const spoken = free ? new URLSearchParams(clip.url.split("?")[1]).get("text") : null;
  const url = free ? `${clip.url}&stored=1` : clip.url;
  const missing = useRef(false);
  const wanted = useRef(false);
  const hush = useRef<(() => void) | null>(null);

  const sayIt = useCallback(() => {
    if (hush.current || !spoken) return;
    setPlaying(true);
    hush.current = sayInBrowser(spoken, () => {
      hush.current = null;
      setPlaying(false);
      ended.current?.();
    });
  }, [spoken]);

  useEffect(() => {
    missing.current = wanted.current = false;
    const a = new Audio(url);
    a.preload = "metadata";
    audio.current = a;
    const length = () => (to ?? a.duration) - from;
    const onMeta = () => Number.isFinite(a.duration) && setDuration(length());
    const finish = () => {
      a.pause();
      setPlaying(false);
      setProgress(1);
      ended.current?.();
    };
    const onTime = () => {
      if (to !== null && a.currentTime >= to) return finish();
      const l = length();
      if (l > 0) setProgress((a.currentTime - from) / l);
    };
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("pause", () => setPlaying(false));
    // "ended" alone isn't enough: Safari can stop at the last sound without saying so, and the step would never unlock.
    const unwatch = watchPlaybackEnd(a, (why) => {
      if (why !== "error" || !spoken) return finish();
      missing.current = true;
      if (wanted.current) sayIt();
    });
    return () => {
      unwatch();
      hush.current?.();
      hush.current = null;
      a.pause();
      a.src = "";
    };
  }, [url, from, to, spoken, sayIt]);

  const toggle = async () => {
    const a = audio.current;
    if (!a) return;
    if (hush.current) {
      hush.current();
      hush.current = null;
      return setPlaying(false);
    }
    if (!a.paused) return a.pause();
    wanted.current = true;
    document.querySelectorAll("audio").forEach((o) => o.pause());
    window.dispatchEvent(new CustomEvent("talk:play", { detail: a }));
    if (missing.current) return sayIt();
    if (a.currentTime < from || (to !== null && a.currentTime >= to) || a.ended)
      a.currentTime = from;
    try {
      setPlaying(true);
      await a.play();
    } catch (e) {
      if (spoken && playFailedForGood(e)) {
        missing.current = true;
        return sayIt();
      }
      setPlaying(false);
      // A clip that can't play at all must not keep the learner on the step.
      if (playFailedForGood(e)) ended.current?.();
    }
  };

  // Only one clip at a time: pause this one when another starts.
  useEffect(() => {
    const onOther = (e: Event) => {
      if ((e as CustomEvent).detail === audio.current) return;
      audio.current?.pause();
      if (hush.current) {
        hush.current();
        hush.current = null;
        setPlaying(false);
      }
    };
    window.addEventListener("talk:play", onOther);
    return () => window.removeEventListener("talk:play", onOther);
  }, []);

  return { playing, progress, duration, toggle };
}

const fmt = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

function PlayIcon({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      className="translate-x-px fill-current"
      aria-hidden
    >
      <path d="M3 1.5v13l11-6.5z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 14 14"
      className="fill-current"
      aria-hidden
    >
      <rect x="2" y="1" width="3.5" height="12" rx="1" />
      <rect x="8.5" y="1" width="3.5" height="12" rx="1" />
    </svg>
  );
}

function Arrow() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      className="fill-none stroke-current stroke-2"
      aria-hidden
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function Spinner() {
  return (
    <span
      className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent"
      aria-label="Working"
    />
  );
}

/** A drawn tick (never a text symbol: some phones turn those into emoji). */
function Check({ size = 11 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="inline-block shrink-0 fill-none stroke-current stroke-[2.8] align-[-1px]" aria-hidden>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

function Cross() {
  return (
    <svg width={10} height={10} viewBox="0 0 12 12" className="fill-none stroke-current stroke-[2]" aria-hidden>
      <path d="m2 2 8 8M10 2l-8 8" />
    </svg>
  );
}

/** A result pill: results saved with a leading tick character show a drawn tick instead. */
function PillText({ pill }: { pill: { text: string; good: boolean } }) {
  const text = pill.text.replace(/^\u2713\s*/, "");
  return (
    <>
      {pill.good && <Check />}
      {text}
    </>
  );
}
