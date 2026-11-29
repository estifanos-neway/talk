import type { Lesson } from "./analysis/coach-schema";
import type { DrillRecord, LessonStatus } from "./db";
import { SKILLS, type SessionRecord, type SessionSource, type SkillName } from "./types";

/**
 * The user's living profile, rebuilt from every recording and practice attempt:
 * level, skills and trends, goals, the lessons to do next, and highlights from recent meetings.
 */

export interface SkillSummary {
  key: SkillName;
  label: string;
  description: string;
  /** Average of the most recent sessions (up to 3), so one off day doesn't swing the score. */
  current: number | null;
  /** Change versus the 3 sessions before that; null until there are enough sessions. */
  change: number | null;
  history: { sessionId: string; date: string; score: number }[];
}

export interface Goal {
  id: string;
  title: string;
  detail: string;
  current: number;
  target: number;
  /** 0-1, from where the user started towards the target. */
  progress: number;
  unit: string;
  /** Lower values are better (e.g. fillers per minute). */
  lowerIsBetter: boolean;
  skill: SkillName;
}

export interface LessonRef {
  sessionId: string;
  index: number;
  lesson: Lesson;
  status: LessonStatus;
  createdAt: string;
  sessionTopic: string | null;
  source: SessionSource;
}

export interface Moment {
  sessionId: string;
  date: string;
  topic: string | null;
  context: string;
  whatYouSaid: string;
  verdict: "answered well" | "partly answered" | "missed the point";
  feedback: string;
  strongerAnswer: string;
}

export interface Profile {
  sessionCount: number;
  meetingCount: number;
  totalSpeakingMinutes: number;
  overall: number | null;
  overallChange: number | null;
  level: string | null;
  streakDays: number;
  practisedThisWeek: number;
  skills: SkillSummary[];
  goals: Goal[];
  lessons: LessonRef[];
  nextLesson: LessonRef | null;
  moments: Moment[];
  recurringWeakSounds: { phoneme: string; sessions: number; averageAccuracy: number; exampleWords: string[] }[];
  drillCount: number;
  recentDrillAverage: number | null;
}

const WINDOW = 3;
const average = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;

/** Builds the profile. `sessions` and `drills` are newest first. */
export function buildProfile(
  sessions: SessionRecord[],
  drills: DrillRecord[] = [],
  lessonStatuses: Map<string, LessonStatus> = new Map(),
  now = new Date(),
): Profile {
  const done = sessions.filter((s) => s.status === "done" && s.report);

  const skills: SkillSummary[] = SKILLS.map(({ key, label, description }) => {
    const history = done
      .filter((s) => typeof s.report!.skills[key] === "number")
      .map((s) => ({ sessionId: s.id, date: s.createdAt, score: s.report!.skills[key] as number }));
    const current = average(history.slice(0, WINDOW).map((h) => h.score));
    const before = average(history.slice(WINDOW, WINDOW * 2).map((h) => h.score));
    return {
      key,
      label,
      description,
      current,
      change: current !== null && before !== null ? current - before : null,
      history: [...history].reverse(), // oldest first, for display over time
    };
  });

  // Overall score per session, to show the overall trend.
  const overallFor = (s: SessionRecord) => average(Object.values(s.report!.skills).filter((v): v is number => typeof v === "number"));
  const overallHistory = done.map(overallFor).filter((v): v is number => v !== null);
  const overall = average(overallHistory.slice(0, WINDOW));
  const overallBefore = average(overallHistory.slice(WINDOW, WINDOW * 2));

  const weakSounds = recurringWeakSounds(done);
  const lessons = collectLessons(done, lessonStatuses);

  return {
    sessionCount: done.length,
    meetingCount: done.filter((s) => s.source === "meeting").length,
    totalSpeakingMinutes: Math.round(done.reduce((sum, s) => sum + s.report!.fluency.speakingTimeSec, 0) / 60),
    overall,
    overallChange: overall !== null && overallBefore !== null ? overall - overallBefore : null,
    level: mostCommon(done.slice(0, WINDOW).map((s) => s.report!.coach.estimatedLevel)),
    streakDays: streak([...done.map((s) => s.createdAt), ...drills.map((d) => d.createdAt)], now),
    practisedThisWeek: countSince([...done.map((s) => s.createdAt), ...drills.map((d) => d.createdAt)], startOfWeek(now)),
    skills,
    goals: buildGoals(done, skills, weakSounds, drills, now),
    lessons,
    nextLesson: lessons.find((l) => l.status === "todo") ?? null,
    moments: collectMoments(done),
    recurringWeakSounds: weakSounds,
    drillCount: drills.length,
    recentDrillAverage: average(drills.slice(0, 10).map((d) => Math.round(d.score))),
  };
}

