import "server-only";
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, lt, lte, notExists, notInArray, or, sql } from "drizzle-orm";
import type { SessionRecord, SessionReport, SessionSource, SessionStatus } from "../types";
import { CHAPTER_EVIDENCE_FACTOR, EXTRACTOR_VERSION, extractObservations, PRACTICE_FACTOR, soundTallies, type Observation } from "../curriculum/evidence";
import type { Plan } from "../curriculum/planner";
import { getDb, type Db } from "./client";
import { BUILT_IN_USER_ID } from "../user";
import * as t from "./schema";

/**
 * Talk's storage, on PostgreSQL. Every function takes the user whose data it reads or writes as its first argument
 * and every query filters by it, so one person can never see another's rows. The tables are in ./schema.ts and are
 * created by the migrations in drizzle/ (`npm run db:migrate`), never by the app.
 */

export { closeDb } from "./client";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Exec = Db | Tx;

const iso = (d: Date) => d.toISOString();
const now = () => new Date();

// --- Recordings -------------------------------------------------------------------------------------

type SessionRow = typeof t.sessions.$inferSelect;
type Pending = { speakers?: SessionRecord["speakers"]; match?: { speaker: string } | null };

function toRecord(row: SessionRow): SessionRecord {
  const pending = row.pending as Pending | null;
  return {
    id: row.id,
    createdAt: iso(row.createdAt),
    source: row.source as SessionSource,
    topic: row.topic,
    status: row.status as SessionStatus,
    error: row.error,
    durationSec: row.durationSec,
    report: (row.report as SessionReport | null) ?? null,
    speakers: pending ? (pending.speakers ?? null) : null,
    suggestedSpeaker: pending?.match?.speaker ?? null,
    keep: row.keep,
  };
}

const ownSession = (userId: string, id: string) => and(eq(t.sessions.userId, userId), eq(t.sessions.id, id));

export async function createSession(userId: string, input: { source: SessionSource; topic: string | null; durationSec: number }): Promise<string> {
  const id = crypto.randomUUID();
  await getDb().insert(t.sessions).values({
    id,
    userId,
    createdAt: now(),
    source: input.source,
    topic: input.topic,
    status: "processing",
    durationSec: input.durationSec,
  });
  return id;
}

/** The recording made from this upload, if it was already taken in (see uploadKey in the schema). */
export async function findUploadedSession(userId: string, uploadKey: string): Promise<string | null> {
  const [row] = await getDb().select({ id: t.sessions.id }).from(t.sessions).where(and(eq(t.sessions.userId, userId), eq(t.sessions.uploadKey, uploadKey)));
  return row?.id ?? null;
}

export async function completeSession(userId: string, id: string, report: SessionReport) {
  await getDb().update(t.sessions).set({ status: "done", error: null, pending: null, report }).where(ownSession(userId, id));
}

/** Parks an uploaded recording until the user says which voice is theirs. */
export async function awaitSpeakerChoice(userId: string, id: string, pending: unknown) {
  await getDb().update(t.sessions).set({ status: "needs_speaker", pending }).where(ownSession(userId, id));
}

export async function getPending<T>(userId: string, id: string): Promise<T | null> {
  const [row] = await getDb().select({ pending: t.sessions.pending }).from(t.sessions).where(ownSession(userId, id));
  return (row?.pending as T | null) ?? null;
}

export async function markProcessing(userId: string, id: string) {
  await getDb().update(t.sessions).set({ status: "processing", error: null }).where(ownSession(userId, id));
}

export async function failSession(userId: string, id: string, error: string) {
  await getDb().update(t.sessions).set({ status: "failed", error }).where(ownSession(userId, id));
}

export async function getSession(userId: string, id: string): Promise<SessionRecord | null> {
  const [row] = await getDb().select().from(t.sessions).where(ownSession(userId, id));
  return row ? toRecord(row) : null;
}

/** Marks a recording Keep (or not): kept recordings are left alone by the clean-up job. */
export async function setSessionKeep(userId: string, id: string, keep: boolean): Promise<boolean> {
  const rows = await getDb().update(t.sessions).set({ keep }).where(ownSession(userId, id)).returning({ id: t.sessions.id });
  return rows.length > 0;
}

/**
 * Deletes one recording and everything that came from it: lessons and moments tied to it, its read-aloud attempts
 * and the evidence it gave. The clips are removed from the store by the caller (sessionClipsPrefix).
 */
export async function deleteSession(userId: string, id: string): Promise<boolean> {
  return getDb().transaction(async (tx) => {
    const gone = await tx.delete(t.sessions).where(ownSession(userId, id)).returning({ id: t.sessions.id });
    if (!gone.length) return false;
    await tx.delete(t.lessonProgress).where(and(eq(t.lessonProgress.userId, userId), eq(t.lessonProgress.sessionId, id)));
    await tx.delete(t.momentPractice).where(and(eq(t.momentPractice.userId, userId), eq(t.momentPractice.sessionId, id)));
    await tx.delete(t.drills).where(and(eq(t.drills.userId, userId), eq(t.drills.sessionId, id)));
    await tx.delete(t.observations).where(and(eq(t.observations.userId, userId), eq(t.observations.sessionId, id)));
    return true;
  });
}

export async function listSessions(userId: string, limit = 100): Promise<SessionRecord[]> {
  const rows = await getDb().select().from(t.sessions).where(eq(t.sessions.userId, userId)).orderBy(desc(t.sessions.createdAt)).limit(limit);
  return rows.map(toRecord);
}

// --- Lessons and practice -------------------------------------------------------------------------

export type LessonStatus = "todo" | "done";

export async function setLessonStatus(userId: string, sessionId: string, lessonIndex: number, status: LessonStatus) {
  const updatedAt = now();
  await getDb()
    .insert(t.lessonProgress)
    .values({ userId, sessionId, lessonIndex, status, updatedAt })
    .onConflictDoUpdate({ target: [t.lessonProgress.userId, t.lessonProgress.sessionId, t.lessonProgress.lessonIndex], set: { status, updatedAt } });
}

export async function getLessonStatuses(userId: string): Promise<Map<string, LessonStatus>> {
  const rows = await getDb()
    .select({ sessionId: t.lessonProgress.sessionId, lessonIndex: t.lessonProgress.lessonIndex, status: t.lessonProgress.status })
    .from(t.lessonProgress)
    .where(eq(t.lessonProgress.userId, userId));
  return new Map(rows.map((r) => [`${r.sessionId}:${r.lessonIndex}`, r.status as LessonStatus]));
}

export interface DrillRecord {
  id: string;
  createdAt: string;
  sessionId: string | null;
  lessonIndex: number | null;
  text: string;
  score: number;
}

export async function saveDrill(
  userId: string,
  input: { sessionId: string | null; lessonIndex: number | null; text: string; score: number; result: unknown },
): Promise<string> {
  const id = crypto.randomUUID();
  await getDb()
    .insert(t.drills)
    .values({ id, userId, createdAt: now(), sessionId: input.sessionId, lessonIndex: input.lessonIndex, text: input.text, score: input.score, result: input.result ?? null });
  return id;
}

export async function listDrills(userId: string, limit = 500): Promise<DrillRecord[]> {
  const rows = await getDb()
    .select({ id: t.drills.id, createdAt: t.drills.createdAt, sessionId: t.drills.sessionId, lessonIndex: t.drills.lessonIndex, text: t.drills.text, score: t.drills.score })
    .from(t.drills)
    .where(eq(t.drills.userId, userId))
    .orderBy(desc(t.drills.createdAt))
    .limit(limit);
  return rows.map((r) => ({ ...r, createdAt: iso(r.createdAt) }));
}

// --- Voice profile --------------------------------------------------------------------------------

export async function getVoiceProfile(userId: string): Promise<{ embedding: number[]; recordings: number; updatedAt: string } | null> {
  const [row] = await getDb().select().from(t.voiceProfile).where(eq(t.voiceProfile.userId, userId));
  return row ? { embedding: row.embedding, recordings: row.recordings, updatedAt: iso(row.updatedAt) } : null;
}

export async function saveVoiceProfile(userId: string, embedding: number[], recordings: number) {
  const updatedAt = now();
  await getDb()
    .insert(t.voiceProfile)
    .values({ userId, embedding, recordings, updatedAt })
    .onConflictDoUpdate({ target: t.voiceProfile.userId, set: { embedding, recordings, updatedAt } });
}

export async function deleteVoiceProfile(userId: string) {
  await getDb().delete(t.voiceProfile).where(eq(t.voiceProfile.userId, userId));
}

// --- App state ------------------------------------------------------------------------------------

export async function setAppState(userId: string, key: string, value: string) {
  await getDb()
    .insert(t.appState)
    .values({ userId, key, value })
    .onConflictDoUpdate({ target: [t.appState.userId, t.appState.key], set: { value } });
}

/**
 * Sets a value only if it differs from the stored one, in one statement: true for the first caller with that value
 * (e.g. "today" for a once-a-day email), so two workers finishing at once can never both send.
 */
export async function claimAppState(userId: string, key: string, value: string): Promise<boolean> {
  const rows = await getDb()
    .insert(t.appState)
    .values({ userId, key, value })
    .onConflictDoUpdate({ target: [t.appState.userId, t.appState.key], set: { value }, setWhere: sql`${t.appState.value} IS DISTINCT FROM ${value}` })
    .returning({ userId: t.appState.userId });
  return rows.length > 0;
}

/** Everyone with a value under this key: for the worker's rounds, not one user's data. */
export async function listAppState(key: string): Promise<{ userId: string; value: string }[]> {
  return getDb().select({ userId: t.appState.userId, value: t.appState.value }).from(t.appState).where(eq(t.appState.key, key));
}

/** Forgets a value, whatever it is. */
export async function clearAppState(userId: string, key: string) {
  await getDb().delete(t.appState).where(and(eq(t.appState.userId, userId), eq(t.appState.key, key)));
}

/** Forgets a value, only if it is still the one the caller read. */
export async function dropAppState(userId: string, key: string, value: string) {
  await getDb().delete(t.appState).where(and(eq(t.appState.userId, userId), eq(t.appState.key, key), eq(t.appState.value, value)));
}

export async function getAppState(userId: string, key: string): Promise<string | null> {
  const [row] = await getDb()
    .select({ value: t.appState.value })
    .from(t.appState)
    .where(and(eq(t.appState.userId, userId), eq(t.appState.key, key)));
  return row?.value ?? null;
}

// --- Skill evidence ---------------------------------------------------------------------------------

