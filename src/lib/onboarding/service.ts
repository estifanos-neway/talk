import "server-only";
import { getAppState, getSession, listDrills, listSessions, getLessonStatuses, setAppState } from "../db";
import { buildProfile } from "../profile";
import { momentsFor, type Moment } from "../moments";
import { momentId, keepGoal, getPreferences } from "../curriculum/service";
import { sayText } from "../curriculum/player";
import type { SessionRecord } from "../types";
import { reasonById, type ReasonId } from "./reasons";
import { isOurFailure } from "../jobs/errors";
import { DEFAULT_GOAL } from "../goal/daily";
import { chosenGoal, setGoal } from "../goal/service";

/**
 * "Getting to know you", the first minutes in Talk (approved screens 19 to 25): why you're here, a relaxed warm-up
 * talk, a polite second ask if Talk needs more, one fix in your own voice, "Nailed it", then your level from
 * everything you said and your path. The same for a guest and for someone who signed up first.
 *
 * What it remembers lives in app_state under one key, so it moves with the rest of a guest's data on sign-up.
 * Nothing here costs money by itself: the warm-up is an ordinary recording (with its limits and consent) and the fix
 * is an ordinary try at a moment's lesson (moment~<recording>~<n>, step 3), which marks that moment practised.
 */

const KEY = "onboarding";

export interface StartState {
  reason: ReasonId | null;
  /** What they typed under "Something else", if anything: offered as the first warm-up topic. */
  own: string | null;
  /** The warm-up recordings, oldest first (one, or two after the second ask). */
  sessions: string[];
  /** The fix was said (clear, or they moved on). */
  fixed: boolean;
  /** They saw their level and went on to the path. */
  done: boolean;
}

const EMPTY: StartState = { reason: null, own: null, sessions: [], fixed: false, done: false };

/** Their own words under "Something else": one line, at most 120 characters. Null when nothing is left. */
export function cleanOwn(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const one = text.replace(/\s+/g, " ").trim().slice(0, 120).trim();
  return one || null;
}

export async function getStartState(userId: string): Promise<StartState> {
  const raw = await getAppState(userId, KEY);
  if (!raw) return EMPTY;
  try {
    const v = JSON.parse(raw) as Partial<StartState>;
    return {
      reason: reasonById(v.reason)?.id ?? null,
      own: cleanOwn(v.own),
      sessions: Array.isArray(v.sessions) ? v.sessions.filter((s): s is string => typeof s === "string").slice(-4) : [],
      fixed: Boolean(v.fixed),
      done: Boolean(v.done),
    };
  } catch {
    return EMPTY;
  }
}

async function save(userId: string, state: StartState) {
  await setAppState(userId, KEY, JSON.stringify(state));
}

/**
 * The learner picked why they're here. A reason with a goal keeps it as their first goal (no AI call). "Something
 * else" may come with their own words (kept as a warm-up topic), or without (they chose "I'm not sure yet").
 */
export async function chooseReason(userId: string, id: unknown, own?: unknown): Promise<boolean> {
  const reason = reasonById(id);
  if (!reason) return false;
  const state = await getStartState(userId);
  if (reason.goal && !state.reason) {
    const prefs = await getPreferences(userId);
    if (!prefs.goals.some((g) => g.text === reason.goal!.text)) await keepGoal(userId, reason.goal);
  }
  await save(userId, { ...state, reason: reason.id, own: reason.id === "other" ? cleanOwn(own) : null });
  return true;
}

/** A warm-up recording was sent. Only the learner's own recordings are remembered. */
export async function addWarmUp(userId: string, sessionId: string): Promise<boolean> {
  const session = await getSession(userId, sessionId);
  if (!session) return false;
  const state = await getStartState(userId);
  if (!state.sessions.includes(sessionId)) await save(userId, { ...state, sessions: [...state.sessions, sessionId] });
  return true;
}

export async function markFixed(userId: string) {
  await save(userId, { ...(await getStartState(userId)), fixed: true });
}

export async function markStartDone(userId: string) {
  await save(userId, { ...(await getStartState(userId)), fixed: true, done: true });
}

/**
 * Skip: they left the steps, so Today opens from now on. A new account also gets the usual daily goal, or Today would
 * send them to one more question; they can change it any time. Guests are asked when they make an account, as always.
 */
export async function skipStart(userId: string, guest: boolean) {
  if (!guest && (await chosenGoal(userId)) === null) await setGoal(userId, DEFAULT_GOAL);
  await markStartDone(userId);
}

/** The one thing to fix: the learner's own words, the slip marked, and the better way to say it. */
export interface StartFix {
  /** The lesson it belongs to, for the attempt and step routes. */
  lessonId: string;
  /** The spoken step of that lesson. */
  step: number;
  clip: string | null;
  said: string;
  wrong: string;
  /** What to say: the better sentence. */
  say: string;
  right: string;
  title: string;
  why: string;
}

