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
    <div className="flex flex-col items-center gap-4 rounded-[2.5rem] bg-paper/70 px-6 py-14 text-center">
      <div className="flex h-12 items-end gap-1.5" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className="w-2.5 animate-pulse rounded-full bg-ultra"
            style={{ height: `${[40, 80, 100, 65, 30][i]}%`, animationDelay: `${i * 150}ms` }}
          />
        ))}
      </div>
      <p className="font-display text-2xl font-bold">Listening to your recording</p>
      <p className="max-w-md text-ink-soft">Scoring pronunciation, then reviewing grammar, word choice and how you answered. This takes about a minute.</p>
    </div>
  );
}