async function rescore(db: Exec, userId: string, sessionId: string) {
  const [row] = await db.select().from(t.sessions).where(ownSession(userId, sessionId));
  await db.delete(t.observations).where(and(eq(t.observations.userId, userId), eq(t.observations.sessionId, sessionId)));
  if (!row || row.status !== "done" || !row.report) return;
  const rec = toRecord(row);
  const values = extractObservations({ id: rec.id, createdAt: rec.createdAt, source: rec.source, topic: rec.topic, report: rec.report! }).map((o) => ({
    userId,
    sessionId: o.sessionId,
    skill: o.skill,
    at: new Date(o.at),
    source: o.source,
    opportunities: o.opportunities,
    errors: o.errors,
    score: o.score,
    weight: o.weight,
    examples: o.examples,
    extractorVersion: EXTRACTOR_VERSION,
  }));
  if (values.length) await db.insert(t.observations).values(values).onConflictDoNothing();
}

/** Re-scores one recording into per-skill evidence, replacing what was stored for it. */
export async function recordObservations(userId: string, sessionId: string) {
  await getDb().transaction((tx) => rescore(tx, userId, sessionId));
}

/**
 * Makes sure every finished recording has evidence from the current rules: fills in recordings that have none and
 * re-scores everything when the rules changed. It only reads stored reports, so it costs nothing.
 */
export async function ensureObservations(userId: string) {
  const db = getDb();
  const s = t.sessions;
  const o = t.observations;
  // Evidence left from recordings that were deleted or failed on a re-run.
  const done = db.select({ id: s.id }).from(s).where(and(eq(s.userId, userId), eq(s.status, "done")));
  await db.delete(o).where(and(eq(o.userId, userId), notInArray(o.sessionId, done)));
  const stale = await db
    .select({ id: s.id })
    .from(s)
    .where(
      and(
        eq(s.userId, userId),
        eq(s.status, "done"),
        isNotNull(s.report),
        notExists(
          db
            .select({ one: sql`1` })
            .from(o)
            .where(and(eq(o.userId, userId), eq(o.sessionId, s.id), eq(o.extractorVersion, EXTRACTOR_VERSION))),
        ),
      ),
    );
  if (!stale.length) return;
  await db.transaction(async (tx) => {
    for (const { id } of stale) await rescore(tx, userId, id);
  });
}

export async function listObservations(userId: string): Promise<Observation[]> {
  await ensureObservations(userId);
  const db = getDb();
  const rows = await db
    .select({ o: t.observations, durationSec: t.sessions.durationSec })
    .from(t.observations)
    .leftJoin(t.sessions, and(eq(t.sessions.id, t.observations.sessionId), eq(t.sessions.userId, userId)))
    .where(eq(t.observations.userId, userId))
    .orderBy(asc(t.observations.at));
  const fromRecordings: Observation[] = rows.map(({ o, durationSec }) => ({
    sessionId: o.sessionId,
    skill: o.skill,
    at: iso(o.at),
    source: o.source as SessionSource,
    opportunities: o.opportunities,
    errors: o.errors,
    score: o.score,
    weight: o.weight,
    examples: o.examples as Observation["examples"],
    ...(durationSec ? { seconds: durationSec } : {}),
  }));
  // Kept chapter tries: one "chapter" source per chapter, so a chapter never counts as a recording.
  const kept = await listKeptChapterAttempts(userId);
  const fromChapters: Observation[] = kept
    .filter((a) => a.opportunities !== null || a.score !== null)
    .map((a) => ({
      sessionId: `chapter:${a.chapterId}`,
      skill: a.skill,
      at: a.at,
      source: "chapter",
      opportunities: a.opportunities,
      errors: a.errors,
      score: a.score,
      weight: Math.round(Math.min(1, a.seconds / 30) * CHAPTER_EVIDENCE_FACTOR * 1000) / 1000,
      examples: [],
    }));
  // A kept free answer's analysis also counts for the other skills it shows (grammar, words, sounds...), at the same
  // half weight. Re-extracted on every read, like recordings, so rule changes apply to it too.
  const fromAnswers: Observation[] = kept.flatMap((a) =>
    a.report
      ? extractObservations({ id: `chapter:${a.chapterId}`, createdAt: a.at, source: "practice", topic: null, report: a.report })
          .filter((o) => o.skill !== a.skill)
          .map((o) => ({ ...o, source: "chapter" as const, weight: Math.round((o.weight / PRACTICE_FACTOR) * CHAPTER_EVIDENCE_FACTOR * 1000) / 1000 }))
      : [],
  );
  // Read-aloud retries (lessons, moments, sound practice) count for the sounds in them, as practice evidence.
  const drillRows = await db.select({ id: t.drills.id, createdAt: t.drills.createdAt, result: t.drills.result }).from(t.drills).where(eq(t.drills.userId, userId));
  type Word = { word: string; errorType?: string; phonemes?: { phoneme: string; accuracy: number }[] };
  const fromDrills: Observation[] = drillRows.flatMap((d) => {
    const words = (d.result as { words?: Word[] } | null)?.words;
    if (!Array.isArray(words)) return [];
    const said = words.filter((w) => w.errorType !== "Omission" && w.errorType !== "Insertion");
    const weight = Math.round(Math.min(1, said.length / 20) * CHAPTER_EVIDENCE_FACTOR * 1000) / 1000;
    if (!weight) return [];
    return soundTallies(said).map((tally) => ({
      sessionId: `drill:${d.id}`,
      skill: tally.skill,
      at: iso(d.createdAt),
      source: "chapter" as const,
      opportunities: tally.n,
      errors: tally.bad,
      score: null,
      weight,
      examples: [],
    }));
  });
  return [...fromRecordings, ...fromChapters, ...fromAnswers, ...fromDrills].sort((a, b) => a.at.localeCompare(b.at));
}

// --- Path ------------------------------------------------------------------------------------------

export async function latestPlan(userId: string): Promise<Plan | null> {
  const [row] = await getDb().select({ plan: t.plans.plan }).from(t.plans).where(eq(t.plans.userId, userId)).orderBy(desc(t.plans.version)).limit(1);
  return (row?.plan as Plan | undefined) ?? null;
}

/**
 * Saves a new path version. Two requests can build the same version at once (a page reads the path in parallel);
 * the first one wins and the other gets the stored plan back, so everyone sees the same path.
 */
export async function savePlan(userId: string, plan: Plan): Promise<Plan> {
  const saved = await getDb()
    .insert(t.plans)
    .values({ userId, version: plan.version, createdAt: new Date(plan.createdAt), plan })
    .onConflictDoNothing()
    .returning({ version: t.plans.version });
  return saved.length ? plan : ((await latestPlan(userId)) ?? plan);
}

export interface StepProgressRow {
  chapterId: string;
  stepIndex: number;
  status: "done";
  result: unknown;
  updatedAt: string;
}

export async function listStepProgress(userId: string, chapterId?: string): Promise<StepProgressRow[]> {
  const rows = await getDb()
    .select()
    .from(t.stepProgress)
    .where(and(eq(t.stepProgress.userId, userId), chapterId === undefined ? undefined : eq(t.stepProgress.chapterId, chapterId)));
  return rows.map((r) => ({ chapterId: r.chapterId, stepIndex: r.stepIndex, status: "done", result: r.result ?? null, updatedAt: iso(r.updatedAt) }));
}

export async function saveStepProgress(userId: string, chapterId: string, stepIndex: number, result: unknown) {
  const updatedAt = now();
  await getDb()
    .insert(t.stepProgress)
    .values({ userId, chapterId, stepIndex, status: "done", result: result ?? null, updatedAt })
    .onConflictDoUpdate({
      target: [t.stepProgress.userId, t.stepProgress.chapterId, t.stepProgress.stepIndex],
      set: { result: result ?? null, updatedAt },
    });
}

// --- Moments practised ------------------------------------------------------------------------------

export async function markMomentPractised(userId: string, sessionId: string, momentIndex: number) {
  await getDb().insert(t.momentPractice).values({ userId, sessionId, momentIndex, at: now() }).onConflictDoNothing();
}

/** "sessionId:index" for every moment practised on its own. */
export async function listPractisedMoments(userId: string): Promise<Set<string>> {
  const rows = await getDb()
    .select({ sessionId: t.momentPractice.sessionId, momentIndex: t.momentPractice.momentIndex })
    .from(t.momentPractice)
    .where(eq(t.momentPractice.userId, userId));
  return new Set(rows.map((r) => `${r.sessionId}:${r.momentIndex}`));
}

// --- Chapter attempts --------------------------------------------------------------------------------

export interface ChapterAttemptRow {
  id: string;
  chapterId: string;
  stepIndex: number;
  skill: string;
  at: string;
  ok: boolean;
  kept: boolean;
  seconds: number;
  opportunities: number | null;
  errors: number | null;
  score: number | null;
  result: unknown;
  speech?: unknown;
  report?: SessionReport | null;
}

const toAttempt = (r: typeof t.chapterAttempts.$inferSelect): ChapterAttemptRow => ({
  id: r.id,
  chapterId: r.chapterId,
  stepIndex: r.stepIndex,
  skill: r.skill,
  at: iso(r.at),
  ok: r.ok,
  kept: r.kept,
  seconds: r.seconds,
  opportunities: r.opportunities,
  errors: r.errors,
  score: r.score,
  result: r.result,
  speech: r.speech ?? null,
  report: (r.report as SessionReport | null) ?? null,
});

const ownAttempt = (userId: string, id: string) => and(eq(t.chapterAttempts.userId, userId), eq(t.chapterAttempts.id, id));

export async function insertChapterAttempt(userId: string, a: Omit<ChapterAttemptRow, "id" | "at" | "kept" | "report">): Promise<string> {
  const id = crypto.randomUUID();
  await getDb()
    .insert(t.chapterAttempts)
    .values({
      id,
      userId,
      chapterId: a.chapterId,
      stepIndex: a.stepIndex,
      skill: a.skill,
      at: now(),
      ok: a.ok,
      kept: false,
      seconds: a.seconds,
      opportunities: a.opportunities,
      errors: a.errors,
      score: a.score,
      result: a.result ?? null,
      speech: a.speech ?? null,
    });
  return id;
}

export async function setChapterAttemptReport(userId: string, id: string, report: SessionReport) {
  await getDb().update(t.chapterAttempts).set({ report }).where(ownAttempt(userId, id));
}

export async function getChapterAttempt(userId: string, id: string): Promise<ChapterAttemptRow | null> {
  const [row] = await getDb().select().from(t.chapterAttempts).where(ownAttempt(userId, id));
  return row ? toAttempt(row) : null;
}

