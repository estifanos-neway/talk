"use client";

import { useEffect, useRef } from "react";

/**
 * The record button. While recording it turns olive and three soft blobs swell with your voice, each a beat behind
 * the last, wobbling as they go; loud moments throw off small sparks. Driven straight from the mic level, without
 * re-rendering.
 */
export function MicButton({
  recording,
  level,
  busy,
  label,
  onClick,
  large = false,
  disabled = false,
}: {
  recording: boolean;
  level: number;
  busy: boolean;
  label: string;
  onClick: () => void;
  /** The bigger button, for the main record screen. */
  large?: boolean;
  disabled?: boolean;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const blobs = useRef<(HTMLSpanElement | null)[]>([]);
  const levelRef = useRef(0);
  useEffect(() => {
    levelRef.current = level;
  }, [level]);
  useEffect(() => {
    if (!recording) return;
    const scales = [1, 1, 1];
    let smooth = 0;
    let lastSpark = 0;
    let raf = 0;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const tick = (now: number) => {
      const v = Math.min(1, levelRef.current * 1.8);
      smooth += (v - smooth) * 0.35;
      // Kept close to the button so they never cover the question above or the text below.
      const goals = [
        1.12 + smooth * 0.3,
        1.24 + smooth * 0.42,
        1.36 + smooth * 0.5,
      ];
      const ease = [0.3, 0.16, 0.08];
      blobs.current.forEach((b, i) => {
        if (!b) return;
        scales[i] +=
          ((reduce ? 1.3 + i * 0.25 : goals[i]) - scales[i]) * ease[i];
        b.style.transform = `scale(${scales[i].toFixed(3)})`;
      });
      if (!reduce && v > 0.75 && now - lastSpark > 120 && stage.current) {
        lastSpark = now;
        const s = document.createElement("span");
        s.className =
          "pointer-events-none absolute h-2 w-2 rounded-full bg-olive";
        const a = Math.random() * Math.PI * 2;
        const d = 60 + v * 25;
        stage.current.append(s);
        s.animate(
          [
            { transform: "translate(0,0) scale(1)", opacity: 0.6 },
            {
              transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px) scale(.3)`,
              opacity: 0,
            },
          ],
          { duration: 700, easing: "cubic-bezier(.2,.8,.3,1)" },
        ).onfinish = () => s.remove();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [recording]);

  return (
    <div
      ref={stage}
      className={`relative my-4 grid place-items-center ${large ? "h-[132px] w-[132px]" : "h-24 w-24"}`}
    >
      {recording &&
        [0.22, 0.14, 0.08].map((o, i) => (
          <span
            key={i}
            ref={(el) => {
              blobs.current[i] = el;
            }}
            className="mic-blob absolute inset-0 rounded-full bg-olive"
            style={{
              opacity: o,
              animationDuration: `${2.6 + i * 0.8}s`,
              animationDirection: i === 1 ? "reverse" : "normal",
            }}
            aria-hidden
          />
        ))}
      <button
        onClick={onClick}
        disabled={busy || disabled}
        aria-label={label}
        className={`relative grid place-items-center rounded-full text-white ${large ? "h-[132px] w-[132px]" : "h-24 w-24"} transition-transform disabled:hover:scale-100 ${busy ? "opacity-60" : ""} ${disabled && !recording && !busy ? "opacity-35" : ""} ${
          recording
            ? "bg-olive"
            : "bg-ink shadow-[0_0_0_10px_var(--tint-strong)] hover:scale-[1.03]"
        }`}
      >
        {busy ? (
          <Spinner />
        ) : recording ? (
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            className="fill-current"
            aria-hidden
          >
            <rect x="6" y="6" width="12" height="12" rx="2" />
          </svg>
        ) : (
          <svg
            width="30"
            height="30"
            viewBox="0 0 24 24"
            className="fill-none stroke-current stroke-[1.8]"
            aria-hidden
          >
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </svg>
        )}
      </button>
    </div>
  );
}

function Spinner() {
  return (
    <span
      className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent"
      aria-label="Working"
    />
  );
}
