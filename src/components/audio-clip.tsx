"use client";

import { watchPlaybackEnd } from "@/lib/audio/playback-end";
import { useEffect, useRef, useState } from "react";

const BARS = 48;

/**
 * Play button, a waveform drawn from the actual audio, and elapsed / total time. Tap the waveform to seek.
 * Sound never starts on its own.
 */
export function AudioClip({ src, label, caption, compact = false }: { src: string; label: string; caption?: string; compact?: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);

  // Measure the waveform once, from the real audio.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const buf = await (await fetch(src)).arrayBuffer();
        const ctx = new AudioContext();
        const decoded = await ctx.decodeAudioData(buf);
        void ctx.close();
        const data = decoded.getChannelData(0);
        const step = Math.floor(data.length / BARS) || 1;
        const raw = Array.from({ length: BARS }, (_, i) => {
          let sum = 0;
          for (let j = i * step; j < Math.min((i + 1) * step, data.length); j++) sum += data[j] * data[j];
          return Math.sqrt(sum / step);
        });
        const max = Math.max(...raw, 0.0001);
        if (!cancelled) {
          setPeaks(raw.map((v) => Math.max(0.08, v / max)));
          setDuration(decoded.duration);
        }
      } catch {
        if (!cancelled) setPeaks(Array.from({ length: BARS }, (_, i) => 0.25 + 0.2 * Math.abs(Math.sin(i * 1.7))));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const onTime = () => setTime(a.currentTime);
    const onEnd = () => setPlaying(false);
    const onMeta = () => Number.isFinite(a.duration) && setDuration(a.duration);
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("ended", onEnd);
    a.addEventListener("loadedmetadata", onMeta);
    const unwatch = watchPlaybackEnd(a, () => {
      a.pause();
      setPlaying(false);
    });
    return () => {
      unwatch();
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("ended", onEnd);
      a.removeEventListener("loadedmetadata", onMeta);
    };
  }, []);

  async function toggle() {
    const a = audio.current;
    if (!a) return;
    if (playing) {
      a.pause();
      setPlaying(false);
      return;
    }
    // Only one clip plays at a time.
    document.querySelectorAll("audio").forEach((other) => other !== a && other.pause());
    try {
      await a.play();
      setPlaying(true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  const progress = duration ? time / duration : 0;
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

  return (
    <div>
      <div className={`grid items-center ${compact ? "grid-cols-[40px_1fr_auto] gap-3" : "grid-cols-[48px_1fr_auto] gap-4"}`}>
        <button
          onClick={toggle}
          aria-label={`${playing ? "Pause" : "Play"} ${label}`}
          className={`grid place-items-center rounded-full bg-ink text-white ${compact ? "h-10 w-10" : "h-12 w-12"}`}
        >
          {playing ? (
            <svg width="14" height="14" viewBox="0 0 14 14" className="fill-current" aria-hidden>
              <rect x="2" y="1" width="3.5" height="12" rx="1" />
              <rect x="8.5" y="1" width="3.5" height="12" rx="1" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 16 16" className="translate-x-px fill-current" aria-hidden>
              <path d="M3 1.5v13l11-6.5z" />
            </svg>
          )}
        </button>
        <div className="relative h-11 min-w-0">
          <svg viewBox={`0 0 ${BARS * 6} 44`} preserveAspectRatio="none" className="h-full w-full" aria-hidden>
            {(peaks ?? Array.from({ length: BARS }, () => 0.1)).map((p, i) => {
              const h = Math.max(3, p * 40);
              return (
                <line
                  key={i}
                  x1={i * 6 + 3}
                  x2={i * 6 + 3}
                  y1={22 - h / 2}
                  y2={22 + h / 2}
                  strokeWidth="3"
                  strokeLinecap="round"
                  stroke={i / BARS < progress ? "var(--ink)" : "#c6c3bc"}
                />
              );
            })}
          </svg>
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.05}
            value={time}
            aria-label={`Seek ${label}`}
            onChange={(e) => {
              const a = audio.current;
              if (a) a.currentTime = Number(e.target.value);
              setTime(Number(e.target.value));
            }}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>
        <span className="text-[14px] whitespace-nowrap tabular-nums">
          {fmt(time)} / {fmt(duration)}
        </span>
      </div>
      {(caption || failed) && (
        <p className={`mt-1 text-[12px] ${failed ? "text-bad" : "text-muted"} ${compact ? "ml-[52px]" : "ml-16"} ${failed ? "" : "hidden sm:block"}`}>{failed ? "Couldn't play this. Check your sound, then try again." : caption}</p>
      )}
      <audio ref={audio} src={src} preload="metadata" />
    </div>
  );
}
