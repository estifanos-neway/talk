"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { blobToWav16k } from "./to-wav";

export type RecorderState = "idle" | "recording" | "processing" | "error";

/**
 * Microphone recording for the browser: live input level, elapsed seconds, and the result as a 16 kHz WAV.
 * `onDone` receives the WAV when recording stops.
 */
export function useRecorder({ onDone, maxSeconds = 600 }: { onDone: (wav: Blob, durationSec: number) => void | Promise<void>; maxSeconds?: number }) {
  const [state, setState] = useState<RecorderState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafRef = useRef<number | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  });

  const release = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    void ctxRef.current?.close();
    timerRef.current = rafRef.current = null;
    streamRef.current = null;
    ctxRef.current = null;
    setLevel(0);
  }, []);

  useEffect(() => release, [release]);

  const stop = useCallback(() => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    release();
  }, [release]);

  const maxRef = useRef(maxSeconds);
  useEffect(() => {
    maxRef.current = maxSeconds;
  });

  const start = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
      streamRef.current = stream;

      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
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
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        setState("processing");
        try {
          const { wav, durationSec } = await blobToWav16k(new Blob(chunksRef.current, { type: recorder.mimeType }));
          await onDoneRef.current(wav, durationSec);
        } catch (err) {
          setState("error");
          setError(err instanceof Error ? err.message : "Something went wrong with the recording.");
        }
      };
      recorder.start(1000);
      recorderRef.current = recorder;

      setSeconds(0);
      setState("recording");
      let elapsed = 0;
      timerRef.current = setInterval(() => {
        elapsed += 1;
        setSeconds(elapsed);
        if (elapsed >= maxRef.current) stop(); // stop automatically at the length limit
      }, 1000);
    } catch (err) {
      release();
      setState("error");
      setError(
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Microphone access is blocked. Allow it in your browser's site settings, then try again."
          : "The microphone didn't start. Check that one is connected.",
      );
    }
  }, [release, stop]);

  const reset = useCallback(() => {
    setState("idle");
    setError(null);
  }, []);

  return { state, seconds, level, error, start, stop, reset, setState, setError };
}

export const formatSeconds = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
