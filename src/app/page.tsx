import { Suspense } from "react";
import Link from "next/link";
import { Artwork } from "@/components/gallery";
import { LevelScale } from "@/components/level-scale";
import { FirstStep, Icons, RowLink } from "@/components/next-step";
import { getAppState, getLessonStatuses, heldSessions, listDrills, listSessions } from "@/lib/db";
import { levelFor, type LevelCode } from "@/lib/levels";
import { RECORDINGS_SEEN_KEY } from "@/lib/recordings-seen";
import { waitingUploadIds } from "@/lib/pending-audio";
import { buildProfile } from "@/lib/profile";
import { getPathView, issuesSummary } from "@/lib/curriculum/service";
import { currentAccount, currentUserId } from "@/lib/current-user";
import { redirect } from "next/navigation";
import { Celebration } from "@/components/celebration";
import { GoalRing } from "@/components/goal-ring";
import { chosenGoal, getGoalStatus, takeGoalCelebration } from "@/lib/goal/service";
import type { GoalStatus } from "@/lib/goal/daily";
import { takeNewLevel } from "@/lib/rewards/service";
import { continueTarget } from "@/lib/curriculum/continue";
import { needsStart } from "@/lib/onboarding/service";
import { isOurFailure } from "@/lib/jobs/errors";
import { guestStatus } from "@/lib/guest/status";
import { GuestLimit } from "@/components/guest-cards";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { googleEnabled } from "@/lib/accounts/config";

export default function TodayPage() {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Today />
    </Suspense>
  );
}


/** Until Talk has heard this many recordings, the level is called a first estimate. */
const FIRM_AFTER = 3;

