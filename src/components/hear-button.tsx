"use client";

import { useEffect, useRef, useState } from "react";
import { watchPlaybackEnd } from "@/lib/audio/playback-end";

/**
 * Plays text in Talk's clear example voice. Tap again to stop; the icon shows play or pause, and goes back to play
 * when it ends. The audio element is kept, so the end is always heard (a dropped element never reports it).
 */
export function useSpeech(text: string) {
  return useClipAudio(`/api/speech?text=${encodeURIComponent(text)}`);
}

/** The same for any audio address (e.g. a clip of the user's own voice). */
export function useClipAudio(url: string) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(
    () => () => {
      audio.current?.pause();
      audio.current = null;
    },
    [url],
  );
  const toggle = () => {
    if (playing && audio.current) {
      stop(audio.current);
      setPlaying(false);
      return;
    }
    audio.current ??= load(url, () => setPlaying(false));
    setPlaying(true);
    void restart(audio.current).catch(() => setPlaying(false));
  };
  return { playing, toggle };
}

function load(url: string, onStop: () => void) {
  const a = new Audio(url);
  a.addEventListener("pause", onStop);
  // Also when Safari stops at the last sound without saying "ended" (src/lib/audio/playback-end.ts).
  watchPlaybackEnd(a, () => {
    a.pause();
    onStop();
  });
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
