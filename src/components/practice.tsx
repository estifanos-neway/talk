"use client";

import { useState } from "react";
import { Recorder } from "./recorder";

const PROMPTS = [
  "Explain a project you're working on to someone outside your team.",
  "Describe a problem you solved recently and how you approached it.",
  "Pitch an idea that would improve how your team works.",
  "Give a quick status update on your week, as you would in a stand-up.",
  "Explain a concept from your field to a smart 12-year-old.",
  "Argue for or against working remotely, and give your reasons.",
  "Describe a decision you disagreed with and how you handled it.",
  "Walk through how you would plan a product launch.",
];

/** `initialTopic` comes from "Practise this answer" on a question the user missed. */
export function Practice({ initialTopic }: { initialTopic?: string }) {
  const [index, setIndex] = useState(0);
  const [custom, setCustom] = useState(initialTopic ?? "");
  const [mode, setMode] = useState<"prompt" | "own">(initialTopic ? "own" : "prompt");
  const topic = mode === "prompt" ? PROMPTS[index] : custom.trim() || null;

  return (
    <div className="grid items-center gap-8 rounded-[2.5rem] bg-paper/70 p-6 sm:p-10 lg:grid-cols-[1fr_auto]">
      <div className="max-w-lg">
        <div className="flex gap-1 rounded-full bg-sky-deep/70 p-1 text-[15px] font-semibold" role="radiogroup" aria-label="Topic">
          {(["prompt", "own"] as const).map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={`flex-1 rounded-full px-4 py-2 ${mode === m ? "bg-paper text-ink shadow-[0_2px_0_var(--line)]" : "text-ink-soft"}`}
            >
              {m === "prompt" ? "Give me a prompt" : "My own topic"}
            </button>
          ))}
        </div>
        {mode === "prompt" ? (
          <div className="mt-6">
            <p className="font-display text-3xl font-bold leading-tight">{PROMPTS[index]}</p>
            <button onClick={() => setIndex((i) => (i + 1) % PROMPTS.length)} className="mt-4 font-semibold text-ultra hover:underline">
              Give me another
            </button>
          </div>
        ) : (
          <div className="mt-6">
            <label htmlFor="topic" className="font-display text-xl font-bold">
              What will you talk about?
            </label>
            <input
              id="topic"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="Explaining my startup idea to an investor"
              className="mt-2 w-full rounded-2xl border-2 border-line bg-paper px-4 py-3 text-lg outline-none focus:border-ultra"
            />
            <p className="mt-2 text-sm text-ink-soft">
              {initialTopic ? "Answer it out loud as if you were asked again. Start with the direct answer." : "Optional. It helps the coach judge whether you got your point across."}
            </p>
          </div>
        )}
      </div>
      <Recorder topic={topic} />
    </div>
  );
}
