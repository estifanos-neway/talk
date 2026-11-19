"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Drill } from "./drill";

const PASS = 80;

/**
 * The read-aloud sentences of a lesson. When every sentence has been said clearly (80+), the lesson is marked done.
 */
export function LessonDrills({ sentences, sessionId, lessonIndex, done }: { sentences: string[]; sessionId: string; lessonIndex: number; done: boolean }) {
  const router = useRouter();
  const best = useRef<Map<number, number>>(new Map());
  const [passed, setPassed] = useState(0);
  const [completed, setCompleted] = useState(false);

  async function onScore(i: number, score: number) {
    best.current.set(i, Math.max(best.current.get(i) ?? 0, score));
    const count = [...best.current.values()].filter((s) => s >= PASS).length;
    setPassed(count);
    if (count === sentences.length && !done && !completed) {
      setCompleted(true);
      await fetch("/api/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, lessonIndex, status: "done" }),
      });
      router.refresh();
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3" aria-live="polite">
        <div className="flex gap-1.5" aria-hidden>
          {sentences.map((_, i) => (
            <span key={i} className={`h-2.5 w-8 rounded-full ${i < passed ? "bg-mint" : "bg-sky-deep"}`} />
          ))}
        </div>
        <span className="text-[15px] text-ink-soft">
          {passed} of {sentences.length} said clearly
        </span>
      </div>
      {sentences.map((sentence, i) => (
        <Drill key={i} text={sentence} sessionId={sessionId} lessonIndex={lessonIndex} onScore={(s) => onScore(i, s)} />
      ))}
      {completed && (
        <p className="rounded-3xl bg-mint p-5 font-display text-xl font-bold text-paper">Lesson complete. Every sentence came across clearly.</p>
      )}
    </div>
  );
}