async function Today() {
  const userId = await currentUserId();
  // Someone new (a guest, or a fresh account) gets to know Talk first.
  if (await needsStart(userId)) redirect("/start");
  const guest = await guestStatus(userId);
  if (guest.out) {
    return (
      <div className="screen flex flex-col">
        <GuestLimit google={googleEnabled()} />
      </div>
    );
  }
  const [sessions, drills, statuses, waiting, goalChoice, account, held] = await Promise.all([
    listSessions(userId),
    listDrills(userId),
    getLessonStatuses(userId),
    waitingUploadIds(userId),
    chosenGoal(userId),
    currentAccount(),
    heldSessions(userId),
  ]);
  // The daily goal picker shows once, right after creating an account. Guests keep the default until they sign up.
  if (goalChoice === null && !account?.isGuest) redirect("/goal?next=/");
  const profile = buildProfile(sessions, drills, statuses);
  const pending = sessions.find((s) => s.status === "processing" || (s.status === "needs_speaker" && waiting.has(s.id)));

  // Nothing analysed yet stays on Today ("Finding your level", Talk about something). It used to send people to Your
  // path, which left them unable to reach Today at all while their first recordings failed.
  const level = levelFor(profile.level);
  const [goal, levelUp] = await Promise.all([getGoalStatus(userId), takeNewLevel(userId, profile.level)]);
  // A new level is the big moment; otherwise the goal's, when a recorded talk met it (a lesson shows it on its ending).
  const goalDone = !levelUp && (await takeGoalCelebration(userId, goal));
  // One way to learn: Continue names the next stop on the path and always opens Your path.
  const [path, issues] = await Promise.all([getPathView(userId), issuesSummary(userId)]);
  const practise = continueTarget(path);
  const seen = await getAppState(userId, RECORDINGS_SEEN_KEY);
  const done = sessions.filter((s) => s.status === "done");
  const fresh = seen ? done.filter((s) => s.createdAt > seen).length : 0;
  const ours = done.length === 0 ? sessions.filter((s) => s.status === "failed" && isOurFailure(s.error)).length : 0;

  const title = (
    <div>
      <h1 className="serif text-[clamp(48px,13vw,64px)] italic lg:text-[68px]">
        {level?.band ?? "Finding your"}
        <span className="-mt-1 block font-sans text-[0.5em] font-normal tracking-[-0.035em] text-muted not-italic">{level ? "speaker" : "level"}</span>
      </h1>
    </div>
  );

  const actions = (
    <div className="flex flex-col">
      {/* Minutes running low or used up: once per session, between lessons, never inside one. */}
      <UpgradePrompt compact className="mb-3" />
      <GoalLine goal={goal} />
      <FirstStep href={practise.href} action={practise.stop ? "Continue" : "Talk about something"} detail={practise.detail} progress={practise.progress} />
      <RowLink href="/issues" icon={Icons.knot} title="What's holding you back" detail={issues} />
      {pending ? (
        <RowLink
          href={`/sessions/${pending.id}`}
          icon={pending.status === "needs_speaker" ? Icons.meeting : <span className="h-2 w-2 animate-pulse rounded-full bg-olive" />}
          title={pending.topic ?? "New recording"}
          detail={pending.status === "needs_speaker" ? "Pick your voice to finish" : held.has(pending.id) ? heldNote(held.get(pending.id)!) : "Listening to it now…"}
        />
      ) : (
        <RowLink
          href="/sessions"
          icon={Icons.library}
          title="Your recordings"
          detail={
            ours
              ? `${ours === 1 ? "One" : ours} didn't come through on our side. Talk about something to try again`
              : fresh
                ? `${fresh} new since your last visit`
                : `${done.length} recording${done.length === 1 ? "" : "s"} Talk learns from`
          }
        />
      )}
    </div>
  );

  return (
    <div className="screen flex flex-col justify-between gap-6 pt-2 lg:grid lg:grid-cols-[minmax(340px,1fr)_auto_minmax(0,360px)] lg:gap-10 xl:gap-16 lg:pt-4">
      {/* Phone: title, then scale beside a slim painting, then the actions. Desktop: three columns. */}
      <div className="contents lg:flex lg:flex-col lg:justify-between">
        {title}
        <div className="hidden lg:block">{actions}</div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_76px] items-stretch gap-4 lg:contents">
        <div className="flex flex-col justify-center lg:self-stretch lg:py-4">
          <LevelScale current={(level?.code as LevelCode) ?? null} note={profile.sessionCount < FIRM_AFTER ? "First estimate" : undefined} />
        </div>
        <Artwork className="h-full min-h-[216px] lg:h-auto lg:min-h-0" sizes="(min-width: 1024px) 360px, 76px" priority position="40% 50%" />
      </div>
      <div className="lg:hidden">{actions}</div>
      {levelUp && <Celebration kind="level" from={levelUp.from} to={levelUp.to} />}
      {goalDone && <Celebration kind="goal" goal={goal.goal} minutes={goal.today} daysThisWeek={goal.daysThisWeek} />}
    </div>
  );
}

/**
 * Progress towards today's goal, in minutes. A missed day uses a rest day: nothing breaks and nothing turns red,
 * just a quiet note.
 */
function GoalLine({ goal }: { goal: GoalStatus }) {
  const note = goal.met ? "done for today" : goal.yesterdayRest ? "today · yesterday was a rest day" : "today";
  return (
    <Link href="/goal?next=/" className="group mb-1 flex items-center gap-3 py-2.5" aria-label={`Daily goal: ${goal.today} of ${goal.goal} minutes ${note}. Change it`}>
      <GoalRing minutes={goal.today} goal={goal.goal} />
      <span className="text-[15px]">
        <b className="font-semibold">
          {goal.today} of {goal.goal} min
        </b>{" "}
        <span className="text-muted">{note}</span>
      </span>
    </Link>
  );
}

/** A call recording in its hour before checking: when it starts, and that it can still be removed. */
function heldNote(startsAt: Date): string {
  const min = Math.max(1, Math.ceil((startsAt.getTime() - Date.now()) / 60_000));
  return `Checked in ${min} min. You can remove it until then`;
}
