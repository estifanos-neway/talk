"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ensureRecordingConsent } from "@/lib/consent-client";

/** Upload an existing meeting recording (audio or video). Shows upload progress, then opens the recording. */
export function UploadRecording() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [topic, setTopic] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload() {
    if (!file) return;
    // Nothing is sent before the person agrees to the consent step.
    if (!(await ensureRecordingConsent())) return;
    setError(null);
    setProgress(0);
    const body = new FormData();
    body.append("file", file);
    if (topic.trim()) body.append("topic", topic.trim());
    // XMLHttpRequest instead of fetch, for upload progress on big video files.
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads");
    xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(e.loaded / e.total);
    xhr.onload = () => {
      const json = JSON.parse(xhr.responseText || "{}");
      if (xhr.status >= 200 && xhr.status < 300) router.push(`/sessions/${json.id}`);
      else {
        setProgress(null);
        setError(json.error || "Upload failed. Try again.");
      }
    };
    xhr.onerror = () => {
      setProgress(null);
      setError("Upload failed. Check your connection and try again.");
    };
    xhr.send(body);
  }

  return (
    <div className="rounded-3xl bg-paper p-5 sm:p-6">
      <h2 className="font-display text-2xl font-bold tracking-tight">Upload a recording</h2>
      <p className="mt-1 text-[15px] text-ink-soft">A meeting recording, voice memo or video. If several people talk, you&apos;ll pick which voice is yours.</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <input
            ref={input}
            type="file"
            accept="audio/*,video/*"
            className="sr-only"
            id="recording-file"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <label
            htmlFor="recording-file"
            className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-line bg-sky/50 px-4 py-3 hover:border-ultra"
          >
            <span className="rounded-full bg-ultra-soft px-3 py-1 text-sm font-semibold text-ultra-deep">Choose file</span>
            <span className="truncate text-[15px]">{file ? file.name : "No file chosen"}</span>
          </label>
        </div>
        <div className="flex-1">
          <label htmlFor="upload-topic" className="text-sm font-semibold text-ink-soft">
            What was it? (optional)
          </label>
          <input
            id="upload-topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Weekly team sync"
            className="mt-1 w-full rounded-2xl border-2 border-line bg-paper px-4 py-2.5 outline-none focus:border-ultra"
          />
        </div>
        <button
          onClick={upload}
          disabled={!file || progress !== null}
          className="rounded-full bg-ultra px-6 py-3 font-semibold text-paper shadow-[0_3px_0_var(--ultra-deep)] disabled:opacity-50"
        >
          {progress === null ? "Upload and analyse" : progress < 1 ? `Uploading ${Math.round(progress * 100)}%` : "Processing…"}
        </button>
      </div>
      {error && <p className="mt-3 text-[15px] font-semibold text-rose">{error}</p>}
    </div>
  );
}
