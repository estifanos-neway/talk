import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { readAccountData, readAccounts, type AccountData } from "../../src/lib/admin/data";
import { costStats, errorKind, healthStats, peopleStats, personRow, personStatus, sortPeople, timeline, usageStats } from "../../src/lib/admin/metrics";
import { bucketIndex, dayStart, localDay, parseRange, rangeQuery } from "../../src/lib/admin/range";

const TZ = "Africa/Addis_Ababa"; // UTC+3, no daylight saving
const NOW = new Date("2026-11-25T08:00:00.000Z"); // 11:00 in Addis
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
const DAY = 24;

describe("date filter", () => {
  it("uses local days", () => {
    expect(localDay(new Date("2026-11-24T22:30:00Z"), TZ)).toBe("2026-11-25");
    expect(dayStart("2026-11-25", TZ).toISOString()).toBe("2026-11-24T21:00:00.000Z");
  });

  it("reads presets", () => {
    const y = parseRange({ range: "yesterday" }, NOW, TZ);
    expect([y.fromDay, y.toDay, y.step, y.buckets.length]).toEqual(["2026-11-24", "2026-11-24", "hour", 24]);
    const w = parseRange({ range: "7d" }, NOW, TZ);
    expect([w.fromDay, w.toDay, w.step, w.buckets.length]).toEqual(["2026-11-19", "2026-11-25", "day", 7]);
    const m6 = parseRange({ range: "6m" }, NOW, TZ);
    expect(m6.fromDay).toBe("2026-05-26");
    expect(m6.step).toBe("week");
    expect(parseRange({}, NOW, TZ).key).toBe("30d");
  });

  it("reads a custom range and a single day, in either order", () => {
    const c = parseRange({ range: "custom", from: "2026-11-10", to: "2026-11-01" }, NOW, TZ);
    expect([c.fromDay, c.toDay, c.buckets.length]).toEqual(["2026-11-01", "2026-11-10", 10]);
    expect(rangeQuery(c)).toBe("range=custom&from=2026-11-01&to=2026-11-10");
    const d = parseRange({ range: "day", day: "2026-11-03" }, NOW, TZ);
    expect([d.key, d.from.toISOString(), d.to.toISOString()]).toEqual(["day", "2026-11-02T21:00:00.000Z", "2026-11-03T21:00:00.000Z"]);
    expect(parseRange({ range: "day", day: "nonsense" }, NOW, TZ).key).toBe("30d");
  });

  it("finds the step an instant falls in", () => {
    const w = parseRange({ range: "7d" }, NOW, TZ);
    expect(bucketIndex(w.buckets, NOW.getTime())).toBe(6);
    expect(bucketIndex(w.buckets, new Date("2026-11-18T22:00:00Z").getTime())).toBe(0);
    expect(bucketIndex(w.buckets, new Date("2026-11-18T20:59:00Z").getTime())).toBe(-1);
  });
});

function account(id: string, over: Partial<AccountData> = {}): AccountData {
  return {
    id,
    email: `${id}@example.com`,
    role: "member",
    joinedAt: null,
    sessions: [],
    usage: [],
    attempts: [],
    drills: [],
    steps: [],
    lessonsDone: [],
    moments: [],
    desktopLastSeen: null,
    desktopKeys: [],
    goals: [],
    path: [],
    dbBytes: 0,
    ...over,
  };
}

const session = (at: string, source = "meeting", extra: Partial<AccountData["sessions"][number]> = {}) => ({
  id: `s-${at}-${source}`,
  at,
  source,
  topic: null,
  status: "done",
  error: null,
  durationSec: 600,
  score: 70,
  transcript: "hello",
  summary: null,
  ...extra,
});

