"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { SpeakerSummary } from "@/lib/speech/diarize";

const COLORS = ["bg-ultra text-white", "bg-marigold text-ink", "bg-mint text-white", "bg-rose text-white", "bg-ink text-paper"];

/** "Which one is you?" for uploaded recordings with several voices. */
export function SpeakerPicker({ sessionId, speakers, suggested }: { sessionId: string; speakers: SpeakerSummary[]; suggested?: string | null }) {
  const router = useRouter();
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(speaker: string) {
    setSaving(speaker);
    setError(null);
    const res = await fetch(`/api/sessions/${sessionId}/speaker`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ speaker }),
    });
    if (res.ok) router.refresh();
    else {
      setSaving(null);
      setError((await res.json().catch(() => null))?.error ?? "That didn't work. Try again.");
    }
  }

  return (
    <section className="rounded-[2.5rem] bg-paper/70 p-6 sm:p-8">
      <h2 className="font-display text-3xl font-bold tracking-tight">Which one is you?</h2>
      <p className="mt-2 max-w-2xl text-ink-soft">
        We found {speakers.length} people in this recording. Pick your voice and we&apos;ll coach you on what you said, using the others for
        context.
      </p>
      <ul className="mt-6 grid gap-4 md:grid-cols-2">
        {speakers.map((s, i) => (
          <li key={s.speaker} className={`flex flex-col gap-3 rounded-3xl bg-paper p-5 ${s.speaker === suggested ? "ring-4 ring-marigold" : ""}`}>
            {s.speaker === suggested && <p className="w-fit rounded-full bg-marigold-soft px-3 py-0.5 text-sm font-semibold">Sounds most like you</p>}
            <div className="flex items-center gap-3">
              <span className={`flex h-10 w-10 items-center justify-center rounded-full font-display text-lg font-bold ${COLORS[i % COLORS.length]}`} aria-hidden>
                {String.fromCharCode(65 + i)}
              </span>
              <span>
                <span className="block font-display text-lg font-bold">Speaker {String.fromCharCode(65 + i)}</span>
                <span className="text-sm text-ink-soft">talked for {s.talkSeconds < 60 ? `${s.talkSeconds} seconds` : `${Math.round(s.talkSeconds / 60)} minutes`}</span>
              </span>
            </div>
            <ul className="flex flex-col gap-1.5">
              {s.samples.map((line, j) => (
                <li key={j} className="rounded-2xl bg-sky px-3 py-2 text-[15px]">
                  &ldquo;{line}&rdquo;
                </li>
              ))}
            </ul>
            <button
              onClick={() => pick(s.speaker)}
              disabled={saving !== null}
              className="mt-auto self-start rounded-full bg-ultra px-5 py-2.5 font-semibold text-white shadow-[0_3px_0_var(--ultra-deep)] transition-transform hover:-translate-y-0.5 disabled:opacity-60"
            >
              {saving === s.speaker ? "Starting analysis…" : "This is me"}
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="mt-4 font-semibold text-rose">{error}</p>}
    </section>
  );
}
