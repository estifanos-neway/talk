"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LimitNotice, type LimitInfo } from "./limit-notice";
import { MinutesLeft } from "./minutes-left";
import { formatSeconds, useRecorder } from "@/lib/audio/use-recorder";
import { MicButton } from "./mic-button";

const MIN_SECONDS = 30;

/**
 * One big record button, the same one as in chapters: it turns olive while recording, with soft blobs that move
 * with your voice. Tap it again to finish (after enough speech for a useful analysis).
 */
export function Recorder({ topic }: { topic: string | null }) {
  const router = useRouter();
  const [limit, setLimit] = useState<LimitInfo | null>(null);
  const [out, setOut] = useState(false);
  const rec = useRecorder({
    maxSeconds: 10 * 60,
    onDone: async (wav) => {
      const body = new FormData();
      body.append("audio", wav, "recording.wav");
      body.append("source", "practice");
      if (topic) body.append("topic", topic);
      const res = await fetch("/api/sessions", { method: "POST", body });
      const json = await res.json();
      setLimit(json.limit ?? null);
      if (!res.ok) throw new Error(json.error || "Upload failed. Try again.");
      router.push(`/sessions/${json.id}`);
    },
  });

  const recording = rec.state === "recording";
  const uploading = rec.state === "processing";
  const tooShort = recording && rec.seconds < MIN_SECONDS;

  return (
    <div className="flex flex-col items-center gap-3">
      <MicButton
        large
        recording={recording}
        level={rec.level}
        busy={uploading}
        disabled={tooShort || (out && !recording)}
        label={recording ? "Finish recording" : "Start recording"}
        onClick={recording ? rec.stop : rec.start}
      />
      <p className="relative z-10 h-5 text-center text-[14px] text-muted tabular-nums" role="status">
        {uploading
          ? "Uploading…"
          : recording
            ? tooShort
              ? `${formatSeconds(rec.seconds)} · ${MIN_SECONDS - rec.seconds}s more for a useful analysis`
              : `${formatSeconds(rec.seconds)} · tap to finish`
            : out
              ? ""
              : "Tap and talk for a minute or two"}
      </p>
      {rec.error && limit ? (
        <LimitNotice message={rec.error} action={limit.action} />
      ) : rec.error ? (
        <p className="max-w-sm text-center text-[15px] text-bad" role="alert">
          {rec.error}
        </p>
      ) : (
        !recording && !uploading && <MinutesLeft className="mt-2" onOut={setOut} />
      )}
    </div>
  );
}
