import Link from "next/link";
import type { ReactNode } from "react";
import type { Goal, Moment } from "@/lib/profile";
import { SKILLS, type SessionSource, type SkillName } from "@/lib/types";
import type { VoiceprintSkill } from "./voiceprint";

export const SHORT_LABEL: Record<SkillName, string> = {
  pronunciation: "Sounds",
  fluency: "Flow",
  prosody: "Rhythm",
  grammar: "Grammar",
  vocabulary: "Words",
  clarity: "Clarity",
  relevance: "Answers",
};

const GENERIC_ADVICE: Record<SkillName, string> = {
  pronunciation: "Read-aloud drills on your weak sounds are the fastest way to lift this.",
  fluency: "Pause silently instead of saying \"um\", and keep a steady pace.",
  prosody: "Stress the key word in each sentence so listeners hear what matters.",
  grammar: "Your lessons target the patterns you slip on most.",
  vocabulary: "Swap general words like \"good\" and \"very\" for precise ones.",
  clarity: "Lead with your main point, then give the detail.",
  relevance: "Answer the question first, in one sentence, then explain.",
};

export function toVoiceprintSkills(
  skills: { key: SkillName; current: number | null; change: number | null; history?: { score: number }[] }[],
  adviceFor?: (key: SkillName) => string | undefined,
): VoiceprintSkill[] {
  return SKILLS.map((meta) => {
    const s = skills.find((x) => x.key === meta.key);
    return {
      key: meta.key,
      label: meta.label,
      short: SHORT_LABEL[meta.key],
      description: meta.description,
      score: s?.current ?? null,
      change: s?.change ?? null,
      advice: adviceFor?.(meta.key) ?? GENERIC_ADVICE[meta.key],
      history: s?.history?.map((h) => h.score),
    };
  });
}

export function scoreClass(score: number | null) {
  if (score === null) return "text-muted";
  if (score >= 80) return "text-mint";
  if (score >= 60) return "text-amber";
  return "text-rose";
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-4">
      <h2 className="serif text-[28px]">{children}</h2>
      {action}
    </div>
  );
}

export function GoalMeter({ goal }: { goal: Goal }) {
  const pct = Math.round(goal.progress * 100);
  const reached = goal.progress >= 1;
  return (
    <div className="rounded-2xl bg-paper p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium leading-snug">{goal.title}</p>
        <p className="shrink-0 text-[17px] font-medium tabular-nums">
          {goal.current}
          <span className="text-sm font-medium text-muted">
            {goal.unit} / {goal.target}
            {goal.unit}
          </span>
        </p>
      </div>
      <div
        className="mt-3 h-3 overflow-hidden rounded-full bg-tint-strong"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${goal.title}: ${pct}%`}
      >
        <div className={`h-full rounded-full ${reached ? "bg-mint" : "bg-marigold"}`} style={{ width: `${Math.max(pct, 4)}%` }} />
      </div>
      <p className="mt-2 text-sm text-muted">{reached ? "Reached. Keep it there." : goal.detail}</p>
    </div>
  );
}

const VERDICT_STYLE: Record<Moment["verdict"], { label: string; className: string }> = {
  "answered well": { label: "Answered well", className: "bg-mint-soft text-mint" },
  "partly answered": { label: "Partly answered", className: "bg-amber-soft text-amber" },
  "missed the point": { label: "Missed the question", className: "bg-rose-soft text-rose" },
};

export function VerdictChip({ verdict }: { verdict: Moment["verdict"] }) {
  const v = VERDICT_STYLE[verdict];
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-[13px] font-medium ${v.className}`}>{v.label}</span>;
}

/** A question-and-answer moment shown as a tiny conversation, with a better answer revealed on demand. */
export function MomentCard({
  context,
  whatYouSaid,
  verdict,
  feedback,
  strongerAnswer,
  footer,
}: Pick<Moment, "context" | "whatYouSaid" | "verdict" | "feedback" | "strongerAnswer"> & { footer?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="max-w-[85%] self-start rounded-[16px] rounded-bl-[4px] bg-tint px-4 py-2.5 text-[15px]">{context}</div>
      <div className="max-w-[85%] self-end rounded-[12px] bg-ink px-4 py-2.5 text-[15px] text-paper">{whatYouSaid}</div>
      <div className="self-end text-right">
        <VerdictChip verdict={verdict} />
      </div>
      <p className="text-[15px] text-muted">{feedback}</p>
      <Link
        href={`/practice?topic=${encodeURIComponent(context)}`}
        className="w-fit rounded-full bg-paper px-4 py-1.5 text-sm font-medium text-ink underline-offset-4 hover:underline"
      >
        Practise this answer
      </Link>
      {strongerAnswer && (
        <details className="group rounded-[9px] bg-olive-soft px-4 py-2.5">
          <summary className="cursor-pointer list-none font-medium marker:hidden">
            <span className="group-open:hidden">Show a stronger answer</span>
            <span className="hidden group-open:inline">A stronger answer</span>
          </summary>
          <p className="mt-1.5 text-[15px]">{strongerAnswer}</p>
        </details>
      )}
      {footer}
    </div>
  );
}

const SOURCE_LABEL: Record<SessionSource, string> = { meeting: "Meeting", practice: "Practice", dictation: "Dictation" };

export function SourceTag({ source }: { source: SessionSource }) {
  const style =
    source === "meeting" ? "bg-ultra-soft text-ultra-deep" : source === "dictation" ? "bg-marigold-soft text-ink" : "bg-mint-soft text-mint";
  return <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-medium ${style}`}>{SOURCE_LABEL[source]}</span>;
}

export function formatDate(iso: string, withTime = true) {
  return new Date(iso).toLocaleString(undefined, withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
}

export function ButtonLink({ href, children, variant = "primary" }: { href: string; children: ReactNode; variant?: "primary" | "light" | "ghost" }) {
  const styles = {
    primary: "bg-ultra text-paper hover:-translate-y-0.5",
    light: "bg-paper text-ink shadow-[0_3px_0_var(--line)] hover:-translate-y-0.5",
    ghost: "text-ultra hover:bg-tint-strong",
  };
  return (
    <Link href={href} className={`inline-flex items-center rounded-full px-5 py-2.5 font-medium transition-transform ${styles[variant]}`}>
      {children}
    </Link>
  );
}
