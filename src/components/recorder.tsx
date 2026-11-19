"use client";

import { useRouter } from "next/navigation";
import { formatSeconds, useRecorder } from "@/lib/audio/use-recorder";

const MIN_SECONDS = 30;

/** The big record button for free-speech practice. Uploads when stopped and opens the results page. */
export function Recorder({ topic }: { topic: string | null }) {
  const router = useRouter();
  const rec = useRecorder({
    maxSeconds: 10 * 60,
    onDone: async (wav) => {
      const body = new FormData();
      body.append("audio", wav, "recording.wav");
      body.append("source", "practice");
      if (topic) body.append("topic", topic);
      const res = await fetch("/api/sessions", { method: "POST", body });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed. Try again.");
      router.push(`/sessions/${json.id}`);
    },
  });

  const recording = rec.state === "recording";
  const tooShort = recording && rec.seconds < MIN_SECONDS;
  // The ring around the button grows with your voice.
  const ring = recording ? 1 + rec.level * 0.5 : 1;

  return (
    <div className="flex flex-col items-center gap-5 py-6">
      <div className="relative flex h-48 w-48 items-center justify-center">
        <span
          className="absolute inset-0 rounded-full bg-ultra/15 transition-transform duration-100"
          style={{ transform: `scale(${ring})` }}
          aria-hidden
        />
        {recording ? (
          <button
            onClick={rec.stop}
            disabled={tooShort}
            className="relative flex h-36 w-36 flex-col items-center justify-center rounded-full bg-rose text-paper shadow-[0_5px_0_#7a2e20] disabled:cursor-not-allowed disabled:opacity-80"
            aria-label="Stop and analyse"
          >
            <span className="font-display text-3xl font-extrabold tabular-nums">{formatSeconds(rec.seconds)}</span>
            <span className="text-sm font-semibold">{tooShort ? "Keep going" : "Stop"}</span>
          </button>
        ) : rec.state === "processing" ? (
          <div className="relative flex h-36 w-36 items-center justify-center rounded-full bg-sky-deep text-center font-semibold text-ink-soft">
            Uploading…
          </div>
        ) : (
          <button
            onClick={rec.start}
            className="relative flex h-36 w-36 flex-col items-center justify-center rounded-full bg-ultra text-paper shadow-[0_5px_0_var(--ultra-deep)] transition-transform hover:-translate-y-1"
          >
            <MicIcon />
            <span className="mt-1 font-semibold">Start</span>
          </button>
        )}
      </div>
      <p className="max-w-sm text-center text-[15px] text-ink-soft">
        {recording
          ? tooShort
            ? `Talk for at least ${MIN_SECONDS - rec.seconds} more seconds so there's enough to analyse.`
            : "Stop whenever you're done."
          : "Talk for 1 to 3 minutes. Your audio is analysed and then deleted."}
      </p>
      {rec.error && <p className="max-w-md text-center text-[15px] font-semibold text-rose">{rec.error}</p>}
    </div>
  );
}

function MicIcon() {
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}