describe("people stats", () => {
  const week = parseRange({ range: "7d" }, NOW, TZ);
  const accounts = [
    // Joined 3 days ago, recorded and practised.
    account("new", {
      joinedAt: ago(3 * DAY),
      sessions: [session(ago(3 * DAY - 1))],
      attempts: [{ at: ago(2 * DAY), chapterId: "c", stepIndex: 0, kept: true, seconds: 30, score: null }],
    }),
    // Joined long ago, came back today with dictation.
    account("old", { joinedAt: ago(40 * DAY), sessions: [session(ago(40 * DAY)), session(ago(2), "dictation")] }),
    // Joined 20 days ago, last seen 16 days ago.
    account("quiet", { joinedAt: ago(20 * DAY), sessions: [session(ago(16 * DAY))], desktopKeys: [{ label: "Mac", createdAt: ago(20 * DAY), lastUsedAt: ago(16 * DAY) }] }),
    // Joined yesterday, did nothing.
    account("idle", { joinedAt: ago(DAY) }),
  ];
  const p = peopleStats(accounts, week, NOW, true, [{ createdAt: ago(4 * DAY), usedAt: ago(3 * DAY) }]);

  it("counts people in the period", () => {
    expect(p.signedUp!.count).toBe(2);
    expect(p.didSomething.count).toBe(2);
    expect(p.practised.count).toBe(1);
    expect(p.recordedMeeting.count).toBe(1);
    expect(p.dictation.count).toBe(1);
    expect([p.newPeople, p.returning]).toEqual([1, 1]);
    expect(p.invites).toEqual({ made: 1, used: 1 });
    expect(p.desktopSetUp).toBe(1);
  });

  it("spreads counts over the steps", () => {
    expect(p.signedUp!.trend.reduce((a, b) => a + b, 0)).toBe(2);
    expect(p.didSomething.trend).toHaveLength(7);
  });

  it("finds who went quiet", () => {
    expect(p.goneQuiet).toEqual({ 7: 1, 14: 1, 30: 0 });
    expect(p.neverStarted).toBe(1);
  });

  it("follows new people through the funnel", () => {
    expect(p.funnel).toEqual({ joined: 2, recorded: 1, practised: 1, cameBack: 0 });
  });

  it("works for one owner before accounts", () => {
    const solo = peopleStats([account("owner", { sessions: [session(ago(5))] })], week, NOW, false, []);
    expect(solo.signedUp).toBeNull();
    expect(solo.invites).toBeNull();
    expect(solo.didSomething.count).toBe(1);
  });
});

describe("usage, cost and health", () => {
  const month = parseRange({ range: "30d" }, NOW, TZ);
  const a = account("a", {
    sessions: [
      session(ago(30 * DAY + 1), "meeting", { score: 60 }),
      session(ago(14 * DAY), "meeting", { score: 70 }),
      session(ago(3), "practice", { durationSec: 120 }),
      session(ago(5), "meeting", { status: "failed", error: "Azure Speech refused the audio: 401", score: null }),
      session(ago(2), "meeting", { status: "processing", score: null }),
    ],
    usage: [
      { at: ago(3), activity: "analysis", service: "azure-pronunciation", purpose: null, cost: 0.2, seconds: 600, units: { seconds: 600 }, sessionId: "x" },
      { at: ago(3), activity: "analysis", service: "llm", purpose: null, cost: 0.05, seconds: 0, units: {}, sessionId: "x" },
      { at: ago(50 * DAY), activity: "analysis", service: "llm", purpose: null, cost: 5, seconds: 0, units: {}, sessionId: null },
    ],
    steps: [
      { at: ago(4), chapterId: "c", stepIndex: 0 },
      { at: ago(3), chapterId: "c", stepIndex: 1 },
    ],
  });

  it("measures usage and score change", () => {
    const u = usageStats([a], month, 1);
    expect(u.recordings.count).toBe(4);
    expect(u.speechMinutes.recordings).toBeCloseTo((600 + 120 + 600 + 600) / 60);
    expect(u.stepReach).toEqual([1, 1]);
    expect(u.scoreChange).toEqual({ people: 1, after2: 10, after4: null });
    expect(u.heatmap.flat().reduce((x, y) => x + y, 0)).toBe(4);
  });

  it("splits cost and forecasts the month", () => {
    const c = costStats([a], month, NOW, 10, 1);
    expect(c.total).toBeCloseTo(0.25);
    expect(c.byService.map((s) => s.key)).toEqual(["azure-pronunciation", "llm"]);
    expect(c.perSpeakingMinute).toBeCloseTo(0.025);
    expect(c.byPerson[0]).toMatchObject({ id: "a" });
    expect(c.month.azureMinutes).toBe(10);
    expect(c.month.forecast).toBeCloseTo((0.25 / 25) * 30);
  });

  it("reports health", () => {
    const h = healthStats([a], month, NOW);
    expect([h.analysed, h.failed, h.successRate]).toEqual([2, 1, 67]);
    expect(h.stuck).toHaveLength(1);
    expect(h.errorGroups).toEqual([{ message: "Azure Speech refused the audio", count: 1 }]);
    expect(errorKind("Timed out after 30000 ms")).toBe("Timed out after N ms");
  });

  it("lists, sorts and details people", () => {
    const rows = [personRow(a, month, NOW), personRow(account("b", { joinedAt: ago(DAY) }), month, NOW)];
    expect(rows[0]).toMatchObject({ status: "active", recordings: 4 });
    expect(rows[1].status).toBe("never");
    expect(sortPeople(rows, "cost", "").map((r) => r.id)).toEqual(["a", "b"]);
    expect(sortPeople(rows, "last", "b@").map((r) => r.id)).toEqual(["b"]);
    expect(personStatus(NOW.getTime() - 20 * 86_400_000, NOW)).toBe("quiet14");
    expect(timeline(a, month)[0].kind).toBe("recording");
  });
});

