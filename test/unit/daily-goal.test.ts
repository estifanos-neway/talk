import { describe, expect, it } from "vitest";
import { addDays, dayKey, DEFAULT_GOAL, goalStatus, isGoalMinutes, isTimeZone } from "../../src/lib/goal/daily";
import { climb, newLevel } from "../../src/lib/rewards/climb";

/** Minutes practised at noon UTC on a day. */
const on = (day: string, minutes: number, hour = 12) => ({ at: `${day}T${String(hour).padStart(2, "0")}:00:00.000Z`, minutes });
// 2026-11-25 is a Wednesday.
const WED = new Date("2026-11-25T15:00:00Z");

describe("daily goal", () => {
  it("offers 5, 10, 15 or 20 minutes, 10 by default", () => {
    expect(DEFAULT_GOAL).toBe(10);
    expect([5, 10, 15, 20].every(isGoalMinutes)).toBe(true);
    expect(isGoalMinutes(12)).toBe(false);
  });

  it("counts today's minutes towards the goal and never shows it reached early", () => {
    const s = goalStatus([on("2026-11-25", 4), on("2026-11-25", 5.8)], 10, "UTC", WED);
    expect(s).toMatchObject({ day: "2026-11-25", today: 9, met: false, left: 1 });
    const done = goalStatus([on("2026-11-25", 4), on("2026-11-25", 6.2)], 10, "UTC", WED);
    expect(done).toMatchObject({ today: 10, met: true, left: 0 });
  });

  it("ends the day at the learner's own midnight", () => {
    // 22:30 UTC on the 24th is already the 25th in Addis Ababa (UTC+3).
    expect(dayKey(new Date("2026-11-24T22:30:00Z"), "Africa/Addis_Ababa")).toBe("2026-11-25");
    const s = goalStatus([on("2026-11-24", 10, 22)], 10, "Africa/Addis_Ababa", WED);
    expect(s.met).toBe(true);
    expect(goalStatus([on("2026-11-24", 10, 22)], 10, "UTC", WED).met).toBe(false);
    expect(dayKey(new Date("2026-11-24T22:30:00Z"), "Not/AZone")).toBe("2026-11-24");
    expect(isTimeZone("Europe/Berlin")).toBe(true);
    expect(isTimeZone("Not/AZone")).toBe(false);
  });

  it("treats up to two missed days a week as rest days, and nothing breaks", () => {
    // Started last week. This week: Monday met, Tuesday missed.
    const entries = [on("2026-11-20", 10), on("2026-11-23", 10)];
    const s = goalStatus(entries, 10, "UTC", WED);
    expect(s).toMatchObject({ daysThisWeek: 1, restDaysUsed: 1, yesterdayRest: true, goalDays: 2 });
  });

  it("stops calling missed days rest after two in a week, without anything turning against the learner", () => {
    // Started earlier; this week Monday and Tuesday missed, so far within the two rest days...
    const early = goalStatus([on("2026-11-18", 10)], 10, "UTC", WED);
    expect(early).toMatchObject({ restDaysUsed: 2, yesterdayRest: true });
    // ...but by Thursday a third missed day is just a day: no rest note, and goal days stay where they were.
    const thu = goalStatus([on("2026-11-18", 10)], 10, "UTC", new Date("2026-11-26T09:00:00Z"));
    expect(thu).toMatchObject({ restDaysUsed: 2, yesterdayRest: false, goalDays: 1 });
  });

  it("doesn't call days before the learner started rest days", () => {
    const s = goalStatus([on("2026-11-24", 3)], 10, "UTC", WED);
    expect(s).toMatchObject({ restDaysUsed: 1, yesterdayRest: false });
    // A day with some practice, short of the goal, was no rest day: Today doesn't say so.
    expect(goalStatus([on("2026-11-20", 10), on("2026-11-24", 6)], 10, "UTC", WED)).toMatchObject({ restDaysUsed: 2, yesterdayRest: false });
    expect(goalStatus([], 10, "UTC", WED)).toMatchObject({ today: 0, restDaysUsed: 0, yesterdayRest: false, goalDays: 0 });
  });

  it("starts each week on Monday", () => {
    const mon = new Date("2026-11-23T08:00:00Z");
    const s = goalStatus([on("2026-11-21", 10), on("2026-11-22", 10), on("2026-11-23", 10)], 10, "UTC", mon);
    expect(s).toMatchObject({ daysThisWeek: 1, restDaysUsed: 0, goalDays: 3 });
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
  });

  it("counts goal days at whatever goal the learner has now", () => {
    const entries = [on("2026-11-20", 6), on("2026-11-21", 12)];
    expect(goalStatus(entries, 5, "UTC", WED).goalDays).toBe(2);
    expect(goalStatus(entries, 10, "UTC", WED).goalDays).toBe(1);
  });
});

describe("the climb on the level ladder", () => {
  it("draws the dot part of the way above the level, from recent level estimates", () => {
    // Newest first: recent talks lean towards B2 while the level is still B1.
    const c = climb(["B2", "B1", "B2", "B1", "B1", "A2"], "B1", null);
    expect(c).toEqual({ start: 1, now: 2.4 });
  });

  it("never moves the dot down on screen while the level stays the same", () => {
    expect(climb(["B1", "B1", "B1"], "B1", 2.4)?.now).toBe(2.4);
    // A new level starts a fresh climb from its rung.
    expect(climb(["B2", "B2", "B2"], "B2", 2.4)?.now).toBe(3);
  });

  it("never reaches the next level's line before the level itself changes", () => {
    expect(climb(["C1", "C1", "C1", "C1", "C1"], "B2", null)?.now).toBe(3.8);
  });

  it("needs a level to draw anything", () => {
    expect(climb([null], null, null)).toBeNull();
  });

  it("celebrates a new level only above the best ever reached", () => {
    expect(newLevel("B2", "B1")).toEqual({ from: "B1", to: "B2" });
    expect(newLevel("B1", "B2")).toBeNull();
    expect(newLevel("B2", "B2")).toBeNull();
    expect(newLevel("B2", null)).toBeNull();
  });
});
