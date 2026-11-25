"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Plays text in Talk's clear example voice. Tap again to stop; the icon shows play or pause, and goes back to play
 * when it ends. The audio element is kept, so the end is always heard (a dropped element never reports it).
 */
export function useSpeech(text: string) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(
    () => () => {
      audio.current?.pause();
      audio.current = null;
    },
    [text],
  );
  const toggle = () => {
    if (playing && audio.current) {
      stop(audio.current);
      setPlaying(false);
      return;
    }
    audio.current ??= speech(text, () => setPlaying(false));
    setPlaying(true);
    void restart(audio.current).catch(() => setPlaying(false));
  };
  return { playing, toggle };
}

function speech(text: string, onStop: () => void) {
  const a = new Audio(`/api/speech?text=${encodeURIComponent(text)}`);
  for (const e of ["ended", "error", "pause"]) a.addEventListener(e, onStop);
  return a;
}

function stop(a: HTMLAudioElement) {
  a.pause();
  a.currentTime = 0;
}

function restart(a: HTMLAudioElement) {
  a.currentTime = 0;
  return a.play();
}

export const PlayIcon = ({ size = 11 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className="translate-x-px fill-current" aria-hidden>
    <path d="M3 1.5v13l11-6.5z" />
  </svg>
);

export const PauseIcon = ({ size = 11 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className="fill-current" aria-hidden>
    <path d="M3.5 2h3v12h-3zM9.5 2h3v12h-3z" />
  </svg>
);
