import { Suspense } from "react";
import { Artwork, PageTitle, PrimaryLink, TextLink } from "@/components/gallery";
import { RecordingsList, type RecordingRow } from "@/components/recordings-list";
import { listSessions } from "@/lib/db";
import { momentsFor } from "@/lib/moments";
import { hasPendingAudio } from "@/lib/pending-audio";
import type { SessionRecord } from "@/lib/types";

export default function SessionsPage() {
  return (
    <div className="mx-auto max-w-[850px]">
      <div className="mb-8 flex items-start justify-between gap-6">
        <PageTitle first="Your" second="recordings." />
        <Artwork className="h-[110px] w-[82px] shrink-0 sm:h-[160px] sm:w-[125px]" sizes="125px" priority />
      </div>
      <Suspense fallback={<div className="h-40" />}>
        <Library />
      </Suspense>
    </div>
  );
}

const KIND = { meeting: "Meeting", practice: "Practice", dictation: "Dictation" } as const;

function statusOf(s: SessionRecord): { text: string; attention: boolean } {
  if (s.status === "processing") return { text: "Analysing", attention: true };
  if (s.status === "needs_speaker") return hasPendingAudio(s.id) ? { text: "Pick your voice", attention: true } : { text: "Upload expired", attention: false };
  if (s.status === "failed") return { text: "Couldn't analyse", attention: true };
  const n = s.report ? momentsFor(s.report).length : 0;
  return { text: n ? `${n} moment${n === 1 ? "" : "s"} to revisit` : "Nothing to fix", attention: false };
}

async function Library() {
  const sessions = await listSessions(500);
  if (!sessions.length) {
    return (
      <div className="max-w-md">
        <p className="text-[23px] font-medium tracking-[-0.025em]">Nothing here yet.</p>
        <p className="mt-1 mb-6 text-muted">Add a meeting recording, or record yourself practising. Talk finds the moments worth another listen.</p>
        <div className="flex flex-wrap items-center gap-5">
          <PrimaryLink href="/sessions/new">Add recording</PrimaryLink>
          <TextLink href="/practice">Practise instead</TextLink>
        </div>
      </div>
    );
  }
  const rows: RecordingRow[] = sessions.map((s) => {
    const status = statusOf(s);
    return {
      id: s.id,
      title: s.topic ?? "Untitled recording",
      kind: KIND[s.source],
      status: status.text,
      attention: status.attention,
      date: new Date(s.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      icon: s.source,
    };
  });
  return (
    <>
      <RecordingsList rows={rows} />
      <div className="mt-8 flex flex-wrap items-center gap-5">
        <PrimaryLink href="/sessions/new">Add recording</PrimaryLink>
        <TextLink href="/practice">Record a practice</TextLink>
      </div>
    </>
  );
}
