import { SKILLS, type SessionRecord, type SkillName } from "./types";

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

export interface Profile {
  sessionCount: number;
  totalSpeakingMinutes: number;
  skills: SkillSummary[];
  /** Sounds that come up as weak across several sessions. */
  recurringWeakSounds: { phoneme: string; sessions: number; averageAccuracy: number; exampleWords: string[] }[];
  latestLevel: string | null;
}

const WINDOW = 3;

const average = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/** Builds the skill profile from completed sessions (newest first). */
export function buildProfile(sessions: SessionRecord[]): Profile {
  const done = sessions.filter((s) => s.status === "done" && s.report);

  const skills = SKILLS.map(({ key, label, description }) => {
    const history = done
      .filter((s) => s.report!.skills[key] !== null)
      .map((s) => ({ sessionId: s.id, date: s.createdAt, score: s.report!.skills[key] as number }));
    const recent = history.slice(0, WINDOW).map((h) => h.score);
    const previous = history.slice(WINDOW, WINDOW * 2).map((h) => h.score);
    const current = average(recent);
    const before = average(previous);
    return {
      key,
      label,
      description,
      current,
      change: current !== null && before !== null ? current - before : null,
      history: history.reverse(), // oldest first, for display over time
    };
  });

  const sounds = new Map<string, { sessions: number; total: number; examples: Set<string> }>();
  for (const s of done.slice(0, 10)) {
    for (const p of s.report!.pronunciation.weakPhonemes) {
      const e = sounds.get(p.phoneme) ?? { sessions: 0, total: 0, examples: new Set<string>() };
      e.sessions += 1;
      e.total += p.averageAccuracy;
      p.exampleWords.forEach((w) => e.examples.size < 6 && e.examples.add(w));
      sounds.set(p.phoneme, e);
    }
  }

  return {
    sessionCount: done.length,
    totalSpeakingMinutes: Math.round(done.reduce((sum, s) => sum + s.report!.fluency.speakingTimeSec, 0) / 60),
    skills,
    recurringWeakSounds: [...sounds.entries()]
      .filter(([, e]) => e.sessions >= 2 || done.length === 1)
      .map(([phoneme, e]) => ({
        phoneme,
        sessions: e.sessions,
        averageAccuracy: Math.round(e.total / e.sessions),
        exampleWords: [...e.examples],
      }))
      .sort((a, b) => b.sessions - a.sessions || a.averageAccuracy - b.averageAccuracy)
      .slice(0, 6),
    latestLevel: done[0]?.report?.coach.estimatedLevel ?? null,
  };
}