/** Marks the attempt the user moved on with; any earlier kept attempt at the same step is replaced. */
export async function keepChapterAttempt(userId: string, id: string) {
  await getDb().transaction(async (tx) => {
    const [a] = await tx.select().from(t.chapterAttempts).where(ownAttempt(userId, id));
    if (!a) return;
    await tx
      .update(t.chapterAttempts)
      .set({ kept: false })
      .where(and(eq(t.chapterAttempts.userId, userId), eq(t.chapterAttempts.chapterId, a.chapterId), eq(t.chapterAttempts.stepIndex, a.stepIndex)));
    await tx.update(t.chapterAttempts).set({ kept: true }).where(ownAttempt(userId, id));
  });
}

export async function listKeptChapterAttempts(userId: string): Promise<ChapterAttemptRow[]> {
  const rows = await getDb()
    .select()
    .from(t.chapterAttempts)
    .where(and(eq(t.chapterAttempts.userId, userId), eq(t.chapterAttempts.kept, true)))
    .orderBy(asc(t.chapterAttempts.at));
  return rows.map(toAttempt);
}

export async function getChapterContentRow<T>(userId: string, chapterId: string): Promise<T | null> {
  const [row] = await getDb()
    .select({ content: t.chapterContent.content })
    .from(t.chapterContent)
    .where(and(eq(t.chapterContent.userId, userId), eq(t.chapterContent.chapterId, chapterId)));
  return (row?.content as T | undefined) ?? null;
}

export async function saveChapterContentRow(userId: string, chapterId: string, content: unknown) {
  const createdAt = now();
  await getDb()
    .insert(t.chapterContent)
    .values({ userId, chapterId, createdAt, content })
    .onConflictDoUpdate({ target: [t.chapterContent.userId, t.chapterContent.chapterId], set: { content, createdAt } });
}

// --- Spending ---------------------------------------------------------------------------------------

export interface UsageEvent {
  at: string;
  activity: string;
  service: string;
  purpose: string | null;
  units: Record<string, number>;
  cost: number;
  sessionId: string | null;
}

/** userId is null for paid calls made outside anyone's request (none today, but jobs may add some). */
export async function insertUsageEvent(userId: string | null, e: UsageEvent) {
  await getDb()
    .insert(t.usageEvents)
    .values({ userId, at: new Date(e.at), activity: e.activity, service: e.service, purpose: e.purpose, units: e.units, cost: e.cost, sessionId: e.sessionId });
}

export async function listUsageEvents(userId: string, since?: string): Promise<UsageEvent[]> {
  const rows = await getDb()
    .select()
    .from(t.usageEvents)
    .where(and(eq(t.usageEvents.userId, userId), since ? gte(t.usageEvents.at, new Date(since)) : undefined))
    .orderBy(desc(t.usageEvents.at));
  return rows.map((r) => ({ at: iso(r.at), activity: r.activity, service: r.service, purpose: r.purpose, units: r.units, cost: r.cost, sessionId: r.sessionId }));
}

// --- Accounts ---------------------------------------------------------------------------------------
// Better Auth reads and writes user, auth_session, auth_account and auth_verification through its own adapter
// (src/lib/accounts/auth.ts). The functions here are Talk's own additions around it.

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  isAnonymous: boolean;
}

export async function getUser(userId: string): Promise<UserSummary | null> {
  const [row] = await getDb()
    .select({ id: t.user.id, name: t.user.name, email: t.user.email, emailVerified: t.user.emailVerified, isAnonymous: t.user.isAnonymous })
    .from(t.user)
    .where(eq(t.user.id, userId));
  return row ?? null;
}

/** The id of the account with this email, for logging who a failed sign-in was aimed at. */
export async function findUserIdByEmail(email: string): Promise<string | null> {
  const [row] = await getDb()
    .select({ id: t.user.id })
    .from(t.user)
    .where(eq(t.user.email, email.trim().toLowerCase()));
  return row?.id ?? null;
}

/**
 * Marks an account as a test account (release proof, load tests), so the admin dashboard leaves it out of its numbers.
 * Nothing else changes: the account works as before.
 */
export async function markTestUser(userId: string): Promise<void> {
  await getDb().update(t.user).set({ isTest: true }).where(eq(t.user.id, userId));
}

/**
 * Moves everything one user owns to another, in one transaction: a guest's data into the account they just made, or
 * the built-in user's data into the owner's real account. Rows that can't clash (recordings and everything keyed by
 * a recording, attempts, spending, keys) move as they are. Where both users have the same row (a setting, a voice, a
 * chapter's content or step), the receiving account's row wins and the other is left behind with the old user. The
 * path's versions move only when the account has no path yet; otherwise the next recording rebuilds it from both.
 * Audio in the store moves separately (moveUserAudio). Returns how many rows moved.
 */
export async function moveUserData(fromUserId: string, toUserId: string): Promise<number> {
  if (fromUserId === toUserId) return 0;
  return getDb().transaction(async (tx) => {
    let moved = 0;
    const count = (r: { count: number } | unknown[]) => (Array.isArray(r) ? r.length : r.count);
    // The same upload on both sides: both recordings stay, but only one can keep the upload's key.
    await tx.execute(sql`UPDATE sessions f SET upload_key = NULL WHERE f.user_id = ${fromUserId}
      AND EXISTS (SELECT 1 FROM sessions o WHERE o.user_id = ${toUserId} AND o.upload_key = f.upload_key)`);
    for (const table of [t.sessions, t.drills, t.chapterAttempts, t.usageEvents, t.desktopKeys, t.signInEvents, t.lessonProgress, t.observations, t.momentPractice, t.speechUsage, t.minuteCredits, t.analysisJobs, t.pushSubscriptions]) {
      moved += count(await tx.update(table).set({ userId: toUserId }).where(eq(table.userId, fromUserId)));
    }
    // Same row on both sides: keep the account's.
    moved += count(
      await tx.execute(sql`UPDATE app_state f SET user_id = ${toUserId} WHERE f.user_id = ${fromUserId}
        AND NOT EXISTS (SELECT 1 FROM app_state o WHERE o.user_id = ${toUserId} AND o.key = f.key)`),
    );
    moved += count(
      await tx.execute(sql`UPDATE voice_profile SET user_id = ${toUserId} WHERE user_id = ${fromUserId}
        AND NOT EXISTS (SELECT 1 FROM voice_profile WHERE user_id = ${toUserId})`),
    );
    moved += count(
      await tx.execute(sql`UPDATE chapter_content f SET user_id = ${toUserId} WHERE f.user_id = ${fromUserId}
        AND NOT EXISTS (SELECT 1 FROM chapter_content o WHERE o.user_id = ${toUserId} AND o.chapter_id = f.chapter_id)`),
    );
    moved += count(
      await tx.execute(sql`UPDATE step_progress f SET user_id = ${toUserId} WHERE f.user_id = ${fromUserId}
        AND NOT EXISTS (SELECT 1 FROM step_progress o WHERE o.user_id = ${toUserId} AND o.chapter_id = f.chapter_id AND o.step_index = f.step_index)`),
    );
    moved += count(
      await tx.execute(sql`UPDATE consents f SET user_id = ${toUserId} WHERE f.user_id = ${fromUserId}
        AND NOT EXISTS (SELECT 1 FROM consents o WHERE o.user_id = ${toUserId} AND o.kind = f.kind AND o.policy_version = f.policy_version)`),
    );
    moved += count(
      await tx.execute(sql`UPDATE practice_log f SET user_id = ${toUserId} WHERE f.user_id = ${fromUserId}
        AND NOT EXISTS (SELECT 1 FROM practice_log o WHERE o.user_id = ${toUserId} AND o.ref = f.ref)`),
    );
    moved += count(
      await tx.execute(sql`UPDATE reminders SET user_id = ${toUserId} WHERE user_id = ${fromUserId}
        AND NOT EXISTS (SELECT 1 FROM reminders WHERE user_id = ${toUserId})`),
    );
    moved += count(
      await tx.execute(sql`UPDATE plans SET user_id = ${toUserId} WHERE user_id = ${fromUserId}
        AND NOT EXISTS (SELECT 1 FROM plans WHERE user_id = ${toUserId})`),
    );
    // Where they came from belongs to the account they made, not to an account they already had.
    moved += count(
      await tx.execute(sql`UPDATE signup_sources SET user_id = ${toUserId} WHERE user_id = ${fromUserId}
        AND NOT EXISTS (SELECT 1 FROM signup_sources WHERE user_id = ${toUserId})
        AND (SELECT created_at FROM "user" WHERE id = ${toUserId}) >= (SELECT created_at FROM "user" WHERE id = ${fromUserId})`),
    );
    moved += count(
      await tx.execute(sql`UPDATE reopen_notes SET user_id = ${toUserId} WHERE user_id = ${fromUserId}
        AND NOT EXISTS (SELECT 1 FROM reopen_notes WHERE user_id = ${toUserId})`),
    );
    // A test guest makes a test account.
    await tx.execute(sql`UPDATE "user" SET is_test = true WHERE id = ${toUserId} AND EXISTS (SELECT 1 FROM "user" WHERE id = ${fromUserId} AND is_test)`);
    return moved;
  });
}

/** Notes which labelled link a new person came through (src/lib/signup-source.ts). The first one stays. */
export async function saveSignupSource(userId: string, s: { source: string; medium: string | null; campaign: string | null; content: string | null }) {
  await getDb().insert(t.signupSources).values({ userId, ...s }).onConflictDoNothing();
}

/** The link they came through, or null. */
export async function getSignupSource(userId: string) {
  const [row] = await getDb()
    .select({ source: t.signupSources.source, medium: t.signupSources.medium, campaign: t.signupSources.campaign, content: t.signupSources.content })
    .from(t.signupSources)
    .where(eq(t.signupSources.userId, userId));
  return row ?? null;
}

// --- "Email me when it's open" (src/lib/limits/reopen.ts) ---------------------------------------------

/** One address per person: asking again replaces it. */
export async function putReopenNote(userId: string, email: string) {
  await getDb().insert(t.reopenNotes).values({ userId, email }).onConflictDoUpdate({ target: t.reopenNotes.userId, set: { email } });
}

/** Takes the oldest few off the list, for the worker to send (everyone's, not one person's). */
export async function takeReopenNotes(max: number): Promise<{ userId: string; email: string }[]> {
  const next = getDb().select({ id: t.reopenNotes.userId }).from(t.reopenNotes).orderBy(asc(t.reopenNotes.at)).limit(max).for("update", { skipLocked: true });
  return getDb().delete(t.reopenNotes).where(inArray(t.reopenNotes.userId, next)).returning({ userId: t.reopenNotes.userId, email: t.reopenNotes.email });
}

// --- Guests signing up -------------------------------------------------------------------------------

/**
 * A guest asked for an account by email: remembers which guest it was, so their data can move into the account when
 * the email link is opened, even in another browser (the same browser moves it at once, through Better Auth's
 * anonymous plugin). Kept in Better Auth's verification table, which already holds short-lived tokens; one claim
 * per address, the newest wins, and it lapses with the email link.
 */
