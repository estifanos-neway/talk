import { describe, expect, it } from "vitest";
import { DESKTOP_CALL_REMINDER, DESKTOP_CONSENT, DESKTOP_DICTATION_CONSENT, RECORDING_CONSENT, REMINDER_NOTE, SIGN_UP_NOTE } from "@/lib/legal/consent";
import { PROCESSORS } from "@/lib/legal/processors";
import { RETENTION, days, hours, isExpired } from "@/lib/legal/retention";
import { POLICY_VERSION, policyDate } from "@/lib/legal/site";

const strings = (value: unknown): string[] => (typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(strings) : value && typeof value === "object" ? Object.values(value).flatMap(strings) : []);

describe("retention", () => {
  it("keeps the owner's defaults: clips 90 days, transcripts a year, full audio a day at most", () => {
    expect(RETENTION.voiceClipDays).toBe(90);
    expect(RETENTION.transcriptDays).toBe(365);
    expect(RETENTION.fullAudioHours).toBe(24);
  });

  it("drops deleted data from backups within the time a request is promised plus a few days", () => {
    expect(RETENTION.backupDays).toBeLessThanOrEqual(RETENTION.requestDays + 5);
  });

  it("says lengths of time the way the pages print them", () => {
    expect(days(90)).toBe("90 days");
    expect(days(365)).toBe("1 year");
    expect(days(1)).toBe("1 day");
    expect(hours(24)).toBe("24 hours");
  });

  it("expires things only after their limit", () => {
    const made = new Date("2026-01-01T00:00:00Z");
    expect(isExpired(made, 90, new Date("2026-03-31T00:00:00Z"))).toBe(false);
    expect(isExpired(made, 90, new Date("2026-04-02T00:00:00Z"))).toBe(true);
  });
});

describe("wording", () => {
  const all = strings([RECORDING_CONSENT, DESKTOP_CONSENT, DESKTOP_CALL_REMINDER, DESKTOP_DICTATION_CONSENT, SIGN_UP_NOTE, REMINDER_NOTE, PROCESSORS]);

  it("has no emoji and no long dashes", () => {
    for (const s of all) expect(s).not.toMatch(/[—–]|\p{Extended_Pictographic}/u);
  });

  it("fits the first-recording step on one screen: four short points", () => {
    expect(RECORDING_CONSENT.points).toHaveLength(4);
    for (const p of RECORDING_CONSENT.points) expect(p.length).toBeLessThanOrEqual(200);
  });

  it("states the retention numbers from the one source", () => {
    expect(RECORDING_CONSENT.points.join(" ")).toContain(days(RETENTION.voiceClipDays));
    expect(RECORDING_CONSENT.points.join(" ")).toContain(days(RETENTION.transcriptDays));
  });

  it("names every company that receives speech", () => {
    const names = PROCESSORS.map((p) => p.name).join(" ");
    for (const n of ["Microsoft", "OpenAI", "Anthropic", "Resend"]) expect(names).toContain(n);
  });

  it("prints the policy version as a date", () => {
    expect(POLICY_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(policyDate("2026-11-29")).toBe("29 November 2026");
  });
});
