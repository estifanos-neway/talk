import type { PathView } from "./service";

/**
 * What Continue says: the next stop on the path (the current or next chapter, else quick fixes), or a first talk when
 * the path is empty. Today's first row and the daily reminder both use it, so the reminder names the same stop.
 * Continue always opens Your path, whatever the stop (the owner's rule, TAL-53): the learner sees where they are and
 * starts the stop from there.
 */
export const CONTINUE_HREF = "/path";

export interface ContinueTarget {
  /** Always Your path. */
  href: string;
  /** The stop's name and its minutes, or null when there is no stop yet (Continue opens a talk instead). */
  stop: { label: string; minutes: number } | null;
  detail: string;
  /** How far into the current chapter, for Today's bar. */
  progress: number | null;
}

export function continueTarget(path: Pick<PathView, "chapters" | "quick">): ContinueTarget {
  const current = path.chapters.find((c) => c.state === "current") ?? path.chapters.find((c) => c.state === "next");
  if (current)
    return {
      href: CONTINUE_HREF,
      stop: { label: current.label, minutes: current.minutes },
      detail: current.done
        ? `${current.label} · step ${Math.min(current.done + 1, current.total)} of ${current.total} · ${current.minutes} min left`
        : `${current.label} · about ${current.minutes} min`,
      progress: current.done ? current.done / Math.max(1, current.total) : null,
    };
  if (path.quick)
    return {
      href: CONTINUE_HREF,
      stop: { label: "Quick fixes", minutes: path.quick.minutes },
      detail: `Quick fixes · ${path.quick.count} slip${path.quick.count === 1 ? "" : "s"} · about ${path.quick.minutes} min`,
      progress: null,
    };
  return { href: CONTINUE_HREF, stop: null, detail: "Talk for a minute about anything, and your path grows", progress: null };
}
