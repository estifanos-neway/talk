import { Suspense } from "react";
import Link from "next/link";
import { Artwork, PageTitle } from "@/components/gallery";
import { Icons, RowLink } from "@/components/next-step";
import { RecordingsList, type RecordingRow } from "@/components/recordings-list";
import { listSessions, setAppState } from "@/lib/db";
import { momentLedger } from "@/lib/curriculum/service";
import { RECORDINGS_SEEN_KEY } from "@/lib/recordings-seen";
import { waitingUploadIds } from "@/lib/pending-audio";
import type { SessionRecord } from "@/lib/types";
import { currentAccount, currentUserId } from "@/lib/current-user";
import { AccountBadge } from "@/components/account-badge";

export default function SessionsPage() {
  return (
    <div className="screen-fixed flex flex-col pt-2 lg:grid lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-20 lg:pt-4">
      <div className="mb-6 flex items-start justify-between gap-6 lg:mb-0 lg:flex-col lg:justify-start lg:gap-8">
        <PageTitle first="Your" second="recordings." />
        <Artwork className="h-[110px] w-[82px] shrink-0 sm:h-[160px] sm:w-[125px] lg:h-[300px] lg:w-full lg:max-w-[340px]" sizes="(min-width: 1024px) 340px, 125px" priority />
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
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
  const [ledger, waiting] = await Promise.all([momentLedger(userId), waitingUploadIds(userId)]);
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
        <AddActions guest={guest} />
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
    };
  });
  return (
    <>
      <RecordingsList rows={rows} />
      <div className="mt-6">
        <AddActions guest={guest} />
      </div>
    </>
  );
}

/** The ways to add a recording: two quiet rows, and talking now as the one black button at the bottom. */
function AddActions({ guest }: { guest: boolean }) {
  return (
    <div className="flex flex-col">
      <RowLink href="/sessions/new" icon={Icons.upload} title="Upload a meeting" detail="A recording of a call you were in" />
      {/* Uploading works without an account; recording meetings needs one, because the desktop app signs in to it. */}
      <RowLink href="/connect" icon={Icons.computer} title="Record your meetings" detail="With the desktop app" badge={guest ? <AccountBadge /> : undefined} />
      <Link href="/practice" className="mt-5 flex min-h-[52px] items-center justify-center gap-2.5 rounded-[10px] bg-ink text-[17px] font-medium text-white hover:bg-[#41413e]">
        <svg width="16" height="16" viewBox="0 0 24 24" className="fill-none stroke-current stroke-[1.8]" aria-hidden>
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
        Talk about something
      </Link>
    </div>
  );
}