export async function saveGuestClaim(email: string, guestUserId: string, expiresAt: Date) {
  const identifier = `guest-claim:${email.trim().toLowerCase()}`;
  await getDb().transaction(async (tx) => {
    await tx.delete(t.authVerification).where(eq(t.authVerification.identifier, identifier));
    await tx.insert(t.authVerification).values({ id: crypto.randomUUID(), identifier, value: guestUserId, expiresAt });
  });
}

/** The guest waiting for this address, used once: null when none, it lapsed, or that user is no longer a guest. */
export async function takeGuestClaim(email: string, now = new Date()): Promise<string | null> {
  const identifier = `guest-claim:${email.trim().toLowerCase()}`;
  const rows = await getDb().delete(t.authVerification).where(eq(t.authVerification.identifier, identifier)).returning();
  const row = rows.find((r) => r.expiresAt > now);
  if (!row) return null;
  const [guest] = await getDb().select({ id: t.user.id }).from(t.user).where(and(eq(t.user.id, row.value), eq(t.user.isAnonymous, true)));
  return guest?.id ?? null;
}

/** Removes a guest user that has nothing left (after its data moved into an account). */
export async function deleteGuestUser(userId: string) {
  await getDb()
    .delete(t.user)
    .where(and(eq(t.user.id, userId), eq(t.user.isAnonymous, true)));
}

// --- Daily goal -------------------------------------------------------------------------------------

/** Minutes of practice towards the daily goal, from lesson steps and from recorded talks (never meetings). */
export interface PracticeEntry {
  at: string;
  minutes: number;
  kind: "step" | "talk";
}

/** Credits minutes for something the user did. The same `ref` counts once. */
export async function logPractice(userId: string, ref: string, minutes: number, kind: "step") {
  await getDb().insert(t.practiceLog).values({ userId, ref, at: now(), minutes, kind }).onConflictDoNothing();
}

/**
 * Everything that counts towards the daily goal since a moment: lesson steps from the log, and finished talks the
 * user recorded (practice and dictation; meetings feed the path but don't fill the goal, or it would fill itself).
 */
export async function listPractice(userId: string, since: Date): Promise<PracticeEntry[]> {
  const db = getDb();
  const [steps, talks] = await Promise.all([
    db
      .select({ at: t.practiceLog.at, minutes: t.practiceLog.minutes })
      .from(t.practiceLog)
      .where(and(eq(t.practiceLog.userId, userId), gte(t.practiceLog.at, since))),
    db
      .select({ at: t.sessions.createdAt, durationSec: t.sessions.durationSec })
      .from(t.sessions)
      .where(and(eq(t.sessions.userId, userId), gte(t.sessions.createdAt, since), eq(t.sessions.status, "done"), inArray(t.sessions.source, ["practice", "dictation"]))),
  ]);
  return [
    ...steps.map((r) => ({ at: iso(r.at), minutes: r.minutes, kind: "step" as const })),
    ...talks.map((r) => ({ at: iso(r.at), minutes: (r.durationSec ?? 0) / 60, kind: "talk" as const })),
  ];
}

/**
 * True for someone who has recordings, all of them calls or dictation, and never did a lesson step or a talk on the
 * site. Calls don't fill the daily goal, so its minutes mean nothing to them.
 */
export async function onlyRecordsOutside(userId: string): Promise<boolean> {
  const db = getDb();
  const [sources, steps] = await Promise.all([
    db.selectDistinct({ source: t.sessions.source }).from(t.sessions).where(eq(t.sessions.userId, userId)),
    db.select({ ref: t.practiceLog.ref }).from(t.practiceLog).where(eq(t.practiceLog.userId, userId)).limit(1),
  ]);
  return sources.length > 0 && steps.length === 0 && sources.every((s) => s.source !== "practice");
}

// --- Desktop app keys -------------------------------------------------------------------------------

export interface DesktopKey {
  id: string;
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export async function insertDesktopKey(userId: string, k: { id: string; label: string; tokenHash: string }) {
  await getDb().insert(t.desktopKeys).values({ userId, id: k.id, label: k.label, tokenHash: k.tokenHash });
}

export async function listDesktopKeys(userId: string): Promise<DesktopKey[]> {
  const rows = await getDb().select().from(t.desktopKeys).where(eq(t.desktopKeys.userId, userId)).orderBy(asc(t.desktopKeys.createdAt));
  return rows.map((r) => ({ id: r.id, label: r.label, createdAt: iso(r.createdAt), lastUsedAt: r.lastUsedAt ? iso(r.lastUsedAt) : null }));
}

/** Disconnects a computer: its key stops working, and so does the session of the app's own window (desktop-session.ts). */
export async function deleteDesktopKey(userId: string, id: string) {
  await getDb().transaction(async (tx) => {
    const gone = await tx
      .delete(t.desktopKeys)
      .where(and(eq(t.desktopKeys.userId, userId), eq(t.desktopKeys.id, id)))
      .returning({ id: t.desktopKeys.id });
    if (!gone.length) return;
    const mark = desktopSessionMark(id);
    await tx.delete(t.authSession).where(and(eq(t.authSession.userId, userId), sql`right(${t.authSession.userAgent}, ${mark.length}::int) = ${mark}`));
  });
}

/** Ends the user agent of a session made for a desktop key, so disconnecting the computer finds and ends it. */
export const desktopSessionMark = (keyId: string) => ` TalkDesktop/${keyId}`;

/**
 * Who a desktop key belongs to, by the key's hash. This is the one lookup that starts without a user id: it is how
 * the request learns it. Notes when the key was last used (at most once a minute).
 */
export async function userForDesktopKey(tokenHash: string): Promise<{ userId: string; keyId: string } | null> {
  const [row] = await getDb()
    .select({ id: t.desktopKeys.id, userId: t.desktopKeys.userId, lastUsedAt: t.desktopKeys.lastUsedAt })
    .from(t.desktopKeys)
    .where(eq(t.desktopKeys.tokenHash, tokenHash));
  if (!row) return null;
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    await getDb().update(t.desktopKeys).set({ lastUsedAt: now() }).where(eq(t.desktopKeys.id, row.id));
  }
  return { userId: row.userId, keyId: row.id };
}

// --- One-time codes (the desktop app's sign-in) -----------------------------------------------------
// Kept in Better Auth's verification table, under identifiers Better Auth never uses ("desktop:<hash of the code>").

export async function saveOneTimeCode(identifier: string, userId: string, expiresAt: Date) {
  const db = getDb();
  await db.delete(t.authVerification).where(and(sql`${t.authVerification.identifier} LIKE 'desktop:%'`, sql`${t.authVerification.expiresAt} < now()`));
  await db.insert(t.authVerification).values({ id: crypto.randomUUID(), identifier, value: userId, expiresAt });
}

/** The user a one-time code was made for, or null when unknown or expired. The code is used up either way. */
export async function takeOneTimeCode(identifier: string): Promise<string | null> {
  const [row] = await getDb().delete(t.authVerification).where(eq(t.authVerification.identifier, identifier)).returning();
  if (!row || row.expiresAt.getTime() < Date.now()) return null;
  return row.value;
}

// --- Sign-in attempts -------------------------------------------------------------------------------

export interface SignInEvent {
  userId: string | null;
  method: string;
  outcome: string;
  ip: string | null;
}

/** Records one attempt and prunes attempts older than `keepDays` (the policy's log retention). */
export async function logSignIn(e: SignInEvent, keepDays: number) {
  const db = getDb();
  await db.insert(t.signInEvents).values({ userId: e.userId, method: e.method, outcome: e.outcome, ip: e.ip });
  if (Math.random() < 0.05) await db.delete(t.signInEvents).where(sql`${t.signInEvents.at} < now() - make_interval(days => ${keepDays})`);
}

export async function listSignIns(userId: string, limit = 50) {
  const rows = await getDb().select().from(t.signInEvents).where(eq(t.signInEvents.userId, userId)).orderBy(desc(t.signInEvents.at)).limit(limit);
  return rows.map((r) => ({ at: iso(r.at), method: r.method, outcome: r.outcome, ip: r.ip }));
}

// --- Consent ----------------------------------------------------------------------------------------

export type ConsentKind = "recording";

/** The person's latest agreement of this kind (any policy version), or null. */
export async function getConsent(userId: string, kind: ConsentKind): Promise<{ policyVersion: string; agreedAt: string } | null> {
  const [row] = await getDb()
    .select()
    .from(t.consents)
    .where(and(eq(t.consents.userId, userId), eq(t.consents.kind, kind)))
    .orderBy(desc(t.consents.agreedAt))
    .limit(1);
  return row ? { policyVersion: row.policyVersion, agreedAt: iso(row.agreedAt) } : null;
}

/** True when the person agreed to this version of the policy. */
export async function hasConsent(userId: string, kind: ConsentKind, policyVersion: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ v: t.consents.policyVersion })
    .from(t.consents)
    .where(and(eq(t.consents.userId, userId), eq(t.consents.kind, kind), eq(t.consents.policyVersion, policyVersion)));
  return Boolean(row);
}

/** Saves an agreement with today's date. Agreeing twice to the same version keeps the first date. */
export async function recordConsent(userId: string, kind: ConsentKind, policyVersion: string) {
  await getDb().insert(t.consents).values({ userId, kind, policyVersion, agreedAt: now() }).onConflictDoNothing();
}

/** Withdraws: every agreement of this kind is removed, so the person is asked again before the next recording. */
export async function withdrawConsent(userId: string, kind: ConsentKind) {
  await getDb().delete(t.consents).where(and(eq(t.consents.userId, userId), eq(t.consents.kind, kind)));
}

// --- Download my data and delete my account ---------------------------------------------------------

/**
 * Everything Talk holds about one person, as plain data for "Download my data". Audio comes separately from the
 * store (listUserAudio). Hashes (desktop keys, password) and other people's ids are left out.
 */
