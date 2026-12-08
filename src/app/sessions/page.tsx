import { Suspense } from "react";
import { Artwork, PageTitle } from "@/components/gallery";
import { AddOptions, AddRecording } from "@/components/add-recording";
import { RecordingsList, type RecordingRow } from "@/components/recordings-list";
import { heldSessions, listSessions, setAppState } from "@/lib/db";
import { momentLedger } from "@/lib/curriculum/service";
import { RECORDINGS_SEEN_KEY } from "@/lib/recordings-seen";
import { waitingUploadIds } from "@/lib/pending-audio";
import type { SessionRecord } from "@/lib/types";
import { currentAccount, currentUserId } from "@/lib/current-user";

export default function SessionsPage() {
  return (
    // The whole page scrolls: the title scrolls away, the search sticks to the top and "Add recording" to the bottom.
    <div className="screen flex flex-col pt-2 lg:grid lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-20 lg:pt-4">
      <div className="mb-6 flex items-start justify-between gap-6 lg:sticky lg:top-8 lg:mb-0 lg:flex-col lg:justify-start lg:gap-8 lg:self-start">
        <PageTitle first="Your" second="recordings." />
        <Artwork className="h-[110px] w-[82px] shrink-0 sm:h-[160px] sm:w-[125px] lg:h-[300px] lg:w-full lg:max-w-[340px]" sizes="(min-width: 1024px) 340px, 125px" priority />
      </div>
      <div className="flex flex-1 flex-col">
        <Suspense fallback={<div className="h-40" />}>
          <Library />
        </Suspense>
      </div>
    </div>
  );
}

const KIND = { meeting: "Meeting", practice: "Practice", dictation: "Dictation" } as const;

/** What a recording gave the path: moments still to practise (marked with a dot), all practised, or nothing. */
function statusOf(s: SessionRecord, moments: { open: number; total: number }, waiting: Set<string>): { text: string; attention: boolean; fresh: boolean; practised: boolean } {
  const base = { fresh: false, practised: false };
  if (s.status === "processing") return { ...base, text: "Analysing", attention: true };
  if (s.status === "needs_speaker") return waiting.has(s.id) ? { ...base, text: "Pick your voice", attention: true } : { ...base, text: "Upload expired", attention: false };
  if (s.status === "failed") return { ...base, text: "Couldn't analyse", attention: true };
  if (moments.open) return { ...base, text: `${moments.open} moment${moments.open === 1 ? "" : "s"}, on your path`, attention: false, fresh: true };
  if (moments.total) return { ...base, text: `${moments.total} moment${moments.total === 1 ? "" : "s"}`, attention: false, practised: true };
  return { ...base, text: "Nothing to fix", attention: false };
}

/** "Today", "Yesterday", "This week", or the month, for grouping the library by when things were said. */
function dayGroup(iso: string, now: Date): string {
  const d = new Date(iso);
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "This week";
  return d.toLocaleDateString(undefined, { month: "long", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

async function Library() {
  const userId = await currentUserId();
  const [sessions, account] = await Promise.all([listSessions(userId, 500), currentAccount()]);
  const guest = Boolean(account?.isGuest);
  // Visiting the library counts as having seen what's new (for "3 new since your last visit" on Today).
  await setAppState(userId, RECORDINGS_SEEN_KEY, new Date().toISOString());
  const [ledger, waiting, held] = await Promise.all([momentLedger(userId), waitingUploadIds(userId), heldSessions(userId)]);
  const momentsOf = (id: string) => {
    const mine = ledger.filter((m) => m.sessionId === id);
    return { open: mine.filter((m) => !m.practised).length, total: mine.length };
  };
  const now = new Date();
  if (!sessions.length) {
    return (
      <div className="max-w-md">
        <p className="text-[23px] font-medium tracking-[-0.025em]">Nothing here yet.</p>
        <p className="mt-1 mb-6 text-muted">Talk about anything for a minute, or add a meeting. Talk finds the moments worth another listen and adds them to your path.</p>
        <AddOptions guest={guest} />
      </div>
    );
  }
  const rows: RecordingRow[] = sessions.map((s) => {
    const status = statusOf(s, momentsOf(s.id), waiting);
    return {
      id: s.id,
      title: s.topic ?? "Untitled recording",
      kind: KIND[s.source],
      status: status.text,
      attention: status.attention,
      fresh: status.fresh,
      practised: status.practised,
      group: dayGroup(s.createdAt, now),
      date: new Date(s.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      icon: s.source,
      heldUntil: s.status === "processing" ? (held.get(s.id)?.toISOString() ?? null) : null,
    };
  });
  return (
    <>
      <RecordingsList rows={rows} />
      {/* Stays at the bottom of the screen while the list scrolls under it. */}
      <div className="sticky bottom-0 mt-auto bg-gradient-to-b from-paper/0 via-paper via-40% to-paper pt-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] lg:pb-6">
        <AddRecording guest={guest} />
      </div>
    </>
  );
}
