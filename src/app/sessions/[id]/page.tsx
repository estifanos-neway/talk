import { Suspense } from "react";
import Link from "next/link";
import { pricingHref } from "@/lib/billing/paths";
import { notFound } from "next/navigation";
import { AudioClip } from "@/components/audio-clip";
import { Artwork, PrimaryLink, TextLink } from "@/components/gallery";
import { MomentChooser } from "@/components/moment-chooser";
import { ProcessingStatus } from "@/components/processing-status";
import { SpeakerPicker } from "@/components/speaker-picker";
import { formatDate } from "@/components/ui";
import { getSession } from "@/lib/db";
import { hasPendingAudio } from "@/lib/pending-audio";
import { formatAt, momentsFor } from "@/lib/moments";
import type { SessionRecord } from "@/lib/types";
import { currentUserId } from "@/lib/current-user";
import { momentHref, momentStop } from "@/lib/curriculum/service";
import { quickMinutes } from "@/lib/curriculum/minutes";

const KIND = {
  meeting: "Meeting",
  practice: "Practice",
  dictation: "Dictation",
} as const;

export default function SessionPage({
  params,
  searchParams,
}: PageProps<"/sessions/[id]">) {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <Review params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Review({
  params,
  searchParams,
}: Pick<PageProps<"/sessions/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  const { m } = await searchParams;
  const userId = await currentUserId();
  const session = await getSession(userId, id);
  if (!session) notFound();
  const waiting = session.status === "needs_speaker" && (await hasPendingAudio(userId, session.id));
  const meta = `${session.topic ?? "Untitled recording"} · ${KIND[session.source]} · ${formatDate(session.createdAt, false)}`;

  return (
    <div className="screen flex flex-col">
      {session.status === "processing" && (
        <ProcessingStatus id={session.id} meta={meta} />
      )}
      {session.status === "needs_speaker" && !waiting && (
        <Expired meta={meta} />
      )}
      {session.status === "needs_speaker" &&
        session.speakers &&
        waiting && (
          <SpeakerPicker
            sessionId={session.id}
            speakers={session.speakers}
            suggested={session.suggestedSpeaker}
            meta={meta}
          />
        )}
      {session.status === "failed" && <Failed session={session} meta={meta} />}
      {session.status === "done" && session.report?.limit && <CutNote limit={session.report.limit} from={`/sessions/${session.id}`} />}
      {session.status === "done" && session.report && (
        <Moments session={session} meta={meta} selected={Number(m ?? 0)} userId={userId} />
      )}
    </div>
  );
}

/** The recording had more speech than the learner's minutes left, so only its start was analysed. */
function CutNote({ limit, from }: { limit: { analysedSec: number; recordedSec: number }; from: string }) {
  const m = (s: number) => Math.max(1, Math.round(s / 60));
  return (
    <p className="mb-6 max-w-xl rounded-[7px] bg-tint px-4 py-3 text-[15px] leading-[1.45]">
      Your minutes covered the first {m(limit.analysedSec)} of {m(limit.recordedSec)} minutes of this recording, so that part was checked.{" "}
      <Link href={pricingHref(from)} className="underline underline-offset-[4px]">
        See plans
      </Link>
    </p>
  );
}

async function Moments({
  session,
  meta,
  selected,
  userId,
}: {
  session: SessionRecord;
  meta: string;
  selected: number;
  userId: string;
}) {
  const moments = momentsFor(session.report!);
  const moment = moments.find((x) => x.index === selected) ?? moments[0];
  // The side door: the moment opens the same lesson player, and counts on the path where its skill sits.
  const stop = moment ? await momentStop(userId, moment.skill) : null;

  if (!moment) {
    return (
      <>
        <Title meta={meta} first="Nothing to" second="fix this time." />
        <p className="max-w-md text-[17px] text-muted">
          {session.report!.coach.summary}
        </p>
        {/* A clean recording still leads somewhere: a new topic gives Talk more to learn from. */}
        <div className="mt-auto pt-8 lg:mt-8">
          <p className="mb-3 max-w-md text-[15px]">
            Talk learns most from new topics. Try one you haven&rsquo;t spoken about yet.
          </p>
          <div className="flex flex-wrap items-center gap-6">
            <PrimaryLink href={`/practice?after=${encodeURIComponent(session.topic ?? "")}`}>Talk about something else</PrimaryLink>
            <TextLink href="/path">Back to your path</TextLink>
          </div>
          <p className="mt-2.5 text-[13px] text-muted">
            A new prompt to talk about · about 1 min ·{" "}
            <Link href={`/sessions/${session.id}/details`} className="underline underline-offset-4 hover:text-ink">
              A closer listen
            </Link>
          </p>
        </div>
      </>
    );
  }

  return (
    <div className="flex flex-1 flex-col lg:grid lg:grid-cols-2 lg:gap-x-20">
      <div>
        <Title meta={meta} first="A moment worth" second="another listen." />
        <MomentChooser
          sessionId={session.id}
          context={meta}
          selected={moment.index}
          options={moments.map((x) => ({
            index: x.index,
            title: x.title,
            kindLabel: x.kindLabel,
            at: formatAt(x.atMs),
          }))}
        />

        {moment.context && (
          <div className="mb-4 text-[15px] lg:mb-6 lg:text-[16px]">
            <span className="mb-0.5 block text-[14px] text-muted">
              {moment.kind === "answer"
                ? "You were asked"
                : "Just before, someone said"}
            </span>
            {moment.context}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col lg:flex-none lg:self-center">
        <div className="border-t border-line pt-4 lg:border-0 lg:pt-0">
          <span className="block text-[14px] text-muted">You said</span>
          <p className="serif mt-2 mb-5 max-w-[22em] text-[clamp(24px,6.5vw,30px)] leading-[1.2] lg:text-[44px] tracking-[-0.03em]">
            &ldquo;{moment.said}&rdquo;
          </p>
          {session.report!.clips?.[moment.index] && (
            <div className="mb-6 lg:mb-8">
              <AudioClip
                key={moment.index}
                src={`/api/sessions/${session.id}/clips/${moment.index}`}
                label="what you said"
                caption="Your voice, from the recording"
              />
            </div>
          )}
        </div>

        {/* The actions sit at the bottom of the screen on phones. */}
        <div className="mt-auto pt-2 lg:mt-0 lg:pt-0">
          {stop && (
            <p className="mb-3 flex items-center gap-2.5 text-[14px] text-muted">
              <span className="h-6 w-6 flex-none rounded-full bg-[url(/art/sky-and-fields.png)] bg-[length:220%_auto] bg-[50%_72%]" aria-hidden />
              <span className="min-w-0 truncate">
                On your path in <span className="text-ink">{stop.title}</span>
              </span>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-6">
            <PrimaryLink href={momentHref(session.id, moment.index)}>Practise this moment</PrimaryLink>
            <TextLink href={`/sessions/${session.id}/details`}>A closer listen</TextLink>
          </div>
          <p className="mt-2.5 text-[13px] text-muted">Opens the lesson at this moment · about {quickMinutes(1)} min</p>
        </div>
      </div>
    </div>
  );
}

function Title({
  meta,
  first,
  second,
}: {
  meta: string;
  first: string;
  second: string;
}) {
  return (
    <div className="mb-5 flex items-start justify-between gap-4 lg:mb-8">
      <div>
        <p className="mb-1 text-[13px] text-muted lg:mb-2 lg:text-[14px]">{meta}</p>
        <h1 className="serif text-[clamp(36px,9.5vw,46px)] lg:text-[64px]">
          <span className="block">{first}</span>
          <span className="block italic">{second}</span>
        </h1>
      </div>
      <Artwork
        className="mt-6 h-[72px] w-[56px] shrink-0 sm:h-[115px] sm:w-[145px] lg:hidden"
        sizes="145px"
        priority
      />
    </div>
  );
}

function Failed({ session, meta }: { session: SessionRecord; meta: string }) {
  return (
    <>
      <Title meta={meta} first="This one didn't" second="come through." />
      <p className="max-w-md text-[17px]">{session.error}</p>
      <div className="mt-8 flex flex-wrap items-center gap-6">
        <PrimaryLink href="/sessions/new">Try another recording</PrimaryLink>
        <TextLink href="/practice">Talk about something</TextLink>
      </div>
    </>
  );
}

/** An upload that waited more than a day for "Which voice is yours?": its audio is gone. */
function Expired({ meta }: { meta: string }) {
  return (
    <>
      <Title meta={meta} first="This upload" second="has expired." />
      <p className="max-w-md text-[17px]">
        Uploaded audio is kept for 24 hours while it waits for you to pick your
        voice. Upload it again to continue.
      </p>
      <div className="mt-8">
        <PrimaryLink href="/sessions/new">Upload again</PrimaryLink>
      </div>
    </>
  );
}