describe("reading databases", () => {
  it("reads one owner, or every account from accounts.db", () => {
    expect(readAccounts(null, "/data").accounts).toEqual([{ id: "owner", email: "You (owner)", role: "owner", joinedAt: null, dataDir: "/data" }]);
    const acc = new DatabaseSync(":memory:");
    acc.exec(`CREATE TABLE users (id TEXT, email TEXT, password_hash TEXT, role TEXT, data_dir TEXT, created_at TEXT);
      INSERT INTO users VALUES ('u1', 'a@x.com', 'h', 'owner', '.', '2026-11-01T00:00:00Z'), ('u2', 'b@x.com', 'h', 'member', 'users/u2', '2026-11-20T00:00:00Z');
      CREATE TABLE invites (code TEXT, created_by TEXT, created_at TEXT, used_by TEXT, used_at TEXT);`);
    const r = readAccounts(acc, "/data");
    expect(r.multiUser).toBe(true);
    expect(r.accounts.map((x) => [x.email, x.dataDir])).toEqual([
      ["a@x.com", "."],
      ["b@x.com", "users/u2"],
    ]);
  });

  it("reads an account's rows and tolerates missing tables", () => {
    const db = new DatabaseSync(":memory:");
    db.exec(`CREATE TABLE sessions (id TEXT, created_at TEXT, source TEXT, topic TEXT, status TEXT, error TEXT, duration_sec REAL, report TEXT);
      CREATE TABLE app_state (key TEXT, value TEXT);`);
    db.prepare("INSERT INTO sessions VALUES ('s1', ?, 'meeting', 'Sync', 'done', NULL, 60, ?)").run(
      ago(1),
      JSON.stringify({ skills: { grammar: 80, fluency: 60, prosody: null }, pronunciation: { transcript: "hi there" }, coach: { summary: "Good" } }),
    );
    db.prepare("INSERT INTO app_state VALUES ('curriculum_preferences', ?)").run(JSON.stringify({ goals: [{ text: "Run standups" }] }));
    const d = readAccountData(db, { id: "o", email: "o", role: "owner", joinedAt: null, dataDir: "." });
    expect(d.sessions[0]).toMatchObject({ score: 70, transcript: "hi there", summary: "Good" });
    expect(d.goals).toEqual(["Run standups"]);
    expect(d.usage).toEqual([]);
    expect(readAccountData(null, { id: "o", email: "o", role: "owner", joinedAt: null, dataDir: "." }).sessions).toEqual([]);
  });
});
