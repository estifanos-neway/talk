import type { Observation } from "../../src/lib/curriculum/evidence";

/** An observation for a rate skill. */
export function rateObs(skill: string, day: string, opportunities: number, errors: number, sessionId = `${skill}-${day}`, weight = 1): Observation {
  return { sessionId, skill, at: `${day}T10:00:00.000Z`, source: "meeting", opportunities, errors, score: null, weight, examples: [{ text: `ex ${day}`, better: `better ${day}` }] };
}

/** An observation for a score skill. */
export function scoreObs(skill: string, day: string, score: number, sessionId = `${skill}-${day}`, weight = 1): Observation {
  return { sessionId, skill, at: `${day}T10:00:00.000Z`, source: "meeting", opportunities: null, errors: null, score, weight, examples: [] };
}
