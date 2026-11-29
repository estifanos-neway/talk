import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Talk's tables. Every table that holds a person's data has `user_id`, and every query filters by it.
 * Changing anything here needs a new migration: `npm run db:generate -- --name <what>`, then commit the SQL in drizzle/.
 * Other threads add their own tables in their own migration files.
 */

const at = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const userId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

/**
 * People. Shaped like Better Auth's `user` table so accounts can extend it (sessions, logins, guests) in their own
 * migration. Until accounts land there is one built-in user (BUILT_IN_USER_ID), created by the first migration.
 */
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: at("created_at").notNull().defaultNow(),
  updatedAt: at("updated_at").notNull().defaultNow(),
});

/** Recordings (meetings, dictation, practice, uploads) and their analysis. */
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    createdAt: at("created_at").notNull(),
    source: text("source").notNull(),
    topic: text("topic"),
    status: text("status").notNull(),
    error: text("error"),
    durationSec: real("duration_sec"),
    report: jsonb("report"),
    /** Uploaded recordings waiting for the user to pick their voice: the speakers and the voiceprint's guess. */
    pending: jsonb("pending"),
  },
  (t) => [index("sessions_user_created").on(t.userId, t.createdAt)],
);

/** Which lessons the user has finished. A lesson is identified by its session and position. */
export const lessonProgress = pgTable(
  "lesson_progress",
  {
    userId: userId(),
    sessionId: text("session_id").notNull(),
    lessonIndex: integer("lesson_index").notNull(),
    status: text("status").notNull(),
    updatedAt: at("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.sessionId, t.lessonIndex] })],
);

/** Read-aloud practice attempts. */
export const drills = pgTable(
  "drills",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    createdAt: at("created_at").notNull(),
    sessionId: text("session_id"),
    lessonIndex: integer("lesson_index"),
    text: text("text").notNull(),
    score: real("score").notNull(),
    result: jsonb("result").notNull(),
  },
  (t) => [index("drills_user_created").on(t.userId, t.createdAt)],
);

/** Small facts per user, e.g. preferences or when the desktop app last checked in. */
export const appState = pgTable(
  "app_state",
  {
    userId: userId(),
    key: text("key").notNull(),
    value: text("value").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

/** The user's voice fingerprint, learned from their own recordings (one row per user). */
export const voiceProfile = pgTable("voice_profile", {
  userId: userId().primaryKey(),
  embedding: jsonb("embedding").$type<number[]>().notNull(),
  recordings: integer("recordings").notNull(),
  updatedAt: at("updated_at").notNull(),
});

/**
 * Evidence per skill from each recording (see src/lib/curriculum/evidence.ts). Derived from the stored reports, so it
 * can be wiped and rebuilt whenever the rules change (extractor_version).
 */
export const observations = pgTable(
  "observations",
  {
    userId: userId(),
    sessionId: text("session_id").notNull(),
    skill: text("skill").notNull(),
    at: at("at").notNull(),
    source: text("source").notNull(),
    opportunities: real("opportunities"),
    errors: real("errors"),
    score: real("score"),
    weight: real("weight").notNull(),
    examples: jsonb("examples").notNull(),
    extractorVersion: integer("extractor_version").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.sessionId, t.skill] }), index("observations_user_at").on(t.userId, t.at)],
);

/** Each version of the user's path (see src/lib/curriculum/planner.ts). Newest = highest version. */
export const plans = pgTable(
  "plans",
  {
    userId: userId(),
    version: integer("version").notNull(),
    createdAt: at("created_at").notNull(),
    plan: jsonb("plan").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.version] })],
);

/** The exercises for a chapter, generated once from the user's recordings (see src/lib/curriculum/content.ts). */
export const chapterContent = pgTable(
  "chapter_content",
  {
    userId: userId(),
    chapterId: text("chapter_id").notNull(),
    createdAt: at("created_at").notNull(),
    content: jsonb("content").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.chapterId] })],
);

/**
 * Every paid call (AI, speech, voice examples) with what it cost, for keeping track of spending. The user is kept
 * as null when their account is deleted, so spending totals stay right without keeping anything about them.
 */
