"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Marks a lesson done (or not), then refreshes the page so progress updates everywhere. */
export function LessonDoneButton({ sessionId, index, done }: { sessionId: string; index: number; done: boolean }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, lessonIndex: index, status: done ? "todo" : "done" }),
      });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      setError("Couldn't save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        onClick={toggle}
        disabled={saving}
        className={`rounded-full px-6 py-3 font-semibold transition-transform hover:-translate-y-0.5 disabled:opacity-60 ${
          done ? "bg-mint-soft text-mint" : "bg-mint text-paper shadow-[0_3px_0_#3f5627]"
        }`}
      >
        {saving ? "Saving…" : done ? "Done. Mark as not done" : "Mark lesson as done"}
      </button>
      {error && <p className="text-[15px] text-rose">{error}</p>}
    </div>
  );
}
