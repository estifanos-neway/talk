import Link from "next/link";
import type { SessionRecord } from "@/lib/types";
import { formatDate, scoreClass, SourceTag } from "./ui";

export function RecentList({ sessions }: { sessions: SessionRecord[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {sessions.map((s) => {
        const scores = s.report ? Object.values(s.report.skills).filter((v): v is number => typeof v === "number") : [];
        const overall = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
        return (
          <li key={s.id}>
            <Link href={`/sessions/${s.id}`} className="flex items-center gap-4 rounded-2xl px-4 py-3 hover:bg-paper">
              <span className={`w-10 shrink-0 font-display text-2xl font-extrabold tabular-nums ${scoreClass(overall)}`}>
                {s.status === "done" ? overall : s.status === "processing" ? "…" : s.status === "needs_speaker" ? "?" : "!"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{s.topic ?? "Untitled recording"}</span>
                <span className="text-sm text-ink-soft">
                  {formatDate(s.createdAt)}
                  {s.status === "failed" && ", analysis failed"}
                  {s.status === "needs_speaker" && ", pick your voice to finish"}
                </span>
              </span>
              <SourceTag source={s.source} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