/** Index of the spoken step in a moment's lesson (curriculum/player.ts momentSteps: hear, spot, fix, say). */
const SAY_STEP = 3;

/**
 * Picks the clearest slip to fix first: a grammar or word slip (short, and easy to hear yourself), whose words are
 * really in the sentence, with a clip of the learner's voice when there is one. Answers to questions come last:
 * a warm-up talk has no question.
 */
export function pickFix(sessionId: string, moments: Moment[], hasClip: (index: number) => boolean): StartFix | null {
  const usable = moments.filter((m) => m.kind !== "answer" && m.choice.wrong && m.said.toLowerCase().includes(m.choice.wrong.toLowerCase()));
  const score = (m: Moment) => (hasClip(m.index) ? 0 : 100) + (m.kind === "grammar" ? 0 : 10) + Math.min(60, m.said.length / 4);
  const best = [...usable].sort((a, b) => score(a) - score(b))[0];
  if (!best) return null;
  return {
    lessonId: momentId(sessionId, best.index),
    step: SAY_STEP,
    clip: hasClip(best.index) ? `/api/sessions/${encodeURIComponent(sessionId)}/clips/${best.index}` : null,
    said: best.said,
    wrong: best.choice.wrong,
    say: sayText(best.better),
    right: best.choice.right,
    title: best.title,
    why: best.why,
  };
}

export type WarmUpStatus =
  | { kind: "none" }
  | { kind: "listening"; sessionId: string }
  /** Talk couldn't judge it (too short, too quiet): ask once more, politely. */
  | { kind: "again"; reason: "short"; message: string }
  /** No slip worth fixing: say so, and offer a harder topic. */
  | { kind: "again"; reason: "clear" }
  /** It failed on our side (a service down): not the learner's try. Ask again, and say whose fault it was. */
  | { kind: "again"; reason: "ours" }
  | { kind: "fix"; fix: StartFix }
  /** Two tries and still nothing to fix (or it couldn't be judged): straight to the level. */
  | { kind: "level" };

/** Where the warm-up stands, from the newest warm-up recording. */
export async function warmUpStatus(userId: string, state: StartState): Promise<WarmUpStatus> {
  const id = state.sessions.at(-1);
  if (!id) return { kind: "none" };
  const session = await getSession(userId, id);
  if (!session) return { kind: "none" };
  if (session.status === "processing" || session.status === "needs_speaker") return { kind: "listening", sessionId: id };
  if (session.status === "failed" && isOurFailure(session.error)) return { kind: "again", reason: "ours" };
  // Only tries Talk could judge count: one that failed on our side was never the learner's turn.
  const judged = (await Promise.all(state.sessions.map((s) => getSession(userId, s)))).filter((s) => s && !(s.status === "failed" && isOurFailure(s.error)));
  const second = judged.length >= 2;
  if (session.status === "failed" || !session.report) {
    if (second) return anyDone(userId, state);
    return { kind: "again", reason: "short", message: session.error ?? "" };
  }
  const fix = fixFrom(session);
  if (fix) return { kind: "fix", fix };
  return second ? { kind: "level" } : { kind: "again", reason: "clear" };
}

/** After a second try that couldn't be judged: the first one may still have something to fix. */
async function anyDone(userId: string, state: StartState): Promise<WarmUpStatus> {
  for (const id of [...state.sessions].reverse()) {
    const s = await getSession(userId, id);
    const fix = s ? fixFrom(s) : null;
    if (fix) return { kind: "fix", fix };
  }
  return { kind: "level" };
}

function fixFrom(session: SessionRecord): StartFix | null {
  if (session.status !== "done" || !session.report) return null;
  const clips = session.report.clips ?? {};
  return pickFix(session.id, momentsFor(session.report), (i) => Boolean(clips[i]));
}

/** The learner's level from everything they said so far (every recording, fixes included in the learner model). */
export async function startLevel(userId: string): Promise<string | null> {
  const [sessions, drills, statuses] = await Promise.all([listSessions(userId), listDrills(userId), getLessonStatuses(userId)]);
  return buildProfile(sessions, drills, statuses).level;
}

/** Whether someone should go through "Getting to know you" before Today: nothing recorded and not finished. */
export async function needsStart(userId: string): Promise<boolean> {
  const state = await getStartState(userId);
  if (state.done) return false;
  const sessions = await listSessions(userId, 5);
  // People who used Talk before onboarding existed (any recording that isn't a warm-up) skip it.
  return !sessions.some((s) => !state.sessions.includes(s.id));
}
