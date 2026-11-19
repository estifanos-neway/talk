"use client";

import { useState } from "react";
import { Recorder } from "./recorder";

const PROMPTS = [
  "Explain a project you're working on to someone outside your team.",
  "Describe a problem you solved recently and how you approached it.",
  "Pitch an idea that would improve how your team works.",
  "Give a quick status update on your week, as you would in a stand-up.",
  "Explain a concept from your field to a smart 12-year-old.",
  "Argue for or against working remotely, and give reasons.",
  "Describe a decision you disagreed with and how you handled it.",
  "Walk through how you would plan a product launch.",
];

export function Practice() {
  const [index, setIndex] = useState(0);
  const [custom, setCustom] = useState("");
  const [mode, setMode] = useState<"prompt" | "free">("prompt");
  const topic = mode === "prompt" ? PROMPTS[index] : custom.trim() || null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-2 text-sm">
        {(["prompt", "free"] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`rounded-full px-4 py-1.5 ${mode === m ? "bg-fg text-bg" : "border border-line text-muted hover:text-fg"}`}
          >
            {m === "prompt" ? "Use a prompt" : "My own topic"}
          </button>
        ))}
      </div>

      {mode === "prompt" ? (
        <div className="rounded-2xl border border-line bg-card p-6">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Talk about</p>
          <p className="mt-2 text-xl leading-snug">{PROMPTS[index]}</p>
          <button onClick={() => setIndex((i) => (i + 1) % PROMPTS.length)} className="mt-4 text-sm text-accent hover:underline">
            Try a different prompt
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-line bg-card p-6">
          <label htmlFor="topic" className="text-xs font-medium uppercase tracking-wide text-muted">
            What will you talk about? (optional)
          </label>
          <input
            id="topic"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="e.g. Explaining my startup idea to an investor"
            className="mt-2 w-full rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-accent"
          />
        </div>
      )}

      <Recorder topic={topic} />
    </div>
  );
}
