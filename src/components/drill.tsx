"use client";

import { useState } from "react";
import { formatSeconds, useRecorder } from "@/lib/audio/use-recorder";

interface DrillWord {
  word: string;
  accuracy: number;
  errorType: string;
}
interface DrillResult {
  scores: { pronunciation: number; accuracy: number; fluency: number; completeness: number };
  words: DrillWord[];
}

const norm = (w: string) => w.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9']/g, "");

/**
 * Lines the scored words up with the sentence the user was asked to read, so skipped words show as skipped
 * and extra words are ignored.
 */
function alignToSentence(text: string, words: DrillWord[]) {
  const scored = words.filter((w) => w.errorType !== "Insertion");
  let cursor = 0;
  return text.split(/\s+/).filter(Boolean).map((token) => {
    const target = norm(token);
    for (let j = cursor; j < scored.length; j++) {
      if (norm(scored[j].word) === target) {
        cursor = j + 1;
        return { token, accuracy: scored[j].accuracy, errorType: scored[j].errorType };
      }
    }
    return { token, accuracy: 0, errorType: "Omission" };
  });
}

/**
 * Read-aloud practice for one sentence: tap to record, tap to stop, see each word scored.
 */
export function Drill({ text, sessionId, lessonIndex, onScore }: { text: string; sessionId?: string; lessonIndex?: number; onScore?: (score: number) => void }) {
  const [result, setResult] = useState<DrillResult | null>(null);
  const [best, setBest] = useState<number | null>(null);

  const rec = useRecorder({
    maxSeconds: 25,
    onDone: async (wav) => {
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
    <div className="rounded-3xl bg-paper p-5">
      <p className="font-display text-xl font-semibold leading-snug sm:text-2xl">
        {result
          ? alignToSentence(text, result.words).map((w, i) => {
              const missed = w.errorType === "Omission";
              const weak = missed || w.accuracy < 80 || w.errorType === "Mispronunciation";
              return (
                <span key={i}>
                  <span
                    title={missed ? "You skipped this word" : `${Math.round(w.accuracy)} out of 100`}
                    className={
                      weak ? `rounded-md px-1 ${missed ? "bg-sky-deep text-ink-soft line-through" : w.accuracy < 60 ? "bg-rose-soft text-rose" : "bg-amber-soft text-amber"}` : "text-mint"
                    }
                  >
                    {w.token}
                  </span>{" "}
                </span>
              );
            })
          : text}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {rec.state === "recording" ? (
          <button
            onClick={rec.stop}
            className="flex items-center gap-3 rounded-full bg-rose px-5 py-2.5 font-semibold text-paper"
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
          <span className="rounded-full bg-sky-deep px-5 py-2.5 font-semibold text-ink-soft">Scoring…</span>
        ) : (
          <button
            onClick={rec.start}
            className="rounded-full bg-ultra px-5 py-2.5 font-semibold text-paper shadow-[0_3px_0_var(--ultra-deep)] transition-transform hover:-translate-y-0.5"
          >
            {result ? "Try again" : "Say it"}
          </button>
        )}
        {score !== null && rec.state !== "recording" && (
          <p className="text-[15px]">
            <span className={`font-display text-2xl font-extrabold tabular-nums ${tone}`}>{score}</span>
            <span className="text-ink-soft">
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
