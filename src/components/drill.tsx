"use client";

import { useEffect, useState } from "react";
import type { ScoredWord } from "@/lib/align";
import { formatSeconds, useRecorder } from "@/lib/audio/use-recorder";
import { ScoredSentence } from "./scored-sentence";

interface DrillResult {
  scores: { pronunciation: number; accuracy: number; fluency: number; completeness: number };
  words: ScoredWord[];
}

/**
 * Read-aloud practice for one sentence: tap to record, tap to stop, see each word scored.
 */
export function Drill({ text, sessionId, lessonIndex, onScore }: { text: string; sessionId?: string; lessonIndex?: number; onScore?: (score: number) => void }) {
  const [result, setResult] = useState<DrillResult | null>(null);
  const [best, setBest] = useState<number | null>(null);
  // The latest attempt, kept in this browser so "You said" can replay a single word.
  const [mine, setMine] = useState<string | null>(null);
  useEffect(() => () => void (mine && URL.revokeObjectURL(mine)), [mine]);

  const rec = useRecorder({
    maxSeconds: 25,
    onDone: async (wav) => {
      setMine(URL.createObjectURL(wav));
      const body = new FormData();
      body.append("audio", wav, "drill.wav");
      body.append("text", text);
      if (sessionId) body.append("sessionId", sessionId);
      if (lessonIndex !== undefined) body.append("lessonIndex", String(lessonIndex));
      const res = await fetch("/api/drills", { method: "POST", body });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Scoring failed. Try again.");
      setResult(json);
      setBest((b) => Math.max(b ?? 0, json.scores.pronunciation));
      onScore?.(json.scores.pronunciation);
      rec.reset();
    },
  });

  const score = result?.scores.pronunciation ?? null;
  const tone = score === null ? "" : score >= 80 ? "text-mint" : score >= 60 ? "text-amber" : "text-rose";

  return (
    <div className="rounded-[12px] bg-tint p-5">
      {result ? (
        <ScoredSentence key={mine ?? "r"} text={text} words={result.words} recording={mine} className="serif text-[24px] leading-[1.35] tracking-[-0.02em] sm:text-[28px]" />
      ) : (
        <p className="serif text-[24px] leading-snug tracking-[-0.02em] sm:text-[28px]">{text}</p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {rec.state === "recording" ? (
          <button
            onClick={rec.stop}
            className="flex items-center gap-3 rounded-full bg-bad px-5 py-2.5 font-medium text-white"
            aria-label="Stop recording"
          >
            <span className="flex h-5 items-end gap-0.5" aria-hidden>
              {[0.6, 1, 0.75].map((m, i) => (
                <span key={i} className="w-1 rounded-full bg-white" style={{ height: `${Math.max(20, rec.level * 100 * m)}%` }} />
              ))}
            </span>
            Stop {formatSeconds(rec.seconds)}
          </button>
        ) : rec.state === "processing" ? (
          <span className="rounded-full bg-tint px-5 py-2.5 font-medium text-muted">Scoring…</span>
        ) : (
          <button
            onClick={rec.start}
            className="rounded-full bg-ink px-5 py-2.5 font-medium text-white hover:bg-[#41413e]"
          >
            {result ? "Try again" : "Say it"}
          </button>
        )}
        {rec.state === "idle" && !result && <HearIt text={text} />}
        {score !== null && rec.state !== "recording" && (
          <p className="text-[15px]">
            <span className={`serif text-[28px] tabular-nums ${tone}`}>{score}</span>
            <span className="text-muted">
              {" "}
              {score >= 85 ? "Clear and natural." : score >= 70 ? "Good. Fix the highlighted words." : "Listen for the highlighted words and try again."}
              {best !== null && best > score && ` Best so far: ${best}.`}
            </span>
          </p>
        )}
      </div>
      {rec.error && <p className="mt-3 text-[15px] text-rose">{rec.error}</p>}
    </div>
  );
}

/** Plays the sentence in a clear example voice, so the learner hears it before saying it. */
function HearIt({ text }: { text: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <button
      onClick={() => {
        const a = new Audio(`/api/speech?text=${encodeURIComponent(text)}`);
        setPlaying(true);
        a.onended = a.onerror = () => setPlaying(false);
        void a.play().catch(() => setPlaying(false));
      }}
      className="flex items-center gap-2 rounded-full border-[1.5px] border-line px-4 py-2 text-[15px] hover:bg-tint"
    >
      <svg width="12" height="12" viewBox="0 0 16 16" className={`fill-current ${playing ? "opacity-40" : ""}`} aria-hidden>
        <path d="M3 1.5v13l11-6.5z" />
      </svg>
      Hear it
    </button>
  );
}
