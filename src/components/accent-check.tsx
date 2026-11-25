"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { setAccentChoiceAction } from "@/app/goals/actions";
import type { AccentChoice, AccentItem } from "@/lib/curriculum/service";
import { PauseIcon, PlayIcon, useClipAudio, useSpeech } from "./hear-button";

/**
 * The accent check: one word per screen, the user's own recording of it next to the clear version, and one question:
 * coach me on it, or it's my accent. "all" goes through several sounds and ends on a summary; "one" re-opens a single
 * sound from the list (showing the last choice) and returns to Goals.
 */
export function AccentCheck({ items, mode }: { items: AccentItem[]; mode: "all" | "one" }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [choices, setChoices] = useState<Record<string, AccentChoice | null>>(() => Object.fromEntries(items.map((i) => [i.id, i.choice])));
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const item = items[index];

  if (!items.length)
    return (
      <div className="screen flex flex-col justify-center gap-4">
        <h1 className="serif text-[clamp(38px,10vw,48px)] italic">Nothing to check.</h1>
        <p className="text-[16px] text-muted">Talk hasn&apos;t heard any sound differently yet. Keep recording and they&apos;ll show up in Goals.</p>
      </div>
    );

  const choose = (choice: AccentChoice) =>
    start(async () => {
      setChoices((c) => ({ ...c, [item.id]: choice }));
      await setAccentChoiceAction(item.id, choice);
      if (mode === "one") return router.push("/goals");
      if (index + 1 < items.length) setIndex(index + 1);
      else setDone(true);
    });

  const progress =
    mode === "all" && items.length > 1 ? (
      <div className="flex gap-1.5 pt-1" aria-label={`Sound ${Math.min(index + 1, items.length)} of ${items.length}`}>
        {items.map((_, i) => (
          <span key={i} className={`flex-1 rounded-full ${done || i < index ? "h-[7px] bg-ink" : i === index ? "h-[10px] bg-olive" : "h-[7px] shadow-[inset_0_0_0_1.5px_var(--line)]"}`} />
        ))}
      </div>
    ) : null;

  if (done) {
    const kept = items.filter((i) => choices[i.id] === "accent");
    const coached = items.filter((i) => choices[i.id] === "coach");
    return (
      <div className="screen flex flex-col">
        {progress}
        <h1 className="serif mt-6 mb-5 text-[clamp(38px,10vw,48px)] italic">All set.</h1>
        {kept.length > 0 && <Summary title="Kept as your accent" items={kept} note={(i) => (i.word ? `“${i.word}”` : "")} />}
        {coached.length > 0 && <Summary title="Talk will coach" items={coached} note={() => "On your path"} />}
        <div className="flex-1" />
        <div className="flex justify-end pt-4">
          <Link href="/goals" aria-label="Back to your goals" className="grid h-[60px] w-[60px] place-items-center rounded-full bg-ink text-white hover:scale-105">
            <svg width="22" height="22" viewBox="0 0 24 24" className="fill-none stroke-current stroke-2" aria-hidden>
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>
        </div>
      </div>
    );
  }

  const current = choices[item.id];
  return (
    <div className="screen flex flex-col">
      {progress}
      <section key={item.id} className="step-in flex min-h-0 flex-1 flex-col">
        <h1 className="serif mt-5 mb-1.5 text-[clamp(32px,9vw,42px)] italic">{mode === "one" ? item.label : "Same word, two ways."}</h1>
        <p className="text-[15px] text-muted">{item.clip ? "Play yours, then the clear one." : "Play the clear one, then say it yourself."}</p>
        <div className="flex flex-1 flex-col items-center justify-center gap-6 py-6">
          <span className="serif text-[clamp(48px,15vw,64px)]">{item.word ?? item.label}</span>
          <div className="flex gap-7">
            {item.clip ? <YourWord url={item.clip} when={item.when} /> : null}
            <ClearWord word={item.word ?? item.label} />
          </div>
          <p className="max-w-[30ch] text-center text-[14px] text-muted">
            {current
              ? current === "accent"
                ? "You chose: it's your accent. Talk isn't coaching it."
                : "You chose: coach me. It's on your path."
              : `Talk heard the ${item.label} sound in this word differently. Is that just your accent?`}
          </p>
        </div>
        <div className="flex gap-2.5">
          <ChoiceButton on={current === "coach"} disabled={pending} onClick={() => choose("coach")}>
            Coach me on it
          </ChoiceButton>
          <ChoiceButton on={current === "accent"} disabled={pending} onClick={() => choose("accent")} primary={current === null}>
            It&apos;s my accent
          </ChoiceButton>
        </div>
      </section>
    </div>
  );
}

function YourWord({ url, when }: { url: string; when: string | null }) {
  const { playing, toggle } = useClipAudio(url);
  return (
    <div className="flex flex-col items-center gap-2">
      <button onClick={toggle} aria-label={playing ? "Stop" : "Play your recording"} className="grid h-[84px] w-[84px] place-items-center rounded-full bg-ink text-white">
        {playing ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
      </button>
      <span className="text-[13px]">You{when ? `, ${when}` : ""}</span>
    </div>
  );
}

function ClearWord({ word }: { word: string }) {
  const { playing, toggle } = useSpeech(word);
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        onClick={toggle}
        aria-label={playing ? "Stop" : "Play the clear version"}
        className={`grid h-[84px] w-[84px] place-items-center rounded-full ${playing ? "bg-ink text-white" : "shadow-[inset_0_0_0_1.5px_var(--line)] hover:bg-tint"}`}
      >
        {playing ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
      </button>
      <span className="text-[13px]">Clear</span>
    </div>
  );
}

function ChoiceButton({ on, primary = false, disabled, onClick, children }: { on: boolean; primary?: boolean; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      className={`flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[7px] text-[16px] font-medium transition-colors disabled:opacity-60 ${on || primary ? "bg-ink text-white hover:bg-[#41413e]" : "bg-tint hover:bg-tint-strong"}`}
    >
      {on && (
        <svg width="13" height="13" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[2.6]" aria-hidden>
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      )}
      {children}
    </button>
  );
}

function Summary({ title, items, note }: { title: string; items: AccentItem[]; note: (i: AccentItem) => string }) {
  return (
    <div className="mb-5">
      <p className="text-[13px] text-muted">{title}</p>
      <ul>
        {items.map((i) => (
          <li key={i.id} className="flex items-baseline justify-between gap-3 border-b border-line py-2.5">
            <span className="serif text-[22px]">{i.label}</span>
            <span className="text-[13px] text-muted">{note(i)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
