"use client";

import { LimitNotice, type LimitInfo } from "./limit-notice";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { setAccentChoiceAction } from "@/app/goals/actions";
import type { AccentChoice, AccentItem } from "@/lib/curriculum/service";
import { PauseIcon, PlayIcon, useClipAudio, useSpeech } from "./hear-button";
import { useRecorder } from "@/lib/audio/use-recorder";

/**
 * The accent check: one word per screen, the user's own recording of it next to the clear version, and one question:
 * coach me on it, or it's my accent. After saying the word, Talk gives a verdict and suggests one of the two. "all" goes through several sounds and ends on a summary; "one" re-opens a single
 * sound from the list (showing the last choice) and returns to Goals.
 */
export function AccentCheck({ items, mode }: { items: AccentItem[]; mode: "all" | "one" }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [choices, setChoices] = useState<Record<string, AccentChoice | null>>(() => Object.fromEntries(items.map((i) => [i.id, i.choice])));
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const item = items[index];

  if (!items.length)
    return (
      <div className="screen flex flex-col justify-center gap-4">
        <h1 className="serif text-[clamp(38px,10vw,48px)] italic">Nothing to check.</h1>
        <p className="text-[16px] text-muted">Talk hasn&apos;t heard any sound differently yet. Keep recording and they&apos;ll show up in Goals.</p>
      </div>
    );

  const choose = (choice: AccentChoice) =>
    start(async () => {
      setChoices((c) => ({ ...c, [item.id]: choice }));
      await setAccentChoiceAction(item.id, choice);
      if (mode === "one") return router.push("/goals");
      if (index + 1 < items.length) setIndex(index + 1);
      else setDone(true);
    });

  const progress =
    mode === "all" && items.length > 1 ? (
      <div className="flex gap-1.5 pt-1" aria-label={`Sound ${Math.min(index + 1, items.length)} of ${items.length}`}>
        {items.map((_, i) => (
          <span key={i} className={`flex-1 rounded-full ${done || i < index ? "h-[7px] bg-ink" : i === index ? "h-[10px] bg-ink" : "h-[7px] shadow-[inset_0_0_0_1.5px_var(--line)]"}`} />
        ))}
      </div>
    ) : null;

  if (done) {
    const kept = items.filter((i) => choices[i.id] === "accent");
    const coached = items.filter((i) => choices[i.id] === "coach");
    return (
      <div className="screen flex flex-col">
        {progress}
        <h1 className="serif mt-6 mb-5 text-[clamp(38px,10vw,48px)] italic">All set.</h1>
        {kept.length > 0 && <Summary title="Kept as your accent" items={kept} note={(i) => (i.word ? `“${i.word}”` : "")} />}
        {coached.length > 0 && <Summary title="Talk will coach" items={coached} note={() => "On your path"} />}
        <div className="flex-1" />
        <div className="flex justify-end pt-4">
          <Link href="/goals" aria-label="Back to your goals" className="grid h-[60px] w-[60px] place-items-center rounded-full bg-ink text-white hover:scale-105">
            <svg width="22" height="22" viewBox="0 0 24 24" className="fill-none stroke-current stroke-2" aria-hidden>
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>
        </div>
      </div>
    );
  }

  const current = choices[item.id];
  return <Sound key={item.id} item={item} current={current} pending={pending} progress={progress} choose={choose} />;
}

/** The verdict the server gives after a try (see lib/curriculum/accent-verdict.ts). */
type Verdict = { clarity: number; headline: string; heard: string; change: string; matters: string; suggest: AccentChoice };

/**
 * One sound: the word, the clear voice, and "say it". After a try Talk says how it went (what it heard, how easy it
 * is to follow, what to change, does it matter) and suggests one of the two choices, drawn in black.
 */