export async function exportUserData(userId: string) {
  const db = getDb();
  const own = (table: { userId: Parameters<typeof eq>[0] }) => eq(table.userId, userId);
  const [account] = await db
    .select({ id: t.user.id, name: t.user.name, email: t.user.email, emailVerified: t.user.emailVerified, isGuest: t.user.isAnonymous, createdAt: t.user.createdAt })
    .from(t.user)
    .where(eq(t.user.id, userId));
  const signInMethods = await db.select({ method: t.authAccount.providerId, since: t.authAccount.createdAt }).from(t.authAccount).where(own(t.authAccount));
  const recordings = await db.select().from(t.sessions).where(own(t.sessions)).orderBy(asc(t.sessions.createdAt));
  const voice = await db.select({ recordings: t.voiceProfile.recordings, updatedAt: t.voiceProfile.updatedAt, embedding: t.voiceProfile.embedding }).from(t.voiceProfile).where(own(t.voiceProfile));
  const keys = await db.select({ label: t.desktopKeys.label, createdAt: t.desktopKeys.createdAt, lastUsedAt: t.desktopKeys.lastUsedAt }).from(t.desktopKeys).where(own(t.desktopKeys));
  const usage = await db
    .select({ at: t.usageEvents.at, activity: t.usageEvents.activity, service: t.usageEvents.service, units: t.usageEvents.units, sessionId: t.usageEvents.sessionId })
    .from(t.usageEvents)
    .where(own(t.usageEvents))
    .orderBy(asc(t.usageEvents.at));
  const signIns = await db.select({ at: t.signInEvents.at, method: t.signInEvents.method, outcome: t.signInEvents.outcome, ip: t.signInEvents.ip }).from(t.signInEvents).where(own(t.signInEvents));
  const strip = <R extends object>(rows: R[], drop: string[] = ["userId"]) =>
    rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !drop.includes(k))));
  return {
    account: account ?? null,
    signInMethods,
    cameFrom: strip(await db.select().from(t.signupSources).where(own(t.signupSources))),
    waitingForFreeMinutes: strip(await db.select().from(t.reopenNotes).where(own(t.reopenNotes))),
    consents: strip(await db.select().from(t.consents).where(own(t.consents))),
    settings: strip(await db.select().from(t.appState).where(own(t.appState))),
    recordings: strip(recordings, ["userId", "pending", "uploadKey"]),
    practiceAttempts: strip(await db.select().from(t.drills).where(own(t.drills))),
    chapterAttempts: strip(await db.select().from(t.chapterAttempts).where(own(t.chapterAttempts))),
    chapterSteps: strip(await db.select().from(t.stepProgress).where(own(t.stepProgress))),
    chapterExercises: strip(await db.select().from(t.chapterContent).where(own(t.chapterContent))),
    lessons: strip(await db.select().from(t.lessonProgress).where(own(t.lessonProgress))),
    momentsPractised: strip(await db.select().from(t.momentPractice).where(own(t.momentPractice))),
    dailyGoalMinutes: strip(await db.select().from(t.practiceLog).where(own(t.practiceLog))),
    dailyReminder: strip(await db.select().from(t.reminders).where(own(t.reminders)), ["userId", "token"]),
    notificationDevices: await db.select({ since: t.pushSubscriptions.createdAt, service: t.pushSubscriptions.endpoint }).from(t.pushSubscriptions).where(own(t.pushSubscriptions)).then((rows) => rows.map((r) => ({ since: r.since, service: new URL(r.service).host }))),
    evidence: strip(await db.select().from(t.observations).where(own(t.observations))),
    path: strip(await db.select().from(t.plans).where(own(t.plans))),
    voiceFingerprint: voice[0] ?? null,
    desktopComputers: keys,
    usage,
    speakingMinutes: strip(await db.select().from(t.speechUsage).where(own(t.speechUsage))),
    plan: strip(await db.select().from(t.billingPlan).where(own(t.billingPlan))),
    minuteTopUps: strip(await db.select().from(t.minuteCredits).where(own(t.minuteCredits))),
    payments: strip(await db.select().from(t.payments).where(own(t.payments))),
    signIns,
  };
}

/**
 * Deletes the person: their user row, and with it (ON DELETE CASCADE) every row that holds their data, their sign-ins
 * and their desktop keys. Spending records and the sign-in log keep their totals with the user set to null. Audio is
 * deleted separately (deleteUserAudio), before this. Returns false when there was no such user.
 */
export async function deleteUserData(userId: string): Promise<boolean> {
  const rows = await getDb().delete(t.user).where(eq(t.user.id, userId)).returning({ id: t.user.id });
  return rows.length > 0;
}

// --- Clean-up job (src/lib/retention.ts) ------------------------------------------------------------
// The one place that works across everyone's rows: it removes what has passed the policy's limits, for all users.

/** When each of these recordings was made and whether it is kept, for deciding whose clips stay. */
export async function sessionAges(userId: string, ids: string[]): Promise<Map<string, { createdAt: Date; keep: boolean }>> {
  if (!ids.length) return new Map();
  const rows = await getDb()
    .select({ id: t.sessions.id, createdAt: t.sessions.createdAt, keep: t.sessions.keep })
    .from(t.sessions)
    .where(and(eq(t.sessions.userId, userId), inArray(t.sessions.id, ids)));
  return new Map(rows.map((r) => [r.id, { createdAt: r.createdAt, keep: r.keep }]));
}

/**
 * Removes the words of everything recorded before `before` that is not kept: the recordings themselves (transcript,
 * scores, feedback), lessons and moments tied to them, read-aloud attempts, the transcript of chapter takes, quotes in
 * the evidence, and exercises generated before then. Numbers with no words (evidence counts, path, minutes) stay.
 * Returns the recordings removed, so their clips can go too, and counts per kind.
 */
export async function expireWords(before: Date) {
  return getDb().transaction(async (tx) => {
    const gone = await tx
      .delete(t.sessions)
      .where(and(lt(t.sessions.createdAt, before), eq(t.sessions.keep, false)))
      .returning({ userId: t.sessions.userId, id: t.sessions.id });
    const kept = sql`(SELECT 1 FROM sessions s WHERE s.user_id = ${t.lessonProgress.userId} AND s.id = ${t.lessonProgress.sessionId})`;
    const lessons = await tx.delete(t.lessonProgress).where(notExists(kept)).returning({ s: t.lessonProgress.sessionId });
    const keptM = sql`(SELECT 1 FROM sessions s WHERE s.user_id = ${t.momentPractice.userId} AND s.id = ${t.momentPractice.sessionId})`;
    const moments = await tx.delete(t.momentPractice).where(notExists(keptM)).returning({ s: t.momentPractice.sessionId });
    const keptD = sql`(SELECT 1 FROM sessions s WHERE s.user_id = ${t.drills.userId} AND s.id = ${t.drills.sessionId} AND s.keep)`;
    const drills = await tx
      .delete(t.drills)
      .where(and(lt(t.drills.createdAt, before), notExists(keptD)))
      .returning({ id: t.drills.id });
    const takes = await tx
      .update(t.chapterAttempts)
      .set({ speech: null, report: null })
      .where(and(lt(t.chapterAttempts.at, before), sql`(${t.chapterAttempts.speech} IS NOT NULL OR ${t.chapterAttempts.report} IS NOT NULL)`))
      .returning({ id: t.chapterAttempts.id });
    const keptO = sql`(SELECT 1 FROM sessions s WHERE s.user_id = ${t.observations.userId} AND s.id = ${t.observations.sessionId} AND s.keep)`;
    const quotes = await tx
      .update(t.observations)
      .set({ examples: [] })
      .where(and(lt(t.observations.at, before), sql`${t.observations.examples} <> '[]'::jsonb`, notExists(keptO)))
      .returning({ s: t.observations.sessionId });
    const exercises = await tx.delete(t.chapterContent).where(lt(t.chapterContent.createdAt, before)).returning({ c: t.chapterContent.chapterId });
    // Finished analysis jobs hold the recording's title and any error: they go with the words.
    const jobs = await tx.delete(t.analysisJobs).where(lt(t.analysisJobs.finishedAt, before)).returning({ id: t.analysisJobs.id });
    return {
      sessions: gone,
      counts: { recordings: gone.length, lessons: lessons.length, moments: moments.length, drills: drills.length, takes: takes.length, quotes: quotes.length, exercises: exercises.length, jobs: jobs.length },
    };
  });
}

/** Removes sign-in log rows and expired one-time codes older than the log limit. */
export async function expireLogs(before: Date) {
  const db = getDb();
  const signIns = await db.delete(t.signInEvents).where(lt(t.signInEvents.at, before)).returning({ id: t.signInEvents.id });
  const codes = await db.delete(t.authVerification).where(sql`${t.authVerification.expiresAt} < now()`).returning({ id: t.authVerification.id });
  await db.delete(t.appErrors).where(lt(t.appErrors.at, before));
  return { signIns: signIns.length, codes: codes.length };
}

/**
 * Writes one site error for the admin dashboard. Never throws: logging an error must not cause another. Messages and
 * stacks are cut short, and the path is stored without its query string (which can carry tokens).
 */
export async function recordAppError(e: { method?: string | null; path?: string | null; kind?: string | null; message: string; digest?: string | null; stack?: string | null }) {
  try {
    await getDb()
      .insert(t.appErrors)
      .values({
        method: e.method?.slice(0, 10) ?? null,
        path: e.path ? e.path.split("?")[0].slice(0, 300) : null,
        kind: e.kind?.slice(0, 20) ?? null,
        message: e.message.slice(0, 1000),
        digest: e.digest?.slice(0, 100) ?? null,
        stack: e.stack?.slice(0, 4000) ?? null,
      });
  } catch {
    // The database itself may be the problem; the error is still in the server log.
  }
}

/**
 * Whether the worker's account emails are failing right now (TAL-62): an email in the queue failed (waiting to retry,
 * or given up) within `withinSec`, and none has been sent since it last tried. Reads pg-boss's own job table (the
 * queue named `queue`). Never about one address: it only says whether email works. Not a person's data, so no user id.
 */
export async function emailQueueFailing(queue: string, withinSec: number): Promise<boolean> {
  const rows = (await getDb().execute(sql`
    SELECT
      (SELECT max(coalesce(started_on, created_on)) FROM pgboss.job
        WHERE name = ${queue} AND state IN ('retry', 'failed') AND created_on > now() - make_interval(secs => ${withinSec})) AS failed_at,
      (SELECT max(completed_on) FROM pgboss.job
        WHERE name = ${queue} AND state = 'completed' AND created_on > now() - make_interval(secs => ${withinSec})) AS sent_at`)) as unknown as
    | { rows: { failed_at: Date | string | null; sent_at: Date | string | null }[] }
    | { failed_at: Date | string | null; sent_at: Date | string | null }[];
  const row = Array.isArray(rows) ? rows[0] : rows.rows[0];
  if (!row?.failed_at) return false;
  return !row.sent_at || new Date(row.sent_at).getTime() < new Date(row.failed_at).getTime();
}

/** Runs `fn` only if no other server is running the job of this name right now (a PostgreSQL advisory lock). */
export async function withJobLock<T>(name: string, fn: () => Promise<T>): Promise<T | null> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [row] = (await tx.execute(sql`SELECT pg_try_advisory_xact_lock(hashtext(${name})) AS ok`)) as unknown as { ok: boolean }[];
    if (!row?.ok) return null;
    return fn();
  });
}

// --- Background analysis (see src/lib/jobs/) ---------------------------------------------------------

