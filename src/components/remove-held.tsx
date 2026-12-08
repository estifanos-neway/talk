"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** "less than a minute", "1 min", "42 min": when a held call recording's check starts. */
export function minutesLeft(sec: number): string {
  if (sec < 60) return "less than a minute";
  return `${Math.ceil(sec / 60)} min`;
}

/**
 * Remove for a call recording still in its hour before checking starts: two taps (Remove, then Remove call), then
 * its audio and the recording are deleted for good. Nothing is checked and no minutes are used.
 */
export function RemoveHeld({ id, compact = false, onRemoved }: { id: string; /** One line, for a row in the recordings list. */ compact?: boolean; onRemoved?: () => void }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    const res = await fetch(`/api/sessions/${id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok || res?.status === 404) {
      if (onRemoved) onRemoved();
      else {
        router.push("/sessions");
        router.refresh();
      }
      return;
    }
    setBusy(false);
    setError("It wasn't removed. Try again.");
  }

  const small = compact ? "min-h-9 px-3 text-[14px]" : "min-h-11 px-5 text-[16px]";
  return (
    <div className={`flex flex-wrap items-center ${compact ? "justify-end gap-x-3 gap-y-1" : "justify-center gap-x-5 gap-y-3"}`}>
      {confirming ? (
        <>
          {!compact && <span className="w-full text-[15px]">Remove this call? Its audio is deleted now and it is never checked.</span>}
          <button type="button" disabled={busy} onClick={remove} className={`inline-flex items-center rounded-[7px] bg-ink font-medium text-white hover:bg-[#41413e] disabled:opacity-45 ${small}`}>
            {busy ? "Removing…" : "Remove call"}
          </button>
          <button type="button" disabled={busy} onClick={() => setConfirming(false)} className={`${compact ? "text-[14px]" : "text-[15px]"} text-muted underline underline-offset-[5px] hover:text-ink`}>
            Keep it
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className={`inline-flex items-center rounded-[7px] border border-line bg-white font-medium hover:border-ink ${small}`}>
          Remove
        </button>
      )}
      {error && <p className="w-full text-[14px] text-bad">{error}</p>}
    </div>
  );
}
