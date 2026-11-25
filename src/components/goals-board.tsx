"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { keepGoalAction, previewGoalAction, removeGoalAction, setAccentAction, setFocusAction, type GoalPreview } from "@/app/goals/actions";
import type { GoalsView } from "@/lib/curriculum/service";
import { AXIS_LABEL, type Axis } from "@/lib/curriculum/skills";
import { Artwork } from "./gallery";

/**
 * The Goals screen: the user's goals (each with what Talk listens for), a field to add one in their own words with a
 * confirm step showing what Talk took from it, the areas to focus on, and sounds that are just their accent.
 */
export function GoalsBoard({ view }: { view: GoalsView }) {
  return (
    <div className="screen flex flex-col gap-5 pt-1 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:gap-[72px] lg:pt-2">
      <div className="flex flex-col gap-5">
        <div>
          <h1 className="serif text-[clamp(42px,11.5vw,56px)] italic lg:text-[84px]">Your goals.</h1>
          {!view.goals.length && <p className="mt-2 text-[15px] text-muted">What you want to get better at. Your path leans towards it.</p>}
        </div>
        {view.goals.length > 0 && (
          <ul className="flex flex-col">
            {view.goals.map((g) => (
              <GoalRow key={g.id} goal={g} />
            ))}
          </ul>
        )}
        {view.canAdd ? <AddGoal first={!view.goals.length} /> : <p className="text-[14px] text-muted">Five goals is the most. Remove one to add another.</p>}
      </div>

      <div className="flex flex-col gap-6 lg:justify-start">
        <Artwork className="hidden h-[220px] lg:block" sizes="600px" position="50% 62%" />
        <Focus initial={view.focus} />
        {view.accent.length > 0 && <Accent initial={view.accent} />}
      </div>
    </div>
  );
}

const Target = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" className="shrink-0 fill-none stroke-current stroke-[1.8]" aria-hidden>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3.5" />
  </svg>
);

function GoalRow({ goal }: { goal: GoalsView["goals"][number] }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  return (
    <li className={`border-b border-line py-3 transition-opacity ${pending ? "opacity-40" : ""}`}>
      <div className="flex items-start gap-3">
        <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-w-0 flex-1 items-start gap-3 text-left">
          <span className="mt-1">
            <Target />
          </span>
          <span className="min-w-0">
            <span className="serif block text-[22px] leading-tight">{goal.text}</span>
            <span className="mt-0.5 block truncate text-[13px] text-muted">
              Talk listens for {goal.skills
                .slice(0, 3)
                .map((s) => s.label.toLowerCase())
                .join(", ")}
            </span>
          </span>
        </button>
        {confirm ? (
          <span className="flex shrink-0 items-center gap-3 pt-1 text-[14px]">
            <button onClick={() => start(() => removeGoalAction(goal.id))} className="font-medium text-bad underline underline-offset-4">
              Remove
            </button>
            <button onClick={() => setConfirm(false)} className="text-muted">
              Keep
            </button>
          </span>
        ) : (
          <button onClick={() => setConfirm(true)} aria-label={`Remove ${goal.text}`} className="-mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-tint">
            <svg width="12" height="12" viewBox="0 0 12 12" className="fill-none stroke-current stroke-[1.6]" aria-hidden>
              <path d="m2 2 8 8M10 2l-8 8" />
            </svg>
          </button>
        )}
      </div>
      {open && <Situations items={goal.situations} />}
    </li>
  );
}

function Situations({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="mt-2 pl-[30px]">
      <p className="text-[13px] text-muted">You&apos;ll practise moments like</p>
      <ul className="mt-1 flex flex-col gap-1 text-[14px]">
        {items.slice(0, 4).map((x) => (
          <li key={x} className="flex gap-2">
            <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-muted" aria-hidden />
            {x}
          </li>
        ))}
      </ul>
    </div>
  );
}

