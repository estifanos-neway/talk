"use client";

/**
 * Reward sounds: a soft marimba, made in the browser (no files to load). One note for a good try, two rising for a
 * finished lesson, three for a new level or the daily goal. Calm enough to hear many times a day. On phones the
 * Web Audio output follows the silent switch, and the learner can turn sounds off in the menu (kept per device).
 */

export type Reward = "try" | "lesson" | "level" | "goal";

const KEY = "talk.sounds";
const EVENT = "talk:sounds";

export function soundsOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundsOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

/** For useSyncExternalStore: re-read when the setting changes in this tab or another. */
export function subscribeSounds(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** C5, E5, G5: a major chord climbing, never harsh. */
const NOTES: Record<Reward, number[]> = {
  try: [659.25],
  lesson: [523.25, 783.99],
  level: [523.25, 659.25, 783.99],
  goal: [523.25, 659.25, 783.99],
};

let ctx: AudioContext | null = null;

/** One marimba note: a warm fundamental with a short, bright wooden partial (about 4x) that dies away fast. */
function note(ac: AudioContext, freq: number, at: number, volume: number) {
  const out = ac.createGain();
  out.gain.value = volume;
  out.connect(ac.destination);
  for (const [ratio, level, decay] of [
    [1, 1, 0.9],
    [3.93, 0.28, 0.12],
    [9.2, 0.05, 0.04],
  ] as const) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "sine";
    osc.frequency.value = freq * ratio;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + decay + 0.05);
  }
}

export function playReward(kind: Reward) {
  // A light tap on phones that have one, even with sounds off: it's part of the reward, not noise.
  navigator.vibrate?.(kind === "try" ? 15 : kind === "lesson" ? [20, 60, 20] : [20, 60, 20, 60, 30]);
  if (!soundsOn()) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const start = ctx.currentTime + 0.02;
    const volume = kind === "goal" ? 0.12 : kind === "try" ? 0.14 : 0.18;
    NOTES[kind].forEach((f, i) => note(ctx!, f, start + i * 0.14, volume));
  } catch {
    // No audio here (old browser, blocked): the picture still celebrates.
  }
}