function Sound({
  item,
  current,
  pending,
  progress,
  choose,
}: {
  item: AccentItem;
  current: AccentChoice | null;
  pending: boolean;
  progress: React.ReactNode;
  choose: (c: AccentChoice) => void;
}) {
  const word = item.word ?? item.label;
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [take, setTake] = useState<string | null>(null);
  const [scoring, setScoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState<LimitInfo | null>(null);
  useEffect(() => () => void (take && URL.revokeObjectURL(take)), [take]);
  const rec = useRecorder({
    maxSeconds: 4,
    onDone: async (wav) => {
      setTake(URL.createObjectURL(wav));
      setScoring(true);
      setError(null);
      try {
        const body = new FormData();
        body.append("audio", wav, "word.wav");
        body.append("skill", item.id);
        body.append("word", word);
        const res = await fetch("/api/accent", { method: "POST", body });
        const json = await res.json();
        setLimit(!res.ok && json.limit ? json.limit : null);
        if (!res.ok) throw new Error(json.error || "That didn't work. Try again.");
        setVerdict(json as Verdict);
      } catch (err) {
        setError(err instanceof Error ? err.message : "That didn't work. Try again.");
      } finally {
        setScoring(false);
        rec.reset();
      }
    },
  });
  const recording = rec.state === "recording";
  const suggest = verdict?.suggest ?? null;

  if (verdict && !recording)
    return (
      <div className="screen flex flex-col">
        {progress}
        <section className="step-in flex min-h-0 flex-1 flex-col">
          <h1 className="serif mt-4 text-[clamp(30px,8.5vw,40px)] italic">{item.label}</h1>
          <div className="mt-2 flex flex-col items-center gap-3">
            <Word word={word} sound={item.id} size="small" />
            <div className="flex gap-5">
              <SmallButton label="Again" onClick={rec.start} disabled={scoring}>
                <MicIcon size={16} />
              </SmallButton>
              <ClearSmall word={word} />
              {take && <TakeSmall url={take} />}
            </div>
          </div>
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-[12px] tracking-[0.1em] text-muted uppercase">How it went</p>
            <p className="serif mt-1.5 text-[22px] leading-[1.25] tracking-[-0.015em]">{verdict.headline}</p>
            <Meter value={verdict.clarity} />
            <dl className="mt-3 flex flex-col gap-1.5 text-[14px] text-muted">
              <div>
                <dt className="inline font-semibold text-ink">What I heard: </dt>
                <dd className="inline">{verdict.heard}</dd>
              </div>
              <div>
                <dt className="inline font-semibold text-ink">{verdict.suggest === "coach" ? "What to change: " : "If you want to change it: "}</dt>
                <dd className="inline">{verdict.change}</dd>
              </div>
              <div>
                <dt className="inline font-semibold text-ink">Does it matter? </dt>
                <dd className="inline">{verdict.matters}</dd>
              </div>
            </dl>
          </div>
          <div className="flex-1" />
          <Choices current={current} suggest={suggest} pending={pending} choose={choose} />
        </section>
      </div>
    );

  return (
    <div className="screen flex flex-col">
      {progress}
      <section className="step-in flex min-h-0 flex-1 flex-col">
        <h1 className="serif mt-5 mb-1.5 text-[clamp(32px,9vw,42px)] italic">{item.label}</h1>
        <p className="text-[15px] text-muted">Play the clear one, then say it. I&apos;ll tell you how it went.</p>
        <div className="flex flex-1 flex-col items-center justify-center gap-7 py-6">
          <Word word={word} sound={item.id} size="big" />
          {recording ? (
            <div className="flex flex-col items-center gap-2">
              <button onClick={rec.stop} aria-label="Stop recording" className="grid h-[96px] w-[96px] place-items-center rounded-full bg-olive text-white shadow-[0_0_0_12px_var(--olive-soft)]">
                <MicIcon size={22} />
              </button>
              <span className="mt-2 text-[13px]">Listening</span>
            </div>
          ) : (
            <div className={`flex ${item.clip ? "gap-4" : "gap-7"}`}>
              <div className="flex flex-col items-center gap-2">
                <button
                  onClick={rec.start}
                  disabled={scoring || rec.state === "processing"}
                  aria-label="Say it"
                  className={`grid ${circle(Boolean(item.clip))} place-items-center rounded-full border-[1.5px] border-line text-ink hover:bg-tint disabled:opacity-50`}
                >
                  {scoring ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-ink" aria-hidden /> : <MicIcon size={22} />}
                </button>
                <span className="text-[13px]">{scoring ? "One moment" : "Say it"}</span>
              </div>
              <ClearWord word={word} small={Boolean(item.clip)} />
              {item.clip ? <YourWord url={item.clip} when={item.when} small /> : null}
            </div>
          )}
          {error && limit ? (
            <LimitNotice message={error} action={limit.action} />
          ) : (
          <p className="max-w-[32ch] text-center text-[15px] text-muted" role="status">
            {error ??
              rec.error ??
              (recording
                ? "Say it once, at your normal speed. Tap again when you're done."
                : current
                  ? current === "accent"
                    ? "You chose: it's your accent. Say it again any time to hear how it went."
                    : "You chose: coach me. It's on your path."
                  : "In your talk, the underlined sound came out differently. Say it once and I'll tell you whether people would notice.")}
          </p>
          )}
        </div>
        {current && <Choices current={current} suggest={null} pending={pending} choose={choose} />}
      </section>
    </div>
  );
}

/** The word, with the sound being checked underlined (the screen's one touch of olive). */
function Word({ word, sound, size }: { word: string; sound: string; size: "big" | "small" }) {
  const letters = SOUND_LETTERS[sound] ?? [];
  const lower = word.toLowerCase();
  const at = letters.map((l) => ({ l, i: lower.indexOf(l) })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i)[0];
  return (
    <span className={`serif ${size === "big" ? "text-[clamp(52px,16vw,72px)]" : "text-[clamp(38px,11vw,48px)]"} leading-none`}>
      {at ? (
        <>
          {word.slice(0, at.i)}
          <span className="underline decoration-olive decoration-[3px] underline-offset-[10px]">{word.slice(at.i, at.i + at.l.length)}</span>
          {word.slice(at.i + at.l.length)}
        </>
      ) : (
        word
      )}
    </span>
  );
}

/** Letters that usually spell each sound group, to underline the sound in the word. */
const SOUND_LETTERS: Record<string, string[]> = {
  "pron.cons.v_w_b": ["wh", "w", "v", "b"],
  "pron.cons.l_r": ["l", "r"],
  "pron.cons.th": ["th"],
  "pron.cons.s_z_sh": ["sh", "s", "z"],
  "pron.cons.ch_j_y": ["ch", "j", "y"],
  "pron.cons.f_h": ["f", "h"],
  "pron.cons.nasals": ["ng", "m", "n"],
  "pron.cons.stops": ["p", "t", "k", "d", "g"],
  "pron.vowel.ih_iy": ["ee", "ea", "i"],
  "pron.vowel.ae_eh": ["a", "e"],
  "pron.vowel.uh_uw": ["oo", "u"],
  "pron.vowel.ah_aa_ao": ["aw", "au", "o", "u", "a"],
  "pron.vowel.glides": ["ay", "ai", "ow", "oa", "y", "i"],
};

/** How easy the word was to follow: a quiet line from "Hard to follow" to "Clear", olive up to the point. */
function Meter({ value }: { value: number }) {
  const pct = Math.round(Math.max(0.04, Math.min(1, value)) * 100);
  return (
    <div className="mt-3 flex items-center gap-3 text-[12px] text-muted" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="How easy it was to follow">
      <span className="shrink-0">Hard to follow</span>
      <span className="relative h-[3px] flex-1 rounded-full bg-line">
        <span className="absolute inset-y-0 left-0 rounded-full bg-olive" style={{ width: `${pct}%` }} />
        <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-olive shadow-[0_0_0_3px_var(--paper)]" style={{ left: `${pct}%` }} />
      </span>
      <span className="shrink-0">Clear</span>
    </div>
  );
}

/** The two choices. The one Talk suggests (or the one already chosen) is black; the other is outlined. */
function Choices({ current, suggest, pending, choose }: { current: AccentChoice | null; suggest: AccentChoice | null; pending: boolean; choose: (c: AccentChoice) => void }) {
  const lead = suggest ?? current;
  return (
    <div className="pt-4">
      <div className="flex gap-2.5">
        <ChoiceButton on={current === "coach"} primary={lead === "coach"} disabled={pending} onClick={() => choose("coach")}>
          Coach me on it
        </ChoiceButton>
        <ChoiceButton on={current === "accent"} primary={lead === "accent"} disabled={pending} onClick={() => choose("accent")}>
          It&apos;s my accent
        </ChoiceButton>
      </div>
      {lead && (
        <p className="mt-2.5 text-center text-[13px] text-muted">
          {lead === "accent" ? "Keeping it hides this sound from your path. You can change your mind in Goals." : "Coaching adds a short stop to your path, next in line."}
        </p>
      )}
    </div>
  );
}

function MicIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]" aria-hidden>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

function SmallButton({ label, onClick, disabled, dark = false, children }: { label: string; onClick: () => void; disabled?: boolean; dark?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button onClick={onClick} disabled={disabled} aria-label={label} className={`grid h-12 w-12 place-items-center rounded-full ${dark ? "border-[1.5px] border-ink" : "border-[1.5px] border-line hover:bg-tint"} disabled:opacity-50`}>
        {children}
      </button>
      <span className="text-[13px]">{label}</span>
    </div>
  );
}

function ClearSmall({ word }: { word: string }) {
  const { playing, toggle } = useSpeech(word);
  return (
    <SmallButton label="Clear" onClick={toggle}>
      {playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
    </SmallButton>
  );
}

function TakeSmall({ url }: { url: string }) {
  const { playing, toggle } = useClipAudio(url);
  return (
    <SmallButton label="You" onClick={toggle} dark>
      {playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
    </SmallButton>
  );
}

const circle = (small: boolean) => (small ? "h-[72px] w-[72px]" : "h-[84px] w-[84px]");

function YourWord({ url, when, small = false }: { url: string; when: string | null; small?: boolean }) {
  const { playing, toggle } = useClipAudio(url);
  return (
    <div className="flex flex-col items-center gap-2">
      <button onClick={toggle} aria-label={playing ? "Stop" : "Play your recording"} className={`grid ${circle(small)} place-items-center rounded-full bg-ink text-white`}>
        {playing ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
      </button>
      <span className="text-[13px]">You{when ? `, ${when}` : ""}</span>
    </div>
  );
}

function ClearWord({ word, small = false }: { word: string; small?: boolean }) {
  const { playing, toggle } = useSpeech(word);
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        onClick={toggle}
        aria-label={playing ? "Stop" : "Play the clear version"}
        className={`grid ${circle(small)} place-items-center rounded-full ${playing ? "bg-ink text-white" : "shadow-[inset_0_0_0_1.5px_var(--line)] hover:bg-tint"}`}
      >
        {playing ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
      </button>
      <span className="text-[13px]">Clear</span>
    </div>
  );
}

function ChoiceButton({ on, primary = false, disabled, onClick, children }: { on: boolean; primary?: boolean; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      className={`flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[7px] text-[16px] font-medium transition-colors disabled:opacity-60 ${primary ? "bg-ink text-white hover:bg-[#41413e]" : "border-[1.5px] border-ink hover:bg-tint"}`}
    >
      {on && (
        <svg width="13" height="13" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[2.6]" aria-hidden>
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      )}
      {children}
    </button>
  );
}

function Summary({ title, items, note }: { title: string; items: AccentItem[]; note: (i: AccentItem) => string }) {
  return (
    <div className="mb-5">
      <p className="text-[13px] text-muted">{title}</p>
      <ul>
        {items.map((i) => (
          <li key={i.id} className="flex items-baseline justify-between gap-3 border-b border-line py-2.5">
            <span className="serif text-[22px]">{i.label}</span>
            <span className="text-[13px] text-muted">{note(i)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
