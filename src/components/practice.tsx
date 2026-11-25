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

/**
 * Free speaking practice: a prompt you can shuffle (or your own topic), and the record button.
 * `initialTopic` comes from "Practise this answer" on a question the user missed.
 */
export function Practice({ initialTopic }: { initialTopic?: string }) {
  const [index, setIndex] = useState(0);
  const [own, setOwn] = useState(initialTopic ?? "");
  // A question handed over from another page ("Practise this answer", a practice made for an issue) is shown whole.
  const [mode, setMode] = useState<"prompt" | "given" | "own">(initialTopic ? "given" : "prompt");
  const topic = mode === "prompt" ? PROMPTS[index] : own.trim() || null;

  return (
    <div className="screen flex flex-col justify-between gap-8 pt-2 lg:grid lg:grid-cols-2 lg:items-center lg:gap-20 lg:pt-4">
      <div className="flex flex-col gap-8 lg:h-full lg:justify-between">
        <h1 className="serif text-[clamp(44px,12vw,60px)] lg:text-[84px]">
          <span className="block italic">A little room</span>
          <span className="block italic">to speak.</span>
        </h1>

        <div>
          {mode === "given" ? (
            <>
              <p className="text-[14px] text-muted">Answer this, out loud</p>
              <p className="serif mt-1 text-[26px] leading-[1.2] tracking-[-0.02em] lg:text-[34px]">{own}</p>
              <button onClick={() => setMode("own")} className="mt-4 py-1 text-[15px] text-muted underline underline-offset-[5px]">
                Change it
              </button>
            </>
          ) : mode === "prompt" ? (
            <>
              <p className="text-[14px] text-muted">Talk about</p>
              <p className="serif mt-1 text-[26px] leading-[1.2] tracking-[-0.02em] lg:text-[34px]">{PROMPTS[index]}</p>
              <div className="mt-4 flex items-center gap-5">
                <button onClick={() => setIndex((i) => (i + 1) % PROMPTS.length)} className="flex items-center gap-2 py-1 text-[15px] underline underline-offset-[5px]">
                  <svg width="15" height="15" viewBox="0 0 24 24" className="fill-none stroke-current stroke-2" aria-hidden>
                    <path d="M4 7h11l-3-3M20 17H9l3 3" />
                  </svg>
                  Another prompt
                </button>
                <button onClick={() => setMode("own")} className="py-1 text-[15px] text-muted underline underline-offset-[5px]">
                  My own topic
                </button>
              </div>
            </>
          ) : (
            <>
              <label htmlFor="topic" className="text-[14px] text-muted">
                {initialTopic ? "Answer it again, out loud" : "What will you talk about?"}
              </label>
              <input
                id="topic"
                value={own}
                onChange={(e) => setOwn(e.target.value)}
                placeholder="An idea I'm working on"
                className="mt-2 w-full rounded-[7px] bg-tint px-4 py-3 text-[18px] outline-none placeholder:text-muted focus:bg-tint-strong"
              />
              <button onClick={() => setMode("prompt")} className="mt-3 py-1 text-[15px] text-muted underline underline-offset-[5px]">
                Give me a prompt instead
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex justify-center pb-4 lg:pb-0">
        <Recorder topic={topic} />
      </div>
    </div>
  );
}
