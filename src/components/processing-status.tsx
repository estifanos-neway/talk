"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Shown while a recording is analysed; polls and re-renders the page when it's ready. */
export function ProcessingStatus({ id, meta }: { id: string; meta?: string }) {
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
    <div className="py-6">
      {meta && <p className="mb-2 text-[14px] text-muted">{meta}</p>}
      <h1 className="serif text-[clamp(44px,11vw,72px)]">
        <span className="block">Listening</span>
        <span className="block italic">closely.</span>
      </h1>
      <div className="mt-8 flex h-10 items-end gap-1.5" aria-hidden>
        {[0.4, 0.75, 1, 0.6, 0.85, 0.45, 0.7].map((h, i) => (
          <span key={i} className="w-[3px] animate-pulse rounded-full bg-ink" style={{ height: `${h * 100}%`, animationDelay: `${i * 140}ms` }} />
        ))}
      </div>
      <p className="mt-6 max-w-md text-muted" role="status">
        Scoring your pronunciation, then finding the moments worth another listen. This takes about a minute; you can leave this page.
      </p>
    </div>
  );
}
