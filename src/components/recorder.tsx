"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { blobToWav16k } from "@/lib/audio/to-wav";

type Phase = "idle" | "recording" | "uploading" | "error";

const MIN_SECONDS = 30;
const MAX_SECONDS = 10 * 60;

export function Recorder({ topic }: { topic: string | null }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const cleanup = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    void audioCtxRef.current?.close();
    timerRef.current = null;
    rafRef.current = null;
    streamRef.current = null;
    audioCtxRef.current = null;
  };

  useEffect(() => cleanup, []);

  // Stop automatically at the length limit.
  useEffect(() => {
    if (phase === "recording" && seconds >= MAX_SECONDS) stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, seconds]);

  async function start() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
      streamRef.current = stream;

      // Live input level, so people can see the mic is picking them up.
      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      audioCtx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += ((v - 128) / 128) ** 2;
        setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();

      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
      recorder.onstop = () => void upload(new Blob(chunksRef.current, { type: recorder.mimeType }));
      recorder.start(1000);
      recorderRef.current = recorder;

      setSeconds(0);
      setPhase("recording");
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch (err) {
      cleanup();
      setPhase("error");
      setError(
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Microphone access was blocked. Allow it in your browser's site settings and try again."
          : "Couldn't start the microphone. Check that one is connected.",
      );
    }
  }

  function stop() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    cleanup();
    setLevel(0);
  }

  async function upload(blob: Blob) {
    setPhase("uploading");
    try {
      const { wav } = await blobToWav16k(blob);
      const body = new FormData();
      body.append("audio", wav, "recording.wav");
      body.append("source", "practice");
      if (topic) body.append("topic", topic);
      const res = await fetch("/api/sessions", { method: "POST", body });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed.");
      router.push(`/sessions/${json.id}`);
    } catch (err) {
      setPhase("error");
      setError(err instanceof Error ? err.message : "Upload failed.");
    }
  }

  const mmss = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const tooShort = phase === "recording" && seconds < MIN_SECONDS;

  return (
    <div className="flex flex-col items-center gap-5 rounded-2xl border border-line bg-card p-8">
      {phase === "recording" ? (
        <>
          <div className="flex items-center gap-3">
            <span className="h-3 w-3 animate-pulse rounded-full bg-bad" aria-hidden />
            <span className="font-mono text-3xl tabular-nums">{mmss}</span>
          </div>
          <div className="h-2 w-56 overflow-hidden rounded-full bg-line" aria-label="Microphone level">
            <div className="h-full bg-accent transition-[width] duration-75" style={{ width: `${level * 100}%` }} />
          </div>
          <button
            onClick={stop}
            disabled={tooShort}
            className="rounded-full bg-fg px-8 py-3 font-medium text-bg disabled:cursor-not-allowed disabled:opacity-40"
          >
            Stop and analyse
          </button>
          <p className="text-sm text-muted">
            {tooShort ? `Keep going: at least ${MIN_SECONDS - seconds}s more for a useful analysis.` : "Stop whenever you're done."}
          </p>
        </>
      ) : phase === "uploading" ? (
        <p className="py-6 text-muted">Uploading your recording…</p>
      ) : (
        <>
          <button onClick={start} className="rounded-full bg-accent px-8 py-3 font-medium text-white hover:opacity-90">
            Start recording
          </button>
          <p className="text-sm text-muted">Speak for 1–3 minutes. Your audio is analysed and then discarded.</p>
          {error && <p className="max-w-md text-center text-sm text-bad">{error}</p>}
        </>
      )}
    </div>
  );
}
