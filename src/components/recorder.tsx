"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatSeconds, useRecorder } from "@/lib/audio/use-recorder";

const MIN_SECONDS = 30;
const BARS = 36;

/** One big record button. While recording: a live waveform of your voice, the time, and Finish. */
export function Recorder({ topic }: { topic: string | null }) {
  const router = useRouter();
  const rec = useRecorder({
    maxSeconds: 10 * 60,
    onDone: async (wav) => {
      const body = new FormData();
      body.append("audio", wav, "recording.wav");
      body.append("source", "practice");
      if (topic) body.append("topic", topic);
      const res = await fetch("/api/sessions", { method: "POST", body });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed. Try again.");
      router.push(`/sessions/${json.id}`);
    },
  });

  // A rolling history of the input level, drawn as bars.
  const level = useRef(0);
  useEffect(() => {
    level.current = rec.level;
  }, [rec.level]);
  const [history, setHistory] = useState<number[]>(() => Array(BARS).fill(0));
  const recording = rec.state === "recording";
  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setHistory((h) => [...h.slice(1), level.current]), 110);
    return () => clearInterval(t);
  }, [recording]);

  const tooShort = recording && rec.seconds < MIN_SECONDS;

  if (recording || rec.state === "processing") {
    return (
      <div className="flex w-full flex-col items-center gap-6">
        <div className="flex h-24 w-full max-w-[420px] items-center justify-between" aria-hidden>
          {history.map((v, i) => (
            <span key={i} className="w-[4px] rounded-full bg-ink transition-[height] duration-100" style={{ height: `${Math.max(6, Math.min(100, v * 160))}%`, opacity: 0.35 + (i / BARS) * 0.65 }} />
          ))}
        </div>
        <p className="font-sans text-[34px] tabular-nums" aria-live="off">
          {formatSeconds(rec.seconds)}
        </p>
        {rec.state === "processing" ? (
          <p className="text-muted" role="status">
            Uploading…
          </p>
        ) : (
          <>
            <button
              onClick={rec.stop}
              disabled={tooShort}
              className="inline-flex min-h-12 w-full max-w-[420px] items-center justify-center rounded-[7px] bg-ink px-6 font-medium text-white hover:bg-[#41413e] disabled:opacity-45"
            >
              Finish recording
            </button>
            <p className="h-5 text-[14px] text-muted">{tooShort ? `Keep going: ${MIN_SECONDS - rec.seconds}s more for a useful analysis` : "Finish whenever you're ready"}</p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <button
        onClick={rec.start}
        aria-label="Start recording"
        className="group relative grid h-[132px] w-[132px] place-items-center rounded-full bg-ink text-white transition-transform hover:scale-[1.03] lg:h-[168px] lg:w-[168px]"
      >
        <span className="absolute -inset-3 rounded-full bg-ink/8 transition-transform group-hover:scale-105" aria-hidden />
        <svg width="34" height="34" viewBox="0 0 24 24" className="relative fill-none stroke-current stroke-[1.8]" aria-hidden>
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      </button>
      <p className="text-[14px] text-muted">Tap and talk for a minute or two</p>
      {rec.error && (
        <p className="max-w-sm text-center text-[15px] text-bad" role="alert">
          {rec.error}
        </p>
      )}
    </div>
  );
}
