"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Stage = "sounds" | "words" | "moments";

const BARS = 56;
/** Where the line moves during each stage of the analysis (share of the recording's width). */
const RANGE: Record<Stage, [number, number]> = { sounds: [0, 0.5], words: [0.5, 0.88], moments: [0.88, 1] };
const SAYS: Record<Stage, string> = {
  sounds: "Checking how each word sounds",
  words: "Checking grammar and word choice",
  moments: "Picking moments to practise",
};

/** A calm stand-in shape until the real one arrives (or if the server restarted). */
const fallback = (seed: string) => {
  let h = 7;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return Array.from({ length: BARS }, (_, i) => 0.15 + Math.abs(Math.sin(i * 0.9 + (h % 10)) * Math.cos(i * 0.31)) * 0.85);
};

/**
 * Shown while a recording is analysed: the shape of your recording, with a thin line moving across it as it's
 * checked (following the real stages: sounds, then grammar and words, then picking moments), and one plain line
 * saying what's happening. Polls and re-renders the page when it's ready.
 */
export function ProcessingStatus({ id }: { id: string; meta?: string }) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("sounds");
  const [peaks, setPeaks] = useState<number[]>(() => fallback(id));
  const [pos, setPos] = useState(0);
  const stageRef = useRef<Stage>("sounds");

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const res = await fetch(`/api/sessions/${id}`, { cache: "no-store" });
        const json = (await res.json()) as { status: string; stage: Stage | null; peaks: number[] | null };
        if (cancelled) return;
        if (json.status !== "processing") {
          setPos(1);
          router.refresh();
          return;
        }
        if (json.stage) {
          stageRef.current = json.stage;
          setStage(json.stage);
        }
        if (json.peaks?.length) setPeaks(json.peaks);
      } catch {
        // Network blip: keep polling.
      }
      if (!cancelled) timer = setTimeout(poll, 2000);
    };
    poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, router]);

  // The line creeps towards the end of the current stage, slowing as it gets close, so it never runs ahead.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      setPos((p) => {
        const [from, to] = RANGE[stageRef.current];
        const start = Math.max(p, from);
        return start + (to - 0.02 - start) * 0.004;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="screen-fixed flex flex-col pt-1">
      <h1 className="serif text-[clamp(40px,11vw,56px)] italic lg:text-[72px]">Checking your recording.</h1>
      <div className="flex flex-1 flex-col justify-center gap-7 lg:max-w-[640px]">
        <div className="relative flex h-24 items-center gap-[3px]" aria-hidden>
          {peaks.map((h, i) => (
            <b key={i} className={`flex-1 rounded-sm transition-colors duration-300 ${i / peaks.length < pos ? "bg-ink" : "bg-[#cfccc4]"}`} style={{ height: `${Math.round(h * 100)}%` }} />
          ))}
          <span className="absolute -top-1.5 -bottom-1.5 w-0.5 rounded-full bg-olive" style={{ left: `${pos * 100}%` }} />
        </div>
        <p key={stage} className="step-in text-center text-[18px]" role="status">
          {SAYS[stage]}
        </p>
      </div>
      <p className="pb-2 text-center text-[13px] text-muted">This takes about a minute. You can leave.</p>
    </div>
  );
}
