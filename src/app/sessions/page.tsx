import { Suspense } from "react";
import { RecentList } from "@/components/recent-list";
import { ButtonLink } from "@/components/ui";
import { UploadRecording } from "@/components/upload-recording";
import { listSessions } from "@/lib/db";

export default function SessionsPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">Recordings</h1>
      <UploadRecording />
      <Suspense fallback={<p className="text-ink-soft">Loading…</p>}>
        <AllSessions />
      </Suspense>
    </div>
  );
}

async function AllSessions() {
  const sessions = await listSessions(500);
  if (!sessions.length) {
    return (
      <div className="rounded-3xl bg-paper p-8">
        <p className="font-display text-xl font-bold">No recordings yet</p>
        <p className="mt-1 text-ink-soft">Record a practice session, or connect the desktop app to analyse your meetings.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <ButtonLink href="/practice">Practise now</ButtonLink>
          <ButtonLink href="/connect" variant="light">Set up the desktop app</ButtonLink>
        </div>
      </div>
    );
  }
  return <RecentList sessions={sessions} />;
}