function mostCommon<T>(xs: T[]): T | null {
  const counts = new Map<T, number>();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  let best: T | null = null;
  let bestCount = 0;
  for (const [x, c] of counts) if (c > bestCount) [best, bestCount] = [x, c]; // ties keep the most recent
  return best;
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Consecutive days with any recording or practice, ending today (or yesterday, so the streak survives until tonight). */
export function streak(dates: string[], now: Date): number {
  const days = new Set(dates.map((d) => dayKey(new Date(d))));
  const cursor = new Date(now);
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  while (days.has(dayKey(cursor))) {
    count++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

function startOfWeek(now: Date): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
  return d;
}

const countSince = (dates: string[], since: Date) => dates.filter((d) => new Date(d) >= since).length;

function recurringWeakSounds(done: SessionRecord[]) {
  const sounds = new Map<string, { sessions: number; total: number; examples: Set<string> }>();
  for (const s of done.slice(0, 10)) {
    for (const p of s.report!.pronunciation.weakPhonemes) {
      const e = sounds.get(p.phoneme) ?? { sessions: 0, total: 0, examples: new Set<string>() };
      e.sessions += 1;
      e.total += p.averageAccuracy;
      for (const w of p.exampleWords) if (e.examples.size < 6) e.examples.add(w);
      sounds.set(p.phoneme, e);
    }
  }
  return [...sounds.entries()]
    .filter(([, e]) => e.sessions >= 2 || done.length === 1)
    .map(([phoneme, e]) => ({ phoneme, sessions: e.sessions, averageAccuracy: Math.round(e.total / e.sessions), exampleWords: [...e.examples] }))
    .sort((a, b) => b.sessions - a.sessions || a.averageAccuracy - b.averageAccuracy)
    .slice(0, 6);
}

const normaliseTitle = (t: string) =>
  t.toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter((w) => w.length > 3).sort().join(" ");

/** Lessons from the most recent sessions, without near-duplicates; open ones first, most important first. */
function collectLessons(done: SessionRecord[], statuses: Map<string, LessonStatus>): LessonRef[] {
  const seen = new Set<string>();
  const out: LessonRef[] = [];
  for (const s of done.slice(0, 8)) {
    s.report!.coach.lessons.forEach((lesson, index) => {
      const key = `${lesson.skill}:${normaliseTitle(lesson.title)}`;
      const status = statuses.get(`${s.id}:${index}`) ?? "todo";
      if (seen.has(key) && status === "todo") return; // an equivalent, newer lesson is already listed
      seen.add(key);
      out.push({ sessionId: s.id, index, lesson, status, createdAt: s.createdAt, sessionTopic: s.topic, source: s.source });
    });
  }
  return out.sort(
    (a, b) =>
      (a.status === b.status ? 0 : a.status === "todo" ? -1 : 1) ||
      PRIORITY_RANK[a.lesson.priority] - PRIORITY_RANK[b.lesson.priority] ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

/** Questions the user didn't fully answer in recent recordings, newest first. */
function collectMoments(done: SessionRecord[]): Moment[] {
  const out: Moment[] = [];
  for (const s of done.slice(0, 10)) {
    for (const m of s.report!.coach.conversationFeedback?.moments ?? []) {
      if (m.verdict === "answered well") continue;
      out.push({ sessionId: s.id, date: s.createdAt, topic: s.topic, ...m });
    }
  }
  return out.slice(0, 6);
}

function progressBetween(start: number, current: number, target: number, lowerIsBetter: boolean): number {
  const total = lowerIsBetter ? start - target : target - start;
  const made = lowerIsBetter ? start - current : current - start;
  if (total <= 0) return (lowerIsBetter ? current <= target : current >= target) ? 1 : 0;
  return Math.max(0, Math.min(1, made / total));
}

function buildGoals(
  done: SessionRecord[],
  skills: SkillSummary[],
  weakSounds: Profile["recurringWeakSounds"],
  drills: DrillRecord[],
  now: Date,
): Goal[] {
  if (!done.length) return [];
  const goals: Goal[] = [];
  const oldest = done[done.length - 1].report!;
  const recent = done.slice(0, WINDOW).map((s) => s.report!);

  // 1. The weakest skill: reach the next 10-point milestone.
  const weakest = skills.filter((s) => s.current !== null).sort((a, b) => a.current! - b.current!)[0];
  if (weakest && weakest.current! < 90) {
    const target = Math.min(100, Math.floor(weakest.current! / 10) * 10 + 10);
    const start = Math.min(weakest.history[0]?.score ?? weakest.current!, weakest.current!);
    goals.push({
      id: `skill-${weakest.key}`,
      title: `Raise ${weakest.label.toLowerCase()} to ${target}`,
      detail: weakest.description,
      current: weakest.current!,
      target,
      progress: progressBetween(start - 5, weakest.current!, target, false),
      unit: "",
      lowerIsBetter: false,
      skill: weakest.key,
    });
  }

  // 2. Filler words.
  const fillers = recent.map((r) => r.fluency.fillersPerMinute);
  const fillerNow = Math.round((fillers.reduce((a, b) => a + b, 0) / fillers.length) * 10) / 10;
  if (fillerNow > 2) {
    goals.push({
      id: "fillers",
      title: "Use fewer than 2 filler words a minute",
      detail: "Replace \"um\", \"basically\" and \"like\" with a short pause.",
      current: fillerNow,
      target: 2,
      progress: progressBetween(Math.max(oldest.fluency.fillersPerMinute, fillerNow), fillerNow, 2, true),
      unit: "/min",
      lowerIsBetter: true,
      skill: "fluency",
    });
  }

  // 3. Pace.
  const wpm = Math.round(recent.reduce((a, r) => a + r.fluency.wordsPerMinute, 0) / recent.length);
  if (wpm > 175 || (wpm > 0 && wpm < 115)) {
    const fast = wpm > 175;
    goals.push({
      id: "pace",
      title: fast ? "Slow down to about 160 words a minute" : "Speed up to about 130 words a minute",
      detail: fast ? "A slightly slower pace makes you easier to follow, especially on calls." : "A steadier pace keeps listeners engaged.",
      current: wpm,
      target: fast ? 160 : 130,
      progress: progressBetween(oldest.fluency.wordsPerMinute, wpm, fast ? 160 : 130, fast),
      unit: " wpm",
      lowerIsBetter: fast,
      skill: "fluency",
    });
  }

  // 4. The most persistent weak sound.
  const sound = weakSounds[0];
  if (sound) {
    goals.push({
      id: `sound-${sound.phoneme}`,
      title: `Get the /${sound.phoneme}/ sound to 80`,
      detail: sound.exampleWords.length ? `As in ${sound.exampleWords.slice(0, 3).join(", ")}.` : "Practise it with read-aloud drills.",
      current: sound.averageAccuracy,
      target: 80,
      progress: progressBetween(Math.min(sound.averageAccuracy, 60), sound.averageAccuracy, 80, false),
      unit: "",
      lowerIsBetter: false,
      skill: "pronunciation",
    });
  }

  // 5. A weekly practice habit.
  const week = countSince([...done.map((s) => s.createdAt), ...drills.map((d) => d.createdAt)], startOfWeek(now));
  goals.push({
    id: "weekly-practice",
    title: "Practise 5 times this week",
    detail: "Meetings, practice sessions and read-aloud drills all count.",
    current: Math.min(week, 5),
    target: 5,
    progress: Math.min(1, week / 5),
    unit: "",
    lowerIsBetter: false,
    skill: "fluency",
  });

  return goals.slice(0, 4);
}
