"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { minutesLeft, RemoveHeld } from "./remove-held";

type Stage = "sounds" | "words" | "moments";

const BARS = 56;
/** Where the line moves during each stage of the analysis (share of the recording's width). */
const RANGE: Record<Stage, [number, number]> = { sounds: [0, 0.5], words: [0.5, 0.88], moments: [0.88, 1] };
const SAYS: Record<Stage, string> = {
  sounds: "Checking how each word sounds",
  words: "Checking grammar and word choice",
  moments: "Picking moments to practise",
};

interface Wait {
  state: "queued" | "running" | "retrying" | "paused" | "held";
  ahead: number;
  startsInSec: number;
  doneInSec: number;
}

/** "less than a minute", "about 1 minute", "about 4 minutes". */
const roughly = (sec: number) => (sec < 60 ? "less than a minute" : `about ${Math.ceil(sec / 60)} minute${Math.ceil(sec / 60) === 1 ? "" : "s"}`);

/** What the line under the shape says, and the note at the bottom, from the honest wait the server reports. */
function words(stage: Stage, wait: Wait | null): { title: string; says: string; note: string } {
  const title = "Checking your recording.";
  if (!wait) return { title, says: SAYS[stage], note: "This takes about a minute. You can leave." };
  if (wait.state === "held") {
    return {
      title: "Waiting an hour.",
      says: `Checking starts in ${minutesLeft(wait.startsInSec)}.`,
      note: "You can leave. Your feedback will be ready here once it's checked.",
    };
  }
  if (wait.state === "paused") {
    return {
      title: "Saved. Checking it soon.",
      says: "Our checking is paused on our side right now. Your recording is safe and will be checked as soon as it's back.",
      note: "Nothing to do. You can leave; it will be ready here.",
    };
  }
  const note = `Ready in ${roughly(wait.doneInSec)}. You can leave.`;
  if (wait.state === "retrying") return { title, says: "Something went wrong on our side. Trying again", note };
  if (wait.state === "queued" && wait.ahead > 0) {
    return { title: "Waiting for its turn.", says: `${wait.ahead} recording${wait.ahead === 1 ? " is" : "s are"} ahead of yours`, note };
  }
  if (wait.state === "queued") return { title, says: "Starting in a moment", note };
  return { title, says: SAYS[stage], note };
}

/** A calm stand-in shape until the real one arrives (or if the server restarted). */
const fallback = (seed: string) => {
  let h = 7;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return Array.from({ length: BARS }, (_, i) => 0.15 + Math.abs(Math.sin(i * 0.9 + (h % 10)) * Math.cos(i * 0.31)) * 0.85);
};

/**
 * Shown while a recording is analysed: the shape of your recording, with a thin line moving across it as it's
 * checked (following the real stages: sounds, then grammar and words, then picking moments), and one plain line
 * saying what's happening. While it waits its turn the line stays at the start and it says how many are ahead and
 * how long it should take. Polls and re-renders the page when it's ready.
 */
export function ProcessingStatus({ id, title: ownTitle, onDone }: { id: string; meta?: string; /** Instead of "Checking your recording." */ title?: string; /** Instead of reloading the page when it's ready. */ onDone?: () => void }) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("sounds");
  const [peaks, setPeaks] = useState<number[]>(() => fallback(id));
  const [pos, setPos] = useState(0);
  const [wait, setWait] = useState<Wait | null>(null);
  const stageRef = useRef<Stage>("sounds");
  const movingRef = useRef(true);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  });

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let every = 2000;
    const poll = async () => {
      try {
        const res = await fetch(`/api/sessions/${id}`, { cache: "no-store" });
        const json = (await res.json()) as { status: string; stage: Stage | null; peaks: number[] | null; wait: Wait | null };
        if (cancelled) return;
        if (json.status !== "processing") {
          setPos(1);
          if (onDoneRef.current) onDoneRef.current();
          else router.refresh();
          return;
        }
        if (json.stage) {
          stageRef.current = json.stage;
          setStage(json.stage);
        }
        if (json.peaks?.length) setPeaks(json.peaks);
        setWait(json.wait ?? null);
        movingRef.current = !json.wait || json.wait.state === "running";
        if (json.wait?.state === "paused" || json.wait?.state === "held") setPos(0);
        // Paused can last hours, held an hour: ask now and then, not every two seconds.
        every = json.wait?.state === "paused" || json.wait?.state === "held" ? 15000 : 2000;
      } catch {
        // Network blip: keep polling.
      }
      if (!cancelled) timer = setTimeout(poll, every);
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
        if (!movingRef.current) return p;
        const [from, to] = RANGE[stageRef.current];
        const start = Math.max(p, from);
        return start + (to - 0.02 - start) * 0.004;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const said = words(stage, wait);
  const { says, note } = said;
  const title = ownTitle && said.title === "Checking your recording." ? ownTitle : said.title;

  return (
    <div className={`${onDone ? "flex-1" : "screen-fixed"} flex flex-col pt-1`}>
      <h1 className="serif text-[clamp(40px,11vw,56px)] italic lg:text-[72px]">{title}</h1>
      <div className="flex flex-1 flex-col justify-center gap-7 lg:max-w-[640px]">
        <div className="relative flex h-24 items-center gap-[3px]" aria-hidden>
          {peaks.map((h, i) => (
            <b key={i} className={`flex-1 rounded-sm transition-colors duration-300 ${i / peaks.length < pos ? "bg-ink" : "bg-[#cfccc4]"}`} style={{ height: `${Math.round(h * 100)}%` }} />
          ))}
          <span className="absolute -top-1.5 -bottom-1.5 w-0.5 rounded-full bg-olive" style={{ left: `${pos * 100}%` }} />
        </div>
        <p key={says} className="step-in text-center text-[18px]" role="status">
          {says}
        </p>
        {wait?.state === "held" && (
          <div className="flex flex-col items-center gap-4 text-center">
            <p className="max-w-md text-[15px] leading-[1.45] text-muted">Talk waits an hour after a call before checking it. Until then you can remove it, and nothing from this call is kept.</p>
            <RemoveHeld id={id} />
          </div>
        )}
      </div>
      <p className="pb-2 text-center text-[13px] text-muted">{note}</p>
    </div>
  );
}