export const usageEvents = pgTable(
  "usage_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    at: at("at").notNull(),
    activity: text("activity").notNull(),
    service: text("service").notNull(),
    purpose: text("purpose"),
    units: jsonb("units").$type<Record<string, number>>().notNull(),
    cost: real("cost").notNull(),
    sessionId: text("session_id"),
  },
  (t) => [index("usage_events_at").on(t.at), index("usage_events_user_at").on(t.userId, t.at)],
);

/** Steps finished in path chapters. */
export const stepProgress = pgTable(
  "step_progress",
  {
    userId: userId(),
    chapterId: text("chapter_id").notNull(),
    stepIndex: integer("step_index").notNull(),
    status: text("status").notNull(),
    result: jsonb("result"),
    updatedAt: at("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.chapterId, t.stepIndex] })],
);

/**
 * Every scored try at a spoken chapter step. The one the user moved on with is "kept": it's shown on the step and
 * joins the learner model as practice evidence (see src/lib/curriculum/judge.ts).
 */
export const chapterAttempts = pgTable(
  "chapter_attempts",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    chapterId: text("chapter_id").notNull(),
    stepIndex: integer("step_index").notNull(),
    skill: text("skill").notNull(),
    at: at("at").notNull(),
    ok: boolean("ok").notNull(),
    kept: boolean("kept").notNull().default(false),
    seconds: real("seconds").notNull(),
    opportunities: real("opportunities"),
    errors: real("errors"),
    score: real("score"),
    result: jsonb("result").notNull(),
    /** Free speech only: the transcript and word scores. */
    speech: jsonb("speech"),
    /** Once kept: a short analysis of the whole answer, so the take also counts for the user's other skills. */
    report: jsonb("report"),
  },
  (t) => [
    index("chapter_attempts_user_step").on(t.userId, t.chapterId, t.stepIndex),
    index("chapter_attempts_user_kept").on(t.userId, t.at).where(sql`${t.kept}`),
  ],
);

/** Moments the user practised on their own (listen, change, say it again). */
export const momentPractice = pgTable(
  "moment_practice",
  {
    userId: userId(),
    sessionId: text("session_id").notNull(),
    momentIndex: integer("moment_index").notNull(),
    at: at("at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.sessionId, t.momentIndex] }), check("moment_index_not_negative", sql`${t.momentIndex} >= 0`)],
);

/**
 * Every piece of background analysis (see src/lib/jobs/): what it is, where it stands, and when it was queued, started
 * and finished. The queue itself is pg-boss (schema `pgboss`); this table is what the site and the admin dashboard
 * read: the learner's place in line, the honest wait, the stage, and a failure reason a learner can read.
 */
export const analysisJobs = pgTable(
  "analysis_jobs",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    /** "recording" (two-track or practice), "upload" (one track, split by speaker), "speaker" (after the voice choice), "attempt" (a kept chapter answer). */
    kind: text("kind").notNull(),
    /** The pg-boss queue it runs on: "analysis" (one at a time on the shared server) or "light" (short AI calls). */
    queue: text("queue").notNull(),
    sessionId: text("session_id"),
    attemptId: text("attempt_id"),
    /** "queued", "running", "retrying", "done" or "failed". */
    status: text("status").notNull(),
    /** While running: "sounds", "words" or "moments" (what the "Checking your recording" screen shows). */
    stage: text("stage"),
    /** The rough shape of the learner's voice (bar heights, no audio), for the waiting screen. */
    peaks: jsonb("peaks").$type<number[]>(),
    /** What the job needs besides audio: source, topic, the chosen speaker... */
    input: jsonb("input").notNull(),
    /** Seconds of audio to analyse, for estimating the wait. */
    audioSec: real("audio_sec").notNull().default(0),
    attempts: integer("attempts").notNull().default(0),
    /** Why it failed, in words a learner can read (shown on the recording). */
    error: text("error"),
    /** The technical error behind a failure or retry, for the admin dashboard. Never shown to learners. */
    detail: text("detail"),
    queuedAt: at("queued_at").notNull(),
    startedAt: at("started_at"),
    finishedAt: at("finished_at"),
  },
  (t) => [
    index("analysis_jobs_waiting").on(t.queue, t.queuedAt).where(sql`${t.status} in ('queued', 'running', 'retrying')`),
    index("analysis_jobs_user_session").on(t.userId, t.sessionId),
    index("analysis_jobs_finished").on(t.finishedAt),
  ],
);
