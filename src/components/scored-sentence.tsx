"use client";

import { watchPlaybackEnd } from "@/lib/audio/playback-end";
import { useEffect, useRef, useState } from "react";
import {
  alignToSentence,
  needsWork,
  type AlignedWord,
  type ScoredWord,
} from "@/lib/align";
import { describePhoneme, soundExamples, soundName } from "@/lib/phonemes";

const speech = (text: string) => `/api/speech?text=${encodeURIComponent(text)}`;
const clean = (t: string) => t.replace(/[^\p{L}\p{N}'’-]/gu, "");

/**
 * A read-aloud result: the sentence with words that need work marked. Tap a marked word to see what went wrong
 * (a skipped word, an unclear sound, a pause, a flat tone), how to fix it, and to hear it said correctly
 * and as you said it.
 */
export function ScoredSentence({
  text,
  words,
  recording,
  className = "",
  soundsOnly = false,
  autoOpen = true,
  compact = false,
}: {
  text: string;
  words: ScoredWord[];
  recording?: string | null;
  className?: string;
  /** Mark only words that sounded unclear or were skipped (not rhythm or tone). */
  soundsOnly?: boolean;
  /** Open the first marked word's explanation straight away. */
  autoOpen?: boolean;
  /** A shorter explanation (what was off, how to fix it), for screens that must fit without scrolling. */
  compact?: boolean;
}) {
  const aligned = alignToSentence(text, words);
  const weakAt = (w: AlignedWord) => needsWork(w, { soundsOnly });
  const firstWeak = aligned.findIndex(weakAt);
  const [open, setOpen] = useState<number | null>(
    autoOpen && firstWeak >= 0 ? firstWeak : null,
  );
  const word = open !== null ? aligned[open] : null;

  return (
    <div>
      <p className={className}>
        {aligned.map((w, i) => {
          const weak = weakAt(w);
          if (!weak) return <span key={i}>{w.token} </span>;
          const skipped = w.errorType === "Omission";
          return (
            <span key={i}>
              <button
                onClick={() => setOpen(open === i ? null : i)}
                aria-expanded={open === i}
                aria-label={`${clean(w.token)}: ${verdict(w).title}. Tap for details`}
                className={`rounded-[4px] px-0.5 underline decoration-dotted decoration-1 underline-offset-[6px] ${
                  skipped
                    ? "text-muted line-through"
                    : w.accuracy < 60
                      ? "bg-bad-soft text-bad"
                      : "bg-warn-soft text-warn"
                } ${open === i ? "outline outline-2 outline-offset-1 outline-ink" : ""}`}
              >
                {w.token}
              </button>{" "}
            </span>
          );
        })}
      </p>
      {firstWeak >= 0 && !word && (
        <p className="mt-2 text-[14px] text-muted">
          Coloured words weren&apos;t clear; greyed ones were skipped. Tap a word to see why and hear it.
        </p>
      )}
      {word && (
        <WordDetail
          key={open}
          word={word}
          recording={recording}
          compact={compact}
          onClose={() => setOpen(null)}
        />
      )}
      {firstWeak < 0 && (
        <p className="mt-2 text-[15px] text-olive">
          Every word came across clearly.
        </p>
      )}
    </div>
  );
}

interface Verdict {
  title: string;
  detail?: string;
  tip?: string;
}

/** Plain-language explanation of what went wrong with one word. */
function verdict(w: AlignedWord): Verdict {
  if (w.errorType === "Omission")
    return {
      title: "You skipped this word",
      detail: 'Say every word, even short ones like "the" and "to".',
    };
  const issues = w.scored?.issues ?? [];
  const weakSounds = (w.scored?.phonemes ?? [])
    .filter((p) => p.accuracy < 70)
    .sort((a, b) => a.accuracy - b.accuracy);
  if (weakSounds.length) {
    const worst = weakSounds[0].phoneme;
    const examples = soundExamples(worst)?.split(/,\s*/);
    const others = weakSounds
      .slice(1, 3)
      .map((p) => `“${soundName(p.phoneme)}”`);
    return {
      title: `The “${soundName(worst)}” sound wasn't clear`,
      detail:
        [
          examples?.length &&
            `It's the sound in ${examples.length > 1 ? `${examples.slice(0, -1).join(", ")} and ${examples.at(-1)}` : examples[0]}.`,
          others.length &&
            `The ${others.join(" and ")} ${others.length > 1 ? "sounds were" : "sound was"} a little unclear too.`,
        ]
          .filter(Boolean)
          .join(" ") || undefined,
      tip: describePhoneme(worst).tip,
    };
  }
  if (issues.includes("UnexpectedBreak"))
    return {
      title: "You paused in the middle here",
      detail: "Keep this phrase together in one breath.",
    };
  if (issues.includes("MissingBreak"))
    return {
      title: "A short pause belongs here",
      detail:
        "Pause briefly at the comma or full stop so listeners can follow.",
    };
  if (issues.includes("Monotone"))
    return {
      title: "Your voice stayed flat here",
      detail: "Let your pitch rise or fall on this word to show what matters.",
    };
  return {
    title: "This word wasn't quite clear",
    detail: "Say it a little more slowly, opening your mouth for each sound.",
  };
}

function WordDetail({
  word,
  recording,
  compact = false,
  onClose,
}: {
  word: AlignedWord;
  recording?: string | null;
  onClose: () => void;
  compact?: boolean;
}) {
  const v = verdict(word);
  const said = word.scored;
  const sounds = (said?.phonemes ?? []).filter((p) => p.phoneme);
  const canPlayYours = Boolean(
    recording && said?.offsetMs !== undefined && said?.durationMs,
  );

  return (
    <div
      className="mt-4 rounded-[9px] bg-tint p-4"
      role="region"
      aria-label={`About "${clean(word.token)}"`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="serif text-[26px] leading-none">{clean(word.token)}</p>
          <p className="mt-2 text-[16px] font-medium">{v.title}</p>
          {v.detail && (
            <p className="mt-0.5 text-[14px] text-muted">{v.detail}</p>
          )}
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          className="-mt-1 -mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-tint-strong"
        >
          <svg
            width="11"
            height="11"
            viewBox="0 0 12 12"
            className="stroke-ink stroke-[1.5]"
            aria-hidden
          >
            <path d="m1 1 10 10M11 1 1 11" />
          </svg>
        </button>
      </div>

      {/* Each sound in the word, coloured by how clear it was. */}
      {!compact && sounds.length > 1 && word.errorType !== "Omission" && (
        <>
          <p className="mt-3 text-[12px] text-muted">
            The sounds in this word, as you said them
          </p>
          <div
            className="mt-1.5 flex flex-wrap items-center gap-1.5"
            aria-label="Sounds in this word"
          >
            {sounds.map((p, i) => (
              <span
                key={i}
                title={`${describePhoneme(p.phoneme).sound}: ${Math.round(p.accuracy)}/100`}
                className={`rounded-full px-2 py-0.5 text-[13px] ${p.accuracy < 60 ? "bg-bad-soft text-bad" : p.accuracy < 80 ? "bg-warn-soft text-warn" : "bg-paper text-muted"}`}
              >
                {soundName(p.phoneme)}
              </span>
            ))}
            <span className="ml-1 text-[12px] text-muted">
              <span className="text-bad">●</span> unclear ·{" "}
              <span className="text-warn">●</span> a little off
            </span>
          </div>
        </>
      )}

      {v.tip && (
        <p className="mt-3 text-[14px]">
          <span className="font-medium">Try this: </span>
          {v.tip}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <PlayChip label="Hear it" src={speech(clean(word.token))} />
        {canPlayYours && (
          <PlayChip
            label="You said"
            src={recording!}
            fromMs={said!.offsetMs!}
            toMs={said!.offsetMs! + said!.durationMs!}
          />
        )}
      </div>
    </div>
  );
}

/** Small play button. With fromMs/toMs it plays only that part of the audio (one word of your recording). */
function PlayChip({
  label,
  src,
  fromMs,
  toMs,
}: {
  label: string;
  src: string;
  fromMs?: number;
  toMs?: number;
}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(
    () => () => {
      audio.current?.pause();
    },
    [],
  );

  async function play() {
    document.querySelectorAll("audio").forEach((a) => a.pause());
    audio.current?.pause();
    const a = new Audio(src);
    audio.current = a;
    if (fromMs !== undefined) {
      // Give the word a little room either side.
      a.currentTime = Math.max(0, fromMs / 1000 - 0.15);
      const end = (toMs ?? fromMs + 800) / 1000 + 0.15;
      a.ontimeupdate = () => {
        if (a.currentTime >= end) {
          a.pause();
          setPlaying(false);
        }
      };
    }
    a.onended = () => setPlaying(false);
    watchPlaybackEnd(a, () => {
      a.pause();
      setPlaying(false);
    });
    setPlaying(true);
    try {
      await a.play();
    } catch {
      setPlaying(false);
    }
  }

  return (
    <button
      onClick={play}
      className="flex items-center gap-2 rounded-full bg-paper py-1.5 pr-3.5 pl-1.5 text-[14px] font-medium hover:bg-tint-strong"
    >
      <span
        className="grid h-7 w-7 place-items-center rounded-full bg-ink text-white"
        aria-hidden
      >
        <svg
          width="10"
          height="10"
          viewBox="0 0 16 16"
          className="translate-x-px fill-current"
        >
          {playing ? (
            <path d="M3 2h3.5v12H3zM9.5 2H13v12H9.5z" />
          ) : (
            <path d="M3 1.5v13l11-6.5z" />
          )}
        </svg>
      </span>
      {label}
    </button>
  );
}