export type JobKind = "recording" | "upload" | "speaker" | "attempt";
/** "paused": a service Talk needs refuses every request (no credits, a dead key); picked up again later, audio kept. */
export type JobStatus = "queued" | "running" | "retrying" | "paused" | "done" | "failed";
export type AnalysisJobRow = typeof t.analysisJobs.$inferSelect;
export const UNFINISHED: JobStatus[] = ["queued", "running", "retrying", "paused"];
/** In line on the queue (a paused job is not: it waits for the service, not for its turn). */
const IN_LINE: JobStatus[] = ["queued", "running", "retrying"];

const ownJob = (userId: string, id: string) => and(eq(t.analysisJobs.userId, userId), eq(t.analysisJobs.id, id));

/**
 * Records a new job and, in the same transaction, puts it on the queue (`enqueue` gets the transaction), so a job is
 * never recorded without being queued or queued without being recorded. A job for a recording also (re)marks the
 * recording as processing. `uploadKey` marks the recording as made from that upload; if another recording already was,
 * nothing is queued and this throws (the unique index sessions_user_upload).
 */
export async function createAnalysisJob(
  userId: string,
  job: { id: string; kind: JobKind; queue: string; sessionId?: string | null; attemptId?: string | null; input: unknown; audioSec?: number; peaks?: number[] | null; holdSec?: number; uploadKey?: string | null },
  enqueue: (tx: Tx) => Promise<void>,
) {
  // A held job (a call recording, which its owner can still remove) joins the line when its hold ends.
  const queuedAt = new Date(Date.now() + Math.max(0, job.holdSec ?? 0) * 1000);
  await getDb().transaction(async (tx) => {
    await tx.insert(t.analysisJobs).values({
      id: job.id,
      userId,
      kind: job.kind,
      queue: job.queue,
      sessionId: job.sessionId ?? null,
      attemptId: job.attemptId ?? null,
      status: "queued",
      peaks: job.peaks ?? null,
      input: job.input,
      audioSec: job.audioSec ?? 0,
      queuedAt,
    });
    if (job.sessionId) await tx.update(t.sessions).set({ status: "processing", error: null, ...(job.uploadKey ? { uploadKey: job.uploadKey } : {}) }).where(ownSession(userId, job.sessionId));
    await enqueue(tx);
  });
}

export async function getAnalysisJob(userId: string, id: string): Promise<AnalysisJobRow | null> {
  const [row] = await getDb().select().from(t.analysisJobs).where(ownJob(userId, id));
  return row ?? null;
}

/** The newest job for a recording (a recording can have two: the upload, then the analysis after the voice choice). */
export async function latestSessionJob(userId: string, sessionId: string): Promise<AnalysisJobRow | null> {
  const [row] = await getDb()
    .select()
    .from(t.analysisJobs)
    .where(and(eq(t.analysisJobs.userId, userId), eq(t.analysisJobs.sessionId, sessionId)))
    .orderBy(desc(t.analysisJobs.queuedAt))
    .limit(1);
  return row ?? null;
}

export async function startAnalysisJob(userId: string, id: string) {
  await getDb()
    .update(t.analysisJobs)
    .set({ status: "running", stage: null, startedAt: now(), attempts: sql`${t.analysisJobs.attempts} + 1` })
    .where(ownJob(userId, id));
}

/** What the running analysis of a recording is doing now, for the waiting screen. */
export async function setAnalysisStage(userId: string, sessionId: string, stage: string) {
  await getDb()
    .update(t.analysisJobs)
    .set({ stage })
    .where(and(eq(t.analysisJobs.userId, userId), eq(t.analysisJobs.sessionId, sessionId), eq(t.analysisJobs.status, "running")));
}

/** An attempt failed in a way worth trying again; the queue runs it again after a short pause. */
export async function retryAnalysisJob(userId: string, id: string, detail: string) {
  await getDb().update(t.analysisJobs).set({ status: "retrying", stage: null, detail }).where(ownJob(userId, id));
}

/** A service refused the try for a reason only the owner can fix (no credits...): wait, keeping the audio. */
export async function pauseAnalysisJob(userId: string, id: string, detail: string) {
  await getDb().update(t.analysisJobs).set({ status: "paused", stage: null, detail }).where(ownJob(userId, id));
}

/** A paused job goes back in line (its queue entry is sent again by src/lib/jobs/worker.ts). */
export async function requeueAnalysisJob(userId: string, id: string, tx?: Tx) {
  await (tx ?? getDb()).update(t.analysisJobs).set({ status: "queued", stage: null }).where(and(ownJob(userId, id), eq(t.analysisJobs.status, "paused")));
}

/** The job ended. A failed job's recording is marked failed too, with the same learner-readable reason. */
export async function finishAnalysisJob(userId: string, id: string, outcome: { status: "done" } | { status: "failed"; error: string; detail?: string | null }) {
  await getDb().transaction(async (tx) => {
    const [job] = await tx
      .update(t.analysisJobs)
      .set(outcome.status === "done" ? { status: "done", stage: null, finishedAt: now() } : { status: "failed", stage: null, finishedAt: now(), error: outcome.error, detail: outcome.detail ?? null })
      .where(ownJob(userId, id))
      .returning({ sessionId: t.analysisJobs.sessionId });
    if (outcome.status === "failed" && job?.sessionId) {
      await tx
        .update(t.sessions)
        .set({ status: "failed", error: outcome.error })
        .where(and(ownSession(userId, job.sessionId), eq(t.sessions.status, "processing")));
    }
  });
}

// The queue as a whole. These are the only functions here without a user: they return counts, times and ids for
// running the queue and estimating the wait, never anything a person said or recorded.

/** The jobs running and waiting on a queue, oldest first: enough to say where someone is in line and how long it takes. */
export async function queueSnapshot(queue: string) {
  const rows = await getDb()
    .select({ id: t.analysisJobs.id, status: t.analysisJobs.status, audioSec: t.analysisJobs.audioSec, queuedAt: t.analysisJobs.queuedAt, startedAt: t.analysisJobs.startedAt })
    .from(t.analysisJobs)
    .where(and(eq(t.analysisJobs.queue, queue), inArray(t.analysisJobs.status, IN_LINE), lte(t.analysisJobs.queuedAt, new Date())))
    .orderBy(asc(t.analysisJobs.queuedAt));
  return rows;
}

/**
 * Recordings whose analysis hasn't started because they are still held (call recordings wait an hour, so their owner
 * can remove them first): session id -> when checking starts.
 */
export async function heldSessions(userId: string): Promise<Map<string, Date>> {
  const rows = await getDb()
    .select({ sessionId: t.analysisJobs.sessionId, queuedAt: t.analysisJobs.queuedAt })
    .from(t.analysisJobs)
    .where(and(eq(t.analysisJobs.userId, userId), eq(t.analysisJobs.status, "queued"), gt(t.analysisJobs.queuedAt, new Date()), isNotNull(t.analysisJobs.sessionId)));
  return new Map(rows.map((r) => [r.sessionId!, r.queuedAt]));
}

/** A recording's jobs that haven't finished (to call off when the recording is removed). */
export async function unfinishedSessionJobs(userId: string, sessionId: string): Promise<AnalysisJobRow[]> {
  return getDb()
    .select()
    .from(t.analysisJobs)
    .where(and(eq(t.analysisJobs.userId, userId), eq(t.analysisJobs.sessionId, sessionId), inArray(t.analysisJobs.status, UNFINISHED)));
}

/** Forgets a job that never ran (its recording was removed while it waited). */
export async function deleteAnalysisJob(userId: string, id: string) {
  await getDb().delete(t.analysisJobs).where(ownJob(userId, id));
}

/** How long recent jobs on a queue took to run, against how much audio they had. */
export async function recentRunTimes(queue: string, limit = 30): Promise<{ audioSec: number; runSec: number }[]> {
  const rows = await getDb()
    .select({ audioSec: t.analysisJobs.audioSec, startedAt: t.analysisJobs.startedAt, finishedAt: t.analysisJobs.finishedAt })
    .from(t.analysisJobs)
    .where(and(eq(t.analysisJobs.queue, queue), eq(t.analysisJobs.status, "done"), isNotNull(t.analysisJobs.startedAt), isNotNull(t.analysisJobs.finishedAt)))
    .orderBy(desc(t.analysisJobs.finishedAt))
    .limit(limit);
  return rows.map((r) => ({ audioSec: r.audioSec, runSec: (r.finishedAt!.getTime() - r.startedAt!.getTime()) / 1000 }));
}

/**
 * Unfinished jobs queued before `before`, with what pg-boss says about them ("created", "retry", "active",
 * "completed", "cancelled", "failed", or null when pg-boss no longer has the job). Used by the clean-up to settle jobs
 * whose worker died on the last try.
 */
export async function unfinishedJobsWithQueueState(before: Date) {
  const rows = await getDb().execute<{ id: string; user_id: string; session_id: string | null; kind: string; status: string; state: string | null }>(sql`
    SELECT a.id, a.user_id, a.session_id, a.kind, a.status, j.state::text AS state
    FROM analysis_jobs a
    LEFT JOIN pgboss.job j ON j.id::text = a.id
    WHERE a.status IN ('queued', 'running', 'retrying') AND a.queued_at < ${before.toISOString()}::timestamptz`);
  return rows.map((r) => ({ id: r.id, userId: r.user_id, sessionId: r.session_id, kind: r.kind as JobKind, status: r.status as JobStatus, state: r.state }));
}

/** Paused jobs, oldest first: ids, tries and the last try's start, to decide when to try again. */
export async function pausedAnalysisJobs(): Promise<{ id: string; userId: string; queue: string; attempts: number; startedAt: Date | null; audioSec: number }[]> {
  return getDb()
    .select({ id: t.analysisJobs.id, userId: t.analysisJobs.userId, queue: t.analysisJobs.queue, attempts: t.analysisJobs.attempts, startedAt: t.analysisJobs.startedAt, audioSec: t.analysisJobs.audioSec })
    .from(t.analysisJobs)
    .where(eq(t.analysisJobs.status, "paused"))
    .orderBy(asc(t.analysisJobs.queuedAt));
}

/** Recordings still "processing" since before `before` with no unfinished job: left behind by a crash or an old version. */
export async function orphanedProcessingSessions(before: Date): Promise<{ userId: string; id: string }[]> {
  return getDb()
    .select({ userId: t.sessions.userId, id: t.sessions.id })
    .from(t.sessions)
    .where(
      and(
        eq(t.sessions.status, "processing"),
        lt(t.sessions.createdAt, before),
        notExists(
          getDb()
            .select({ one: sql`1` })
            .from(t.analysisJobs)
            .where(and(eq(t.analysisJobs.sessionId, t.sessions.id), eq(t.analysisJobs.userId, t.sessions.userId), inArray(t.analysisJobs.status, UNFINISHED))),
        ),
      ),
    );
}

