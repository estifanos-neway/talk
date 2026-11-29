"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ensureRecordingConsent } from "@/lib/consent-client";
import { LimitNotice, type LimitInfo } from "./limit-notice";
import { MinutesLeft } from "./minutes-left";

/**
 * Add a recording: choose or drop an audio/video file, optionally name it, upload with progress, then open it.
 * Several voices in the file are handled on the recording's page ("Which voice is yours?").
 */
export function UploadFlow() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const xhr = useRef<XMLHttpRequest | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState<LimitInfo | null>(null);
  const [out, setOut] = useState(false);
  const [dragging, setDragging] = useState(false);

  function choose(f: File | undefined) {
    if (!f) return;
    if (!/^(audio|video)\//.test(f.type) && !/\.(mp3|m4a|wav|webm|ogg|mp4|mov|mkv|aac|flac)$/i.test(f.name)) {
      setError("Choose an audio or video file.");
      return;
    }
    setError(null);
    setFile(f);
  }

  async function upload() {
    if (!file) return;
    // Nothing is sent before the person agrees to the consent step.
    if (!(await ensureRecordingConsent())) return;
    setError(null);
    setLimit(null);
    setProgress(0);
    const body = new FormData();
    body.append("file", file);
    if (title.trim()) body.append("topic", title.trim());
    const req = new XMLHttpRequest();
    xhr.current = req;
    req.open("POST", "/api/uploads");
    req.upload.onprogress = (e) => e.lengthComputable && setProgress(e.loaded / e.total);
    req.onload = () => {
      const json = JSON.parse(req.responseText || "{}");
      if (req.status >= 200 && req.status < 300) router.push(`/sessions/${json.id}`);
      else {
        setProgress(null);
        setError(json.error || "The upload didn't work. Try again.");
        setLimit(json.limit ?? null);
      }
    };
    req.onerror = () => {
      setProgress(null);
      setError("The upload stopped. Check your connection and try again.");
    };
    req.send(body);
  }

  function cancel() {
    xhr.current?.abort();
    xhr.current = null;
    setProgress(null);
  }

  const uploading = progress !== null;
  const pct = Math.round((progress ?? 0) * 100);

  return (
    <div className="flex max-w-[550px] flex-1 flex-col gap-6 lg:flex-none">
      <input ref={input} type="file" accept="audio/*,video/*" className="sr-only" id="recording-file" onChange={(e) => choose(e.target.files?.[0])} />
      <label
        htmlFor="recording-file"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          choose(e.dataTransfer.files?.[0]);
        }}
        className={`flex flex-1 cursor-pointer flex-col items-center justify-center gap-3 rounded-[9px] px-6 py-10 text-center lg:flex-none transition-colors ${dragging ? "bg-tint-strong" : "bg-tint hover:bg-tint-strong"} ${uploading ? "pointer-events-none opacity-60" : ""}`}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" className="fill-none stroke-ink stroke-[1.6]" aria-hidden>
          <path d="M12 16V4M7 9l5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
        </svg>
        <span className="text-[17px]">Choose audio or video</span>
        <span className="text-[13px] text-muted">or drop it here · up to 2 hours</span>
      </label>

      {file && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <svg width="20" height="20" viewBox="0 0 24 24" className="shrink-0 fill-none stroke-ink stroke-[1.6]" aria-hidden>
              {file.type.startsWith("video") ? <path d="M3 6h12v12H3zM15 10l6-3v10l-6-3" /> : <path d="M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />}
            </svg>
            <span className="min-w-0 flex-1 truncate">{file.name}</span>
            {!uploading && (
              <button onClick={() => setFile(null)} aria-label="Remove file" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-tint">
                <svg width="12" height="12" viewBox="0 0 12 12" className="stroke-ink stroke-[1.5]" aria-hidden>
                  <path d="m1 1 10 10M11 1 1 11" />
                </svg>
              </button>
            )}
          </div>

          {!uploading && (
            <div>
              <label htmlFor="recording-title" className="text-[14px] text-muted">
                What was it? <span className="text-[13px]">(optional)</span>
              </label>
              <input
                id="recording-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Weekly team sync"
                className="mt-1 w-full rounded-[7px] bg-tint px-4 py-3 text-[16px] outline-none placeholder:text-muted focus:bg-tint-strong"
              />
            </div>
          )}

          {uploading && (
            <div>
              <div className="mb-2 flex justify-between text-[14px]">
                <span>{pct < 100 ? "Uploading" : "Preparing"}</span>
                <span className="tabular-nums">{pct}%</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-tint-strong" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
                <div className="h-full bg-olive transition-[width]" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}

          <div className="flex items-center gap-5">
            {uploading ? (
              <button onClick={cancel} className="py-2 text-[15px] underline underline-offset-[5px]">
                Cancel
              </button>
            ) : (
              <button onClick={upload} disabled={out} className="inline-flex min-h-12 items-center rounded-[7px] bg-ink px-[22px] font-medium text-white hover:bg-[#41413e] disabled:opacity-45">
                Upload and analyse
              </button>
            )}
          </div>
        </div>
      )}

      {error && limit ? (
        <LimitNotice message={error} action={limit.action} />
      ) : error ? (
        <p className="text-[15px] text-bad" role="alert">
          {error}
        </p>
      ) : null}
      {!error && <MinutesLeft className="self-start [&_p]:text-left" onOut={setOut} />}
    </div>
  );
}
