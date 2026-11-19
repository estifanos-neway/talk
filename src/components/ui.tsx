import type { ReactNode } from "react";
import type { Lesson } from "@/lib/analysis/coach-schema";

export function tone(score: number | null) {
  if (score === null) return { text: "text-muted", bg: "bg-line", soft: "bg-bg" };
  if (score >= 80) return { text: "text-good", bg: "bg-good", soft: "bg-good-soft" };
  if (score >= 60) return { text: "text-warn", bg: "bg-warn", soft: "bg-warn-soft" };
  return { text: "text-bad", bg: "bg-bad", soft: "bg-bad-soft" };
}

export function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-card p-5 ${className}`}>{children}</div>;
}

export function ScoreCard({ label, score, note }: { label: string; score: number | null; note?: ReactNode }) {
  const t = tone(score);
  return (
    <Card className="flex flex-col gap-2">
      <span className="text-sm text-muted">{label}</span>
      <span className={`text-3xl font-semibold tabular-nums ${t.text}`}>{score ?? "–"}</span>
      <div className="h-1.5 overflow-hidden rounded-full bg-line">
        <div className={`h-full ${t.bg}`} style={{ width: `${score ?? 0}%` }} />
      </div>
      {note && <span className="text-xs text-muted">{note}</span>}
    </Card>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
      <span className="text-sm text-muted">{label}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

const PRIORITY_STYLE: Record<Lesson["priority"], string> = {
  high: "bg-bad-soft text-bad",
  medium: "bg-warn-soft text-warn",
  low: "bg-accent-soft text-accent",
};

export function LessonCard({ lesson, defaultOpen = false }: { lesson: Lesson; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group rounded-2xl border border-line bg-card p-5">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs">
            <span className={`rounded-full px-2 py-0.5 font-medium ${PRIORITY_STYLE[lesson.priority]}`}>{lesson.priority} priority</span>
            <span className="capitalize text-muted">{lesson.skill}</span>
          </div>
          <h3 className="mt-2 text-lg font-medium">{lesson.title}</h3>
          <p className="mt-1 text-sm text-muted">{lesson.why}</p>
        </div>
        <span className="mt-1 text-muted transition group-open:rotate-180" aria-hidden>
          ▾
        </span>
      </summary>
      <div className="mt-4 flex flex-col gap-4 border-t border-line pt-4">
        <p className="leading-relaxed">{lesson.explanation}</p>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Examples</p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {lesson.examples.map((ex, i) => (
              <li key={i} className="rounded-lg bg-bg px-3 py-2 text-sm">
                {ex}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl bg-accent-soft p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-accent">Practice</p>
          <p className="mt-1 text-sm">{lesson.exercise.instructions}</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
            {lesson.exercise.items.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ol>
        </div>
      </div>
    </details>
  );
}
