"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Polls the session until analysis finishes, then re-renders the page with the results. */
export function ProcessingStatus({ id }: { id: string }) {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/sessions/${id}`, { cache: "no-store" });
        const json = await res.json();
        if (!cancelled && json.status !== "processing") {
          router.refresh();
          return;
        }
      } catch {
        // Network blip: keep polling.
      }
      if (!cancelled) setTimeout(poll, 2500);
    };
    const t = setTimeout(poll, 2500);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [id, router]);

  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-card p-10 text-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" aria-hidden />
      <p className="font-medium">Analysing your speech…</p>
      <p className="text-sm text-muted">Scoring pronunciation, then reviewing grammar and vocabulary. This usually takes under a minute.</p>
    </div>
  );
}