const MESSAGES: Record<Exclude<GoalPreview, { ok: true }>["reason"], string> = {
  not_speaking: "That one isn't about speaking, so Talk can't practise it. Try something like “explain my work clearly in meetings”.",
  empty: "Say a little more: what do you want to do better when you speak?",
  failed: "Talk couldn't read that just now. Try again in a moment.",
};

function AddGoal({ first }: { first: boolean }) {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<GoalPreview | null>(null);
  const [reading, startReading] = useTransition();
  const [saving, startSaving] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (first) input.current?.focus({ preventScroll: true });
  }, [first]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reading) return;
    startReading(async () => setPreview(await previewGoalAction(text)));
  };

  if (preview?.ok) {
    const g = preview.goal;
    return (
      <div className="step-in flex flex-col gap-3 rounded-[12px] bg-tint p-4">
        <p className="text-[13px] text-muted">Talk heard</p>
        <p className="serif -mt-2 text-[26px] leading-tight">{g.text}</p>
        <div>
          <p className="text-[13px] text-muted">It will listen for</p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {g.skills.slice(0, 6).map((s) => (
              <li key={s.id} className={`rounded-full px-3 py-1 text-[14px] ${s.weight === 3 ? "bg-ink text-white" : "bg-paper"}`}>
                {s.label}
              </li>
            ))}
          </ul>
        </div>
        {g.situations.length > 0 && (
          <div>
            <p className="text-[13px] text-muted">And set practice in moments like</p>
            <ul className="mt-1 flex flex-col gap-1 text-[14px]">
              {g.situations.slice(0, 3).map((x) => (
                <li key={x} className="flex gap-2">
                  <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-muted" aria-hidden />
                  {x}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-1 flex items-center gap-5">
          <button
            disabled={saving}
            onClick={() =>
              startSaving(async () => {
                await keepGoalAction({ text: g.text, skills: g.skills.map((s) => ({ id: s.id, weight: s.weight })), situations: g.situations });
                setPreview(null);
                setText("");
              })
            }
            className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-[15px] font-medium text-white hover:bg-[#41413e] disabled:opacity-45"
          >
            {saving ? "Saving…" : "Keep this goal"}
          </button>
          <button
            onClick={() => {
              setPreview(null);
              setTimeout(() => input.current?.focus(), 0);
            }}
            className="py-2 text-[15px] underline underline-offset-[5px]"
          >
            Not quite
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor="goal" className="text-[13px] text-muted">
        {first ? "What do you want to get better at?" : "Add a goal"}
      </label>
      <div className="flex items-center gap-2 rounded-full bg-tint py-1.5 pr-1.5 pl-4 focus-within:shadow-[inset_0_0_0_1.5px_var(--olive)]">
        <input
          id="goal"
          ref={input}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (preview) setPreview(null);
          }}
          maxLength={300}
          placeholder="e.g. Pitch my product to investors"
          className="min-w-0 flex-1 bg-transparent py-1.5 text-[16px] outline-none placeholder:text-muted"
          style={{ outline: "none" }}
        />
        <button
          disabled={reading || text.trim().length < 3}
          aria-label="Add goal"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-white transition-opacity disabled:opacity-25"
        >
          {reading ? (
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
          ) : (
            <svg width="16" height="16" viewBox="0 0 16 16" className="fill-none stroke-current stroke-[1.8]" aria-hidden>
              <path d="M3 8h10M9 4l4 4-4 4" />
            </svg>
          )}
        </button>
      </div>
      <p className={`min-h-[20px] text-[14px] ${preview && !preview.ok ? "text-bad" : "text-muted"}`} role="status">
        {reading ? "Reading your goal…" : preview && !preview.ok ? MESSAGES[preview.reason] : first || text ? "In your own words. You'll see what Talk takes from it first." : ""}
      </p>
    </form>
  );
}

function Focus({ initial }: { initial: Axis[] }) {
  const [focus, setFocus] = useState(initial);
  const [, start] = useTransition();
  const toggle = (a: Axis) => {
    const next = focus.includes(a) ? focus.filter((x) => x !== a) : [...focus, a];
    setFocus(next);
    start(() => setFocusAction(next));
  };
  return (
    <section>
      <h2 className="text-[17px] font-medium">Focus on</h2>
      <p className="text-[13px] text-muted">Chosen areas count double on your path.</p>
      <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label="Focus areas">
        {(Object.keys(AXIS_LABEL) as Axis[]).map((a) => (
          <Chip key={a} on={focus.includes(a)} onClick={() => toggle(a)}>
            {AXIS_LABEL[a]}
          </Chip>
        ))}
      </div>
    </section>
  );
}

/**
 * Sounds the user would rather keep as they are. Each row: hear the sound in a few words (their own words first), and
 * one button that says what Talk will do: coach it, or leave it alone.
 */
function Accent({ initial }: { initial: GoalsView["accent"] }) {
  const [items, setItems] = useState(initial);
  const [all, setAll] = useState(false);
  const [, start] = useTransition();
  const toggle = (id: string) => {
    const on = !items.find((x) => x.id === id)?.on;
    setItems(items.map((x) => (x.id === id ? { ...x, on } : x)));
    start(() => setAccentAction(id, on));
  };
  const shown = all ? items : items.slice(0, 3);
  return (
    <section>
      <h2 className="text-[17px] font-medium">Keep your accent</h2>
      <p className="text-[13px] text-muted">An accent is fine. If a sound below is simply how you speak, tap Keep and Talk won&apos;t coach it.</p>
      <ul className="mt-1.5 flex flex-col">
        {shown.map((x) => (
          <li key={x.id} className="flex items-center gap-3 border-b border-line py-1.5">
            <HearWords words={x.words} label={x.label} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium">{x.label}</span>
              {x.words.length > 0 && <span className="block truncate text-[13px] text-muted">as in {x.words.join(", ")}</span>}
            </span>
            <button
              onClick={() => toggle(x.id)}
              aria-pressed={x.on}
              aria-label={`${x.label}: ${x.on ? "kept as your accent, tap to coach it again" : "coached, tap to keep it as your accent"}`}
              className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] transition-colors ${x.on ? "bg-ink text-white" : "bg-tint hover:bg-tint-strong"}`}
            >
              {x.on && (
                <svg width="12" height="12" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[2.6]" aria-hidden>
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
              )}
              {x.on ? "Kept" : "Keep"}
            </button>
          </li>
        ))}
      </ul>
      {items.length > 3 && (
        <button onClick={() => setAll(!all)} className="mt-1 py-1.5 text-[14px] text-muted underline underline-offset-4 hover:text-ink">
          {all ? "Fewer" : `${items.length - 3} more sounds`}
        </button>
      )}
    </section>
  );
}

/** A round play button that says the example words in a clear voice, so the sound is heard, not read. */
function HearWords({ words, label }: { words: string[]; label: string }) {
  const [playing, setPlaying] = useState(false);
  if (!words.length) return <span className="w-9 shrink-0" aria-hidden />;
  return (
    <button
      onClick={() => {
        const a = new Audio(`/api/speech?text=${encodeURIComponent(words.join(", "))}`);
        setPlaying(true);
        a.onended = a.onerror = () => setPlaying(false);
        void a.play().catch(() => setPlaying(false));
      }}
      aria-label={`Hear ${label}: ${words.join(", ")}`}
      className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-[1.5px] border-line hover:bg-tint"
    >
      <svg width="11" height="11" viewBox="0 0 16 16" className={`translate-x-px fill-current ${playing ? "opacity-40" : ""}`} aria-hidden>
        <path d="M3 1.5v13l11-6.5z" />
      </svg>
    </button>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-[14px] transition-colors ${on ? "bg-ink text-white" : "bg-tint hover:bg-tint-strong"}`}
    >
      {on && (
        <svg width="12" height="12" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[2.6]" aria-hidden>
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      )}
      {children}
    </button>
  );
}