// --- Plans and limits -------------------------------------------------------------------------------
// See src/lib/limits/. Speaking minutes are stored in seconds.

export interface LimitUser {
  createdAt: Date;
  isAnonymous: boolean;
  email: string;
}

export async function getLimitUser(userId: string): Promise<LimitUser | null> {
  const [row] = await getDb().select({ createdAt: t.user.createdAt, isAnonymous: t.user.isAnonymous, email: t.user.email }).from(t.user).where(eq(t.user.id, userId));
  return row ?? null;
}

export type BillingPlanRow = typeof t.billingPlan.$inferSelect;

export async function getBillingPlan(userId: string): Promise<BillingPlanRow | null> {
  const [row] = await getDb().select().from(t.billingPlan).where(eq(t.billingPlan.userId, userId));
  return row ?? null;
}

/** Sets the person's plan (Stripe's webhook calls this with the billing period). */
export async function setBillingPlan(
  userId: string,
  p: { plan: "free" | "pro"; periodStart: Date | null; periodEnd: Date | null; subscriptionId?: string | null; status?: string | null; cancelAtPeriodEnd?: boolean },
) {
  await getDb()
    .insert(t.billingPlan)
    .values({ userId, ...p, updatedAt: now() })
    .onConflictDoUpdate({ target: t.billingPlan.userId, set: { ...p, updatedAt: now() } });
}

/** Adds bought or given minutes. Returns false when a credit with this ref was already added (a repeated webhook). */
export async function addMinuteCredits(userId: string, c: { seconds: number; source: string; ref: string | null }): Promise<boolean> {
  const rows = await getDb().insert(t.minuteCredits).values({ userId, ...c }).onConflictDoNothing().returning({ id: t.minuteCredits.id });
  return rows.length > 0;
}

/**
 * Takes back the minutes of a refunded top-up: one negative credit per payment (ref "refund:<payment ref>"), set to
 * the share refunded so far, so repeated or growing refunds never take back more than was bought.
 */
export async function setRefundedCredits(userId: string, ref: string, seconds: number) {
  const value = -Math.abs(Math.round(seconds));
  await getDb()
    .insert(t.minuteCredits)
    .values({ userId, seconds: value, source: "refund", ref: `refund:${ref}` })
    .onConflictDoUpdate({ target: t.minuteCredits.ref, set: { seconds: value, at: now() } });
}

// --- Payments (Stripe, TAL-17) ---------------------------------------------------------------------------

export type PaymentRow = typeof t.payments.$inferSelect;
export type BillingCustomerRow = typeof t.billingCustomers.$inferSelect;

export async function getBillingCustomer(userId: string): Promise<BillingCustomerRow | null> {
  const [row] = await getDb().select().from(t.billingCustomers).where(eq(t.billingCustomers.userId, userId));
  return row ?? null;
}

/** Remembers the person's Stripe customer. Returns the one stored, which is the earlier one if two requests raced. */
export async function saveBillingCustomer(userId: string, customerId: string, livemode: boolean): Promise<string> {
  await getDb().insert(t.billingCustomers).values({ userId, customerId, livemode }).onConflictDoNothing({ target: t.billingCustomers.userId });
  return (await getBillingCustomer(userId))!.customerId;
}

/** Whose Stripe customer this is (webhooks only know the customer). Not user-scoped: the customer id is the key. */
export async function userForCustomer(customerId: string): Promise<string | null> {
  const [row] = await getDb().select({ userId: t.billingCustomers.userId }).from(t.billingCustomers).where(eq(t.billingCustomers.customerId, customerId));
  return row?.userId ?? null;
}

/** Forgets a customer that Stripe no longer has (a test-mode customer after switching to live keys). */
export async function forgetBillingCustomer(userId: string, customerId: string) {
  await getDb().delete(t.billingCustomers).where(and(eq(t.billingCustomers.userId, userId), eq(t.billingCustomers.customerId, customerId)));
}

/** Records a payment, or updates it (a failed invoice that was paid later). Refunds are kept as they were. */
export async function savePayment(userId: string, p: Omit<typeof t.payments.$inferInsert, "userId" | "updatedAt" | "refunded">) {
  const { kind, amount, currency, livemode, periodStart, periodEnd } = p;
  await getDb()
    .insert(t.payments)
    .values({ ...p, userId })
    .onConflictDoUpdate({
      target: t.payments.id,
      set: { kind, amount, currency, livemode, periodStart, periodEnd, paymentIntent: sql`coalesce(excluded.payment_intent, ${t.payments.paymentIntent})`, status: sql`case when ${t.payments.refunded} > 0 then ${t.payments.status} else excluded.status end`, updatedAt: now() },
    });
}

/** The payment made with a Stripe PaymentIntent (refunds name only that). Not user-scoped: the intent id is the key. */
export async function paymentByIntent(paymentIntent: string): Promise<PaymentRow | null> {
  const [row] = await getDb().select().from(t.payments).where(eq(t.payments.paymentIntent, paymentIntent));
  return row ?? null;
}

export async function setPaymentRefund(userId: string, id: string, refunded: number) {
  await getDb()
    .update(t.payments)
    .set({ refunded, status: sql`case when ${refunded}::int >= ${t.payments.amount} then 'refunded' when ${refunded}::int > 0 then 'partly-refunded' else ${t.payments.status} end`, updatedAt: now() })
    .where(and(eq(t.payments.userId, userId), eq(t.payments.id, id)));
}

export async function getPayment(userId: string, id: string): Promise<PaymentRow | null> {
  const [row] = await getDb().select().from(t.payments).where(and(eq(t.payments.userId, userId), eq(t.payments.id, id)));
  return row ?? null;
}

export async function listPayments(userId: string, limit = 20): Promise<PaymentRow[]> {
  return getDb().select().from(t.payments).where(eq(t.payments.userId, userId)).orderBy(desc(t.payments.at)).limit(limit);
}

/** Plan minutes used since `start` (not counting the part paid from top-ups), and the top-up minutes left. */
export async function speechTotals(userId: string, start: Date, exec: Exec = getDb()): Promise<{ usedSec: number; creditsSec: number }> {
  const [used] = await exec
    .select({ s: sql<number>`coalesce(sum(${t.speechUsage.seconds} - ${t.speechUsage.fromCredits}), 0)::float8` })
    .from(t.speechUsage)
    .where(and(eq(t.speechUsage.userId, userId), gte(t.speechUsage.at, start)));
  const [bought] = await exec
    .select({ s: sql<number>`coalesce(sum(${t.minuteCredits.seconds}), 0)::float8` })
    .from(t.minuteCredits)
    .where(eq(t.minuteCredits.userId, userId));
  const [spent] = await exec
    .select({ s: sql<number>`coalesce(sum(${t.speechUsage.fromCredits}), 0)::float8` })
    .from(t.speechUsage)
    .where(eq(t.speechUsage.userId, userId));
  return { usedSec: Number(used.s), creditsSec: Math.max(0, Number(bought.s) - Number(spent.s)) };
}

/** Guest minutes used on one network since a time, by all guests together. */
export async function guestNetworkSeconds(network: string, since: Date): Promise<number> {
  const [row] = await getDb()
    .select({ s: sql<number>`coalesce(sum(${t.speechUsage.seconds}), 0)::float8` })
    .from(t.speechUsage)
    .where(and(eq(t.speechUsage.guest, true), eq(t.speechUsage.network, network), gte(t.speechUsage.at, since)));
  return Number(row.s);
}

/** Guest minutes ever used on one phone (the phone apps' hashed device ID), by all guests on it together. */
export async function guestDeviceSeconds(device: string): Promise<number> {
  const [row] = await getDb()
    .select({ s: sql<number>`coalesce(sum(${t.speechUsage.seconds}), 0)::float8` })
    .from(t.speechUsage)
    .where(and(eq(t.speechUsage.guest, true), eq(t.speechUsage.device, device)));
  return Number(row.s);
}

/**
 * Books speaking minutes once (a repeated call for the same recording, drill or try does nothing). Inside one
 * transaction, locked per person: what the plan's minutes for the period don't cover comes from top-up minutes.
 * Returns false when it was already booked.
 */
