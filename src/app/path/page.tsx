import { Suspense } from "react";
import Link from "next/link";
import { PrimaryLink, TextLink } from "@/components/gallery";
import { listSessions } from "@/lib/db";
import { waitingUploadIds } from "@/lib/pending-audio";
import { AudioClip } from "@/components/audio-clip";
import { PathBoard } from "@/components/path-board";
import { getPathView } from "@/lib/curriculum/service";
import { currentUserId } from "@/lib/current-user";
import { GuestLimit, InviteSheet, MeetingsTip } from "@/components/guest-cards";
import { googleEnabled } from "@/lib/accounts/config";
import { guestStatus } from "@/lib/guest/status";
import { inviteLog, takeInvite, tipDue } from "@/lib/guest/invites";
import { isOurFailure } from "@/lib/jobs/errors";

export default function PathPage({ searchParams }: PageProps<"/path">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Path searchParams={searchParams} />
    </Suspense>
  );
}

async function Path({ searchParams }: { searchParams: PageProps<"/path">["searchParams"] }) {
  const userId = await currentUserId();
  const [view, guest, params] = await Promise.all([getPathView(userId), guestStatus(userId), searchParams]);
  const hasPath = view.chapters.length > 0 || Boolean(view.quick);
  if (guest.out) {
    return (
      <div className="screen flex flex-col">
        <GuestLimit google={googleEnabled()} next="/path" />
      </div>
    );
  }
  // A guest who just finished "Getting to know you" is invited to keep their path (once); the meetings tip shows
  // now and then otherwise, never together with an invite.
  const invite = guest.guest && params.welcome ? await takeInvite(userId, true, "first-fix") : null;
  // Before the path exists: a recording that's still being listened to (or needs its voice picked) is shown here.
  const { pending, failed } = hasPath ? { pending: null, failed: 0 } : await pendingRecording(userId);
  const tip = guest.guest && !invite && !params.welcome && hasPath && tipDue(await inviteLog(userId), new Date());

  return (
    <div className="screen flex flex-col gap-4 pt-1 lg:grid lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] lg:gap-[72px] lg:pt-2">
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        {invite && <InviteSheet kind={invite} />}
        {hasPath ? (
          <PathBoard view={view} />
        ) : (
          <div className="flex flex-1 flex-col justify-center gap-5">
            <h1 className="serif text-[clamp(42px,11.5vw,56px)] italic lg:text-[84px]">Your path.</h1>
            <p className="max-w-[34ch] text-[18px] text-muted">
              {view.recordings === 0
                ? "Your path is built from how you speak. Record yourself or connect your meetings to start it."
                : "A few more minutes of you speaking, from a recording or two, and your path will appear here."}
            </p>
            <div className="flex flex-wrap items-center gap-6">
              <PrimaryLink href="/practice">Talk about something</PrimaryLink>
              <TextLink href="/connect">Connect your meetings</TextLink>
            </div>
            {!pending && failed > 0 && (
              <p className="max-w-[34ch] text-[15px] text-muted">
                {failed === 1 ? "Your last recording" : `${failed} of your recordings`} didn&apos;t come through because of a problem on our side, not
                anything you did. Talk about something to try again.
              </p>
            )}
            {pending && (
              <Link href={`/sessions/${pending.id}`} className="text-[15px] text-muted underline underline-offset-4">
                {pending.status === "needs_speaker" ? "A recording needs you: pick your voice" : "Listening to your recording…"}
              </Link>
            )}
          </div>
        )}
        {tip && <MeetingsTip />}
      </div>

      {/* Desktop: the moment the current chapter comes from, in your own voice. */}
      <div className="hidden flex-col justify-center gap-5 lg:flex">
        {view.moment && (
          <div className="relative flex aspect-[4/3] items-end border-[10px] border-white bg-[url(/art/sky-and-fields.png)] bg-cover bg-[50%_60%] p-5 shadow-[0_1px_0_var(--line),0_18px_40px_-20px_rgba(0,0,0,0.4)]">
            <div className="flex w-full flex-col gap-3 rounded-[12px] bg-paper/95 p-4">
              {view.moment.context && <p className="line-clamp-2 text-[14px] text-muted">{view.moment.context}</p>}
              <p className="serif line-clamp-3 text-[22px] leading-[1.25] tracking-[-0.02em]">“{view.moment.said}”</p>
              {view.moment.clip && <AudioClip src={view.moment.clip} label="Hear yourself" compact />}
            </div>
          </div>
        )}
        {view.reason && <p className="text-[13px] text-muted">{view.reason}</p>}
      </div>
    </div>
  );
}

async function pendingRecording(userId: string) {
  const [sessions, waiting] = await Promise.all([listSessions(userId), waitingUploadIds(userId)]);
  return {
    pending: sessions.find((s) => s.status === "processing" || (s.status === "needs_speaker" && waiting.has(s.id))) ?? null,
    failed: sessions.filter((s) => s.status === "failed" && isOurFailure(s.error)).length,
  };
}
