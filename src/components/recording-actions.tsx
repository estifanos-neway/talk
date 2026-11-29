"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RETENTION, days } from "@/lib/legal/retention";

/**
 * At the bottom of a recording's closer listen: Keep (the clean-up job leaves its clips and transcript alone) and
 * Delete (gone at once, with its clips). The privacy policy promises both.
 */
export function RecordingActions({ id, keep: initial }: { id: string; keep: boolean }) {
  const router = useRouter();
  const [keep, setKeep] = useState(initial);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggleKeep(next: boolean) {
    setKeep(next);
    const res = await fetch(`/api/sessions/${id}/keep`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keep: next }) }).catch(() => null);
    if (!res?.ok) {
      setKeep(!next);
      setError("That didn't save. Try again.");
    } else setError(null);
  }

  async function remove() {
    setBusy(true);
    const res = await fetch(`/api/sessions/${id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) {
      router.push("/sessions");
      router.refresh();
      return;
    }
    setBusy(false);
    setError("The recording wasn't deleted. Try again.");
  }

  return (
    <section aria-label="This recording" className="flex flex-col border-t border-line">
      <label className="flex cursor-pointer items-center gap-4 border-b border-line py-4">
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-medium">Keep this recording</span>
          <span className="block text-[14px] text-muted">
            {keep
              ? "Its clips and transcript stay until you turn this off."
              : `Clips go after ${days(RETENTION.voiceClipDays)}, the transcript after ${days(RETENTION.transcriptDays)}.`}
          </span>
        </span>
        <span className="relative h-[26px] w-11 shrink-0">
          <input type="checkbox" checked={keep} onChange={(e) => toggleKeep(e.target.checked)} className="peer absolute inset-0 m-0 cursor-pointer opacity-0" />
          <span className="pointer-events-none absolute inset-0 rounded-full bg-tint-strong transition-colors peer-checked:bg-olive peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-olive" />
          <span className="pointer-events-none absolute top-[3px] left-[3px] h-5 w-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.25)] transition-transform peer-checked:translate-x-[18px]" />
        </span>
      </label>
      <div className="flex min-h-14 flex-wrap items-center gap-x-5 gap-y-2 py-3">
        {confirming ? (
          <>
            <span className="text-[15px]">Delete it, with its clips and feedback?</span>
            <button type="button" disabled={busy} onClick={remove} className="inline-flex min-h-10 items-center rounded-[7px] bg-ink px-4 text-[15px] font-medium text-white hover:bg-[#41413e] disabled:opacity-45">
              {busy ? "Deleting…" : "Delete recording"}
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="text-[15px] text-muted underline underline-offset-[5px]">
              Cancel
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className="text-[15px] text-muted underline underline-offset-[5px] hover:text-ink">
            Delete this recording
          </button>
        )}
      </div>
      {error && <p className="pb-3 text-[14px] text-bad">{error}</p>}
    </section>
  );
}