export async function insertSpeechUsage(
  userId: string,
  u: { kind: string; ref: string; seconds: number; guest: boolean; network: string | null; device?: string | null; periodStart: Date; planSeconds: number },
): Promise<boolean> {
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"speech:" + userId}))`);
    const { usedSec, creditsSec } = await speechTotals(userId, u.periodStart, tx);
    const planLeft = Number.isFinite(u.planSeconds) ? Math.max(0, u.planSeconds - usedSec) : Infinity;
    const fromCredits = Math.min(creditsSec, Math.max(0, u.seconds - planLeft));
    const rows = await tx
      .insert(t.speechUsage)
      .values({ userId, at: now(), kind: u.kind, ref: u.ref, seconds: u.seconds, fromCredits, guest: u.guest, network: u.network, device: u.device ?? null })
      .onConflictDoNothing()
      .returning({ id: t.speechUsage.id });
    return rows.length > 0;
  });
}

/** What one person's paid calls cost since a time (from the usage log). */
export async function spendSince(userId: string, since: Date): Promise<number> {
  const [row] = await getDb()
    .select({ c: sql<number>`coalesce(sum(${t.usageEvents.cost}), 0)::float8` })
    .from(t.usageEvents)
    .where(and(eq(t.usageEvents.userId, userId), gte(t.usageEvents.at, since)));
  return Number(row.c);
}

/**
 * Everyone's spending since a time, split by who it was for: free accounts, guests and the rest (Pro, the owner,
 * calls made for nobody), plus per paid service for the providers' monthly limits.
 */
export async function spendBreakdown(since: Date, unlimitedEmail: string | null): Promise<{ free: number; guest: number; other: number; byService: Record<string, number> }> {
  const rows = await getDb().execute<{ who: string; service: string; cost: number }>(sql`
    select case
             when u.id is null then 'other'
             when u.is_anonymous then 'guest'
             when ${unlimitedEmail}::text is not null and lower(u.email) = ${unlimitedEmail} then 'other'
             when p.plan = 'pro' and p.period_end > now() then 'other'
             else 'free'
           end as who,
           e.service,
           coalesce(sum(e.cost), 0)::float8 as cost
      from usage_events e
      left join "user" u on u.id = e.user_id
      left join billing_plan p on p.user_id = e.user_id
     where e.at >= ${since.toISOString()}::timestamptz
     group by 1, 2`);
  const out = { free: 0, guest: 0, other: 0, byService: {} as Record<string, number> };
  for (const r of rows as unknown as { who: "free" | "guest" | "other"; service: string; cost: number }[]) {
    out[r.who] += Number(r.cost);
    out.byService[r.service] = (out.byService[r.service] ?? 0) + Number(r.cost);
  }
  return out;
}

/** What the owner's own use has cost since a time: the built-in user's and, once signed in, their account's. */
export async function ownerSpendSince(email: string | null, since: Date): Promise<number> {
  const rows = await getDb().execute<{ cost: number }>(sql`
    select coalesce(sum(e.cost), 0)::float8 as cost
      from usage_events e
      join "user" u on u.id = e.user_id
     where e.at >= ${since.toISOString()}::timestamptz
       and (u.id = ${BUILT_IN_USER_ID} or lower(u.email) = ${email}::text)`);
  return Number(rows[0].cost);
}

/** Notes a spending warning once per period and kind. Returns true the first time. */
export async function recordLimitAlert(a: { period: string; kind: string; spent: number; cap: number }): Promise<boolean> {
  const rows = await getDb().insert(t.limitAlerts).values(a).onConflictDoNothing().returning({ kind: t.limitAlerts.kind });
  return rows.length > 0;
}

export async function listLimitAlerts(periods: string[]): Promise<{ period: string; kind: string; at: string; spent: number; cap: number }[]> {
  if (!periods.length) return [];
  const rows = await getDb().select().from(t.limitAlerts).where(inArray(t.limitAlerts.period, periods)).orderBy(asc(t.limitAlerts.at));
  return rows.map((r) => ({ period: r.period, kind: r.kind, at: iso(r.at), spent: r.spent, cap: r.cap }));
}

/** Counts one request against a rate-limit window and returns the count so far (this one included). */
export async function hitRateLimit(key: string, windowStart: Date): Promise<number> {
  const [row] = await getDb()
    .insert(t.rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({ target: [t.rateLimits.key, t.rateLimits.windowStart], set: { count: sql`${t.rateLimits.count} + 1` } })
    .returning({ count: t.rateLimits.count });
  return row.count;
}

/** Drops rate-limit windows that ended before a time. */
export async function pruneRateLimits(before: Date) {
  await getDb().delete(t.rateLimits).where(lt(t.rateLimits.windowStart, before));
}

/** Successful email sign-ups from addresses starting with `ipPrefix` (one network) since a time. */
/** A sign-up still being made (reserveSignUp) counts for this long at most, in case its request never finished. */
const PENDING_SIGNUP = sql`interval '10 minutes'`;

const fromNetwork = (ipPrefix: string, since: Date) =>
  and(
    eq(t.signInEvents.method, "sign-up"),
    or(eq(t.signInEvents.outcome, "ok"), and(eq(t.signInEvents.outcome, "pending"), sql`${t.signInEvents.at} > now() - ${PENDING_SIGNUP}`)),
    gte(t.signInEvents.at, since),
    sql`${t.signInEvents.ip} like ${ipPrefix.replace(/[\\%_]/g, "\\$&") + "%"}`,
  );

/** Accounts made from a network since `since`, counting the ones still being made. */
export async function signUpsFromNetwork(ipPrefix: string, since: Date): Promise<number> {
  const [row] = await getDb().select({ n: sql<number>`count(*)::int` }).from(t.signInEvents).where(fromNetwork(ipPrefix, since));
  return Number(row.n);
}

/**
 * Takes one of a network's sign-ups for the day, if any are left: counts and records a "pending" sign-up in one step,
 * one network at a time (an advisory lock), so a burst of sign-ups can't all see room at the same moment (TAL-65).
 * Returns the pending entry's id, for settleSignIn once the sign-up has finished, or null when the network is full.
 */
export async function reserveSignUp(ipPrefix: string, ip: string, since: Date, limit: number): Promise<number | null> {
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`signup:${ipPrefix}`}))`);
    const [row] = await tx.select({ n: sql<number>`count(*)::int` }).from(t.signInEvents).where(fromNetwork(ipPrefix, since));
    if (Number(row.n) >= limit) return null;
    const [made] = await tx.insert(t.signInEvents).values({ userId: null, method: "sign-up", outcome: "pending", ip }).returning({ id: t.signInEvents.id });
    return made.id;
  });
}

/** The sign-up reserved with reserveSignUp has finished: its entry in the log gets the person and how it went. */
export async function settleSignIn(id: number, e: { userId: string | null; outcome: string }) {
  await getDb()
    .update(t.signInEvents)
    .set({ userId: e.userId, outcome: e.outcome })
    .where(and(eq(t.signInEvents.id, id), eq(t.signInEvents.outcome, "pending")));
}

// --- Daily reminder ---------------------------------------------------------------------------------

export type ReminderChannel = "push" | "email";
export interface ReminderRow {
  enabled: boolean;
  minuteOfDay: number;
  channel: ReminderChannel;
  token: string;
  lastSentDay: string | null;
  lastNoteDay: string | null;
  sent: number;
}

const reminderCols = {
  enabled: t.reminders.enabled,
  minuteOfDay: t.reminders.minuteOfDay,
  channel: t.reminders.channel,
  token: t.reminders.token,
  lastSentDay: t.reminders.lastSentDay,
  lastNoteDay: t.reminders.lastNoteDay,
  sent: t.reminders.sent,
};

export async function getReminder(userId: string): Promise<ReminderRow | null> {
  const [row] = await getDb().select(reminderCols).from(t.reminders).where(eq(t.reminders.userId, userId));
  return row ? { ...row, channel: row.channel as ReminderChannel } : null;
}

/** Turns the reminder on or off, or changes its time or way. The unsubscribe token is made once and kept. */
export async function saveReminder(userId: string, r: { enabled: boolean; minuteOfDay: number; channel: ReminderChannel }, newToken: () => string) {
  await getDb()
    .insert(t.reminders)
    .values({ userId, ...r, token: newToken(), updatedAt: now() })
    .onConflictDoUpdate({ target: t.reminders.userId, set: { ...r, updatedAt: now() } });
}

/**
 * The daily reminder starts on for a new account (owner's decision, 2026-12-19): by email at the default time, unless
 * the learner already chose (a guest's own setting moves in with their data and wins).
 */
export async function reminderOnByDefault(userId: string, minuteOfDay: number, newToken: () => string) {
  await getDb()
    .insert(t.reminders)
    .values({ userId, enabled: true, minuteOfDay, channel: "email", token: newToken(), updatedAt: now() })
    .onConflictDoNothing({ target: t.reminders.userId });
}

/**
 * The learner's unsubscribe token, making a reminder row (switched off) when there is none, so emails that aren't the
 * daily reminder (the feedback note) can carry the same one-step "Stop these emails" link.
 */
export async function reminderToken(userId: string, defaults: { minuteOfDay: number; channel: ReminderChannel }, newToken: () => string): Promise<string> {
  await getDb()
    .insert(t.reminders)
    .values({ userId, enabled: false, ...defaults, token: newToken(), updatedAt: now() })
    .onConflictDoNothing({ target: t.reminders.userId });
  const [row] = await getDb().select({ token: t.reminders.token }).from(t.reminders).where(eq(t.reminders.userId, userId));
  return row.token;
}

/** The reminder's owner, from the secret in an email's unsubscribe link (no sign-in needed to turn it off). */
export async function reminderUserByToken(token: string): Promise<string | null> {
  if (!token || token.length > 100) return null;
  const [row] = await getDb().select({ userId: t.reminders.userId }).from(t.reminders).where(eq(t.reminders.token, token));
  return row?.userId ?? null;
}

/** Everyone with the reminder on, with their time zone and email: the worker picks who is due. Not one user's data. */
export async function remindersOn(): Promise<{ userId: string; minuteOfDay: number; channel: ReminderChannel; lastSentDay: string | null; timeZone: string | null; since: Date }[]> {
  const rows = await getDb()
    .select({ userId: t.reminders.userId, minuteOfDay: t.reminders.minuteOfDay, channel: t.reminders.channel, lastSentDay: t.reminders.lastSentDay, timeZone: t.appState.value, since: t.user.createdAt })
    .from(t.reminders)
    .leftJoin(t.appState, and(eq(t.appState.userId, t.reminders.userId), eq(t.appState.key, "time_zone")))
    .innerJoin(t.user, eq(t.user.id, t.reminders.userId))
    // Email only to addresses that were checked (an unchecked one may not be theirs); notifications need no address.
    .where(and(eq(t.reminders.enabled, true), or(eq(t.reminders.channel, "push"), eq(t.user.emailVerified, true))));
  return rows.map((r) => ({ ...r, channel: r.channel as ReminderChannel }));
}

/**
 * Claims today's reminder (or goal note) for the learner: true only for the first caller on that day, so two runs
 * that overlap can never send two. Claimed before sending: a send that fails is not retried that day.
 */
export async function claimReminderDay(userId: string, day: string, kind: "reminder" | "note"): Promise<boolean> {
  const col = kind === "reminder" ? t.reminders.lastSentDay : t.reminders.lastNoteDay;
  const set = kind === "reminder" ? { lastSentDay: day, sent: sql`${t.reminders.sent} + 1` } : { lastNoteDay: day };
  const rows = await getDb()
    .update(t.reminders)
    .set(set)
    .where(and(eq(t.reminders.userId, userId), eq(t.reminders.enabled, true), sql`${col} IS DISTINCT FROM ${day}`))
    .returning({ userId: t.reminders.userId });
  return rows.length > 0;
}

/** The learner's email when they have a real account (guests have a made-up address and get no email). */
export async function emailOf(userId: string): Promise<string | null> {
  const [row] = await getDb().select({ email: t.user.email, guest: t.user.isAnonymous }).from(t.user).where(eq(t.user.id, userId));
  return row && !row.guest ? row.email : null;
}

export interface PushSubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Saves this browser for notifications. A browser that was another user's moves to this one. */
export async function savePushSubscription(userId: string, s: PushSubscriptionRow) {
  await getDb()
    .insert(t.pushSubscriptions)
    .values({ userId, ...s, createdAt: now() })
    .onConflictDoUpdate({ target: t.pushSubscriptions.endpoint, set: { userId, p256dh: s.p256dh, auth: s.auth } });
}

export async function listPushSubscriptions(userId: string): Promise<PushSubscriptionRow[]> {
  return getDb()
    .select({ endpoint: t.pushSubscriptions.endpoint, p256dh: t.pushSubscriptions.p256dh, auth: t.pushSubscriptions.auth })
    .from(t.pushSubscriptions)
    .where(eq(t.pushSubscriptions.userId, userId));
}

export async function deletePushSubscription(userId: string, endpoint: string) {
  await getDb().delete(t.pushSubscriptions).where(and(eq(t.pushSubscriptions.userId, userId), eq(t.pushSubscriptions.endpoint, endpoint)));
}
