"use client";

import { LimitNotice, type LimitInfo } from "./limit-notice";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { SpeakerSummary } from "@/lib/speech/diarize";
import { AudioClip } from "./audio-clip";

/** "Which voice is yours?" for uploaded recordings with several voices: listen to each, pick yours. */
export function SpeakerPicker({ sessionId, speakers, suggested, meta }: { sessionId: string; speakers: SpeakerSummary[]; suggested?: string | null; meta?: string }) {
  const router = useRouter();
  const [choice, setChoice] = useState<string | null>(suggested ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState<LimitInfo | null>(null);

  async function confirm() {
    if (!choice) return;
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/sessions/${sessionId}/speaker`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ speaker: choice }),
    });
    if (res.ok) router.refresh();
    else {
      setSaving(false);
      const json = await res.json().catch(() => null);
      setLimit(json?.limit ?? null);
      setError(json?.error ?? "That didn't work. Try again.");
    }
  }

  return (
    <div>
      {meta && <p className="mb-2 text-[14px] text-muted">{meta}</p>}
      <h1 className="serif text-[clamp(44px,11vw,72px)]">
        <span className="block italic">Which voice</span>
        <span className="block italic">is yours?</span>
      </h1>
      <p className="mt-4 mb-8 max-w-md text-muted">
        {speakers.length} people talk in this recording. Listen, then pick yours.{suggested ? " The marked one sounds most like you." : ""}
      </p>
      <ul className="flex max-w-[560px] flex-col gap-2" role="radiogroup" aria-label="Speakers">
        {speakers.map((s, i) => {
          const selected = choice === s.speaker;
          return (
            <li key={s.speaker} className={`rounded-[9px] px-4 py-3 ${selected ? "bg-white shadow-[inset_0_0_0_1.5px_var(--ink)]" : "bg-tint"}`}>
              <div className="mb-2 flex items-center justify-between gap-3">
                <button role="radio" aria-checked={selected} onClick={() => setChoice(s.speaker)} className="flex flex-1 items-center gap-3 text-left">
                  <span className={`flex h-5 w-5 items-center justify-center rounded-full border-[1.5px] ${selected ? "border-ink bg-ink" : "border-[#9b988f]"}`} aria-hidden>
                    {selected && (
                      <svg width="10" height="8" viewBox="0 0 10 8" className="fill-none stroke-white stroke-2">
                        <path d="m1 4 3 3 5-6" />
                      </svg>
                    )}
                  </span>
                  <span>
                    <span className="block font-medium">Speaker {String.fromCharCode(65 + i)}</span>
                    <span className="block text-[13px] text-muted">
                      {s.talkSeconds < 60 ? `${s.talkSeconds} seconds` : `${Math.round(s.talkSeconds / 60)} minutes`} of talking
                      {s.speaker === suggested ? " · sounds like you" : ""}
                    </span>
                  </span>
                </button>
              </div>
              <AudioClip compact src={`/api/sessions/${sessionId}/speaker-sample?speaker=${encodeURIComponent(s.speaker)}`} label={`Speaker ${String.fromCharCode(65 + i)}`} />
              <details className="mt-2 text-[14px]">
                <summary className="cursor-pointer text-muted">What they said</summary>
                <ul className="mt-1.5 flex flex-col gap-1 pb-1">
                  {s.samples.map((line, j) => (
                    <li key={j}>&ldquo;{line}&rdquo;</li>
                  ))}
                </ul>
              </details>
            </li>
          );
        })}
      </ul>
      <button
        onClick={confirm}
        disabled={!choice || saving}
        className="mt-8 inline-flex min-h-12 items-center rounded-[7px] bg-ink px-[22px] font-medium text-white hover:bg-[#41413e] disabled:opacity-45"
      >
        {saving ? "Starting…" : "This is me"}
      </button>
      {error && limit ? (
        <div className="mt-4">
          <LimitNotice message={error} action={limit.action} />
        </div>
      ) : (
        error && (
          <p className="mt-3 text-bad" role="alert">
            {error}
          </p>
        )
      )}
    </div>
  );
}
