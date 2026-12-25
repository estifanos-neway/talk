import { describe, expect, it } from "vitest";
import { buildAccounts, deletedAccounts, deviceName, emptyRaw, jobTimes, withoutTestAccounts, type AccountData, type JobRow } from "../src/lib/dash/data";
import { analysisStats, costStats, distinctSignedIn, errorKind, healthStats, peopleStats, signInStats, personRow, personStatus, revenueStats, sortPeople, sourceStats, timeline, usageStats } from "../src/lib/dash/metrics";
import { bucketIndex, dayStart, localDay, parseRange, rangeQuery } from "../src/lib/dash/range";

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
    emailVerified: true,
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
    jobs: [],
    signIns: [],
    devices: [],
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
    // A guest who started today.
    account("guest", { role: "guest", joinedAt: ago(1) }),
  ];
  const p = peopleStats(accounts, week, NOW);

  it("counts people in the period", () => {
    expect(p.signedUp.count).toBe(2);
    expect(p.guests.count).toBe(1);
    expect(p.didSomething.count).toBe(2);
    expect(p.practised.count).toBe(1);
    expect(p.recordedMeeting.count).toBe(1);
    expect(p.dictation.count).toBe(1);
    expect([p.newPeople, p.returning]).toEqual([1, 1]);
    expect(p.desktopSetUp).toBe(1);
  });

  it("spreads counts over the steps", () => {
    expect(p.signedUp.trend.reduce((a, b) => a + b, 0)).toBe(2);
    expect(p.didSomething.trend).toHaveLength(7);
  });

  it("finds who went quiet", () => {
    expect(p.goneQuiet).toEqual({ 7: 1, 14: 1, 30: 0 });
    expect(p.neverStarted).toBe(2);
  });

  it("follows new people through the funnel", () => {
    expect(p.funnel).toEqual({ joined: 3, recorded: 1, practised: 1, cameBack: 0 });
  });

  it("works for the built-in owner from before accounts", () => {
    const solo = peopleStats([account("owner", { role: "owner", sessions: [session(ago(5))] })], week, NOW);
    expect(solo.signedUp.count).toBe(0);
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
    expect(c.guests).toEqual({ cost: 0, people: 0 });
    expect(costStats([{ ...a, role: "guest" }], month, NOW, 10, 1).guests).toMatchObject({ people: 1 });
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

const job = (over: Partial<JobRow>): JobRow => ({
  id: `j-${Math.random()}`,
  kind: "recording",
  queue: "analysis",
  sessionId: null,
  status: "done",
  audioSec: 60,
  attempts: 1,
  error: null,
  detail: null,
  queuedAt: ago(5),
  startedAt: null,
  finishedAt: null,
  ...over,
});
const plus = (iso: string, sec: number) => new Date(new Date(iso).getTime() + sec * 1000).toISOString();

describe("analysis jobs", () => {
  const week = parseRange({ range: "7d" }, NOW, TZ);
  const q1 = ago(5);
  const q2 = ago(4);
  const a = account("a", {
    jobs: [
      job({ sessionId: "s1", queuedAt: q1, startedAt: plus(q1, 10), finishedAt: plus(q1, 70) }),
      job({ sessionId: "s2", queuedAt: q2, startedAt: plus(q2, 30), finishedAt: plus(q2, 150), attempts: 2, audioSec: 120 }),
      job({ status: "failed", attempts: 3, detail: "Azure 503", error: "We couldn't check this one" }),
      job({ status: "queued", queuedAt: ago(0.01) }),
      job({ queuedAt: ago(30 * DAY) }),
    ],
  });

  it("times the wait and the analysis", () => {
    expect(jobTimes(a.jobs[0])).toEqual({ waitSec: 10, runSec: 60 });
    expect(jobTimes(a.jobs[3])).toEqual({ waitSec: null, runSec: null });
    const s = analysisStats([a], week);
    expect([s.everRecorded, s.finished, s.failed, s.retried, s.waiting]).toEqual([5, 2, 1, 2, 1]);
    expect(s.avgRunSec).toBe(90);
    expect(s.avgWaitSec).toBe(20);
    expect(s.avgTotalSec).toBe(110);
    expect(s.perAudioSec).toBeCloseTo(180 / 180);
    expect(s.problems.map((p) => p.detail)).toContain("Azure 503");
    expect(healthStats([a], week, NOW).analysis.finished).toBe(2);
  });

  it("is empty before the worker runs", () => {
    const s = analysisStats([account("b")], week);
    expect([s.everRecorded, s.avgRunSec, s.p90RunSec]).toEqual([0, null, null]);
  });
});

describe("sign-ins", () => {
  const week = parseRange({ range: "7d" }, NOW, TZ);
  const rows = [
    { at: ago(1), userId: "a", method: "password", outcome: "ok", ip: "1.1.1.1" },
    { at: ago(2), userId: "a", method: "google", outcome: "ok", ip: "1.1.1.1" },
    { at: ago(3), userId: "b", method: "password", outcome: "ok", ip: "2.2.2.2" },
    { at: ago(3), userId: "a", method: "password", outcome: "failed", ip: "9.9.9.9" },
    { at: ago(3), userId: null, method: "password", outcome: "failed", ip: "9.9.9.9" },
    { at: ago(3), userId: null, method: "password", outcome: "blocked", ip: "9.9.9.9" },
    { at: ago(4), userId: "c", method: "password", outcome: "unverified", ip: null },
    { at: ago(20 * DAY), userId: "a", method: "password", outcome: "failed", ip: "9.9.9.9" },
  ];

  it("counts outcomes and finds where failures come from", () => {
    const s = signInStats(rows, [account("a")], week);
    expect([s.ok, s.failed, s.blocked, s.unverified]).toEqual([3, 2, 1, 1]);
    expect(s.failedByIp).toEqual([{ ip: "9.9.9.9", count: 3, accounts: 1, last: ago(3) }]);
    expect(s.failedByAccount).toEqual([{ id: "a", email: "a@example.com", count: 1, last: ago(3) }]);
    expect(s.byMethod[0]).toEqual({ key: "password", count: 2 });
    expect(distinctSignedIn(rows, week).count).toBe(2);
  });

  it("puts sign-ins on the person's timeline", () => {
    const a = account("a", { signIns: rows.filter((r) => r.userId === "a") });
    const items = timeline(a, week);
    expect(items.find((i) => i.kind === "sign-in" && i.tone === "bad")?.text).toBe("Sign-in failed (password)");
  });
});

describe("grouping database rows per person", () => {
  const raw = emptyRaw();
  raw.users = [
    { id: "owner", email: "owner@talk.invalid", createdAt: "2026-11-01T00:00:00.000Z", isAnonymous: false, emailVerified: false },
    { id: "u1", email: "est@example.com", createdAt: "2026-11-20T00:00:00.000Z", isAnonymous: false, emailVerified: true },
    { id: "g1", email: "temp-abc@guest.invalid", createdAt: "2026-11-24T00:00:00.000Z", isAnonymous: true, emailVerified: false },
  ];
  raw.sessions = [
    { userId: "u1", id: "s1", at: ago(1), source: "meeting", topic: "Sync", status: "done", error: null, durationSec: 60, skills: { grammar: 80, fluency: 60, prosody: null }, transcript: "hi", summary: "Good" },
  ];
  raw.usage = [
    { userId: "u1", at: ago(1), activity: "analysis", service: "llm", purpose: null, cost: 0.1, seconds: 0, units: {}, sessionId: "s1" },
    { userId: null, at: ago(2), activity: "analysis", service: "llm", purpose: null, cost: 0.3, seconds: 0, units: {}, sessionId: null },
  ];
  raw.appState = [{ userId: "u1", key: "curriculum_preferences", value: JSON.stringify({ goals: [{ text: "Run standups" }] }) }];
  raw.plans = [{ userId: "u1", plan: { chapters: [{ id: "c1", title: "Linking", skill: "fluency", state: "current", steps: [1, 2, 3] }, { id: "c2", skill: "x", state: "set_aside" }] } }];
  raw.steps = [{ userId: "u1", at: ago(1), chapterId: "c1", stepIndex: 0 }];
  raw.signIns = [
    { at: ago(1), userId: "u1", method: "password", outcome: "ok", ip: "1.1.1.1" },
    { at: ago(1), userId: null, method: "password", outcome: "failed", ip: "9.9.9.9" },
  ];
  raw.devices = [{ userId: "u1", userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", ip: "1.1.1.1", firstAt: ago(5), lastAt: ago(1), active: true }];
  raw.bytes = [{ userId: "u1", bytes: 2048 }];
  const built = buildAccounts(raw, { ownerEmail: "EST@example.com" });
  const [owner, est, guest] = built.accounts;

  it("names everyone and marks the owner and guests", () => {
    expect([owner.email, owner.role, owner.joinedAt]).toEqual(["You (before accounts)", "owner", null]);
    expect([est.role, est.joinedAt]).toEqual(["owner", "2026-11-20T00:00:00.000Z"]);
    expect([guest.email, guest.role]).toEqual(["Guest g1", "guest"]);
    expect(buildAccounts(raw).accounts[1].role).toBe("member");
  });

  it("puts each row with its person", () => {
    expect(est.sessions[0]).toMatchObject({ id: "s1", score: 70, transcript: "hi", summary: "Good" });
    expect(est.sessions[0]).not.toHaveProperty("userId");
    expect(est.goals).toEqual(["Run standups"]);
    expect(est.path).toEqual([{ title: "Linking", state: "current", steps: 3, done: 1 }]);
    expect(est.signIns).toHaveLength(1);
    expect(est.dbBytes).toBe(2048);
    expect(deviceName(est.devices[0].userAgent)).toBe("Safari on iPhone");
    expect(guest.sessions).toEqual([]);
  });

  it("keeps deleted accounts' spending and every sign-in", () => {
    expect(built.signIns).toHaveLength(2);
    expect(built.unattributedUsage.map((u) => u.cost)).toEqual([0.3]);
    const d = deletedAccounts(built.unattributedUsage)!;
    expect(costStats([...built.accounts, d], parseRange({ range: "7d" }, NOW, TZ), NOW, 0, 0).total).toBeCloseTo(0.4);
    expect(deletedAccounts([])).toBeNull();
  });

  it("names devices", () => {
    expect(deviceName("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).toBe("Chrome on macOS");
    expect(deviceName("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0")).toBe("Edge on Windows");
    expect(deviceName(null)).toBe("Unknown device");
  });
});

describe("revenue", () => {
  const range = parseRange({ range: "30d" }, new Date("2026-11-29T12:00:00Z"), "UTC");
  const now = new Date("2026-11-29T12:00:00Z");
  const pay = (at: string, kind: string, status = "paid", amount = kind === "pro" ? 999 : 500, refunded = 0, livemode = false) => ({ at, kind, status, amount, refunded, currency: "usd", livemode });

  it("counts test payments until a live one exists, after refunds", () => {
    const accounts = [
      account("a", { billing: { plan: "pro", proUntil: "2026-12-20T00:00:00Z", status: "active", cancelAtPeriodEnd: false }, payments: [pay("2026-11-20T00:00:00Z", "pro"), pay("2026-11-21T00:00:00Z", "top-up", "refunded", 500, 500)] }),
      account("b", { billing: { plan: "pro", proUntil: "2026-12-01T00:00:00Z", status: "past_due", cancelAtPeriodEnd: true }, payments: [pay("2026-11-01T00:00:00Z", "pro"), pay("2026-11-28T00:00:00Z", "pro", "failed")] }),
      account("c", { billing: { plan: "pro", proUntil: "2026-11-01T00:00:00Z", status: "canceled", cancelAtPeriodEnd: false } }),
      account("g", { role: "guest" }),
    ];
    const r = revenueStats(accounts, range, now);
    expect(r).toMatchObject({ mode: "test", proPayments: 2, topUps: 1, failed: 1, proActive: 2, proCancelling: 1, proPastDue: 1, freeAccounts: 1, mrr: 9.99 });
    expect(r.net).toBeCloseTo(19.98);
    expect(r.refunds).toBe(5);
    accounts[0].payments!.push(pay("2026-11-25T00:00:00Z", "top-up", "paid", 500, 0, true));
    expect(revenueStats(accounts, range, now)).toMatchObject({ mode: "live", net: 5, proPayments: 0, topUps: 1 });
    expect(revenueStats([], range, now).mode).toBe("none");
    // A tester on a free code is on Pro but brings in nothing.
    const tester = account("t", { billing: { plan: "pro", proUntil: "2026-12-20T00:00:00Z", status: "active", cancelAtPeriodEnd: false }, payments: [pay("2026-11-20T00:00:00Z", "pro", "paid", 0)] });
    expect(revenueStats([tester], range, now)).toMatchObject({ proActive: 1, proPayments: 0, net: 0, mrr: 0 });
  });
});

describe("where people came from", () => {
  it("counts who started, made an account and recorded, per link, without the owner", () => {
    const week = parseRange({ range: "7d" }, NOW, TZ);
    const post = { source: "tiktok", medium: "social", campaign: "launch", content: "video-1" };
    const rows = sourceStats(
      [
        account("a", { joinedAt: ago(DAY), cameFrom: post, sessions: [{ ...session(ago(5)), status: "done" }], billing: { plan: "pro", proUntil: ago(-DAY), status: "active", cancelAtPeriodEnd: false } }),
        account("g", { role: "guest", joinedAt: ago(DAY), cameFrom: post, sessions: [{ ...session(ago(5)), status: "failed" }] }),
        account("b", { joinedAt: ago(DAY) }),
        account("old", { joinedAt: ago(30 * DAY), cameFrom: post }),
        account("owner", { role: "owner", joinedAt: ago(DAY) }),
      ],
      week,
      NOW,
    );
    expect(rows).toEqual([
      { source: "tiktok", campaign: "launch", content: "video-1", started: 2, accounts: 1, recorded: 1, pro: 1 },
      { source: null, campaign: null, content: null, started: 1, accounts: 1, recorded: 0, pro: 0 },
    ]);
  });
});

describe("withoutTestAccounts", () => {
  it("drops test accounts and their rows, keeps everyone else and rows with no user", () => {
    const raw = emptyRaw();
    raw.users = [
      { id: "real", email: "a@x.com", createdAt: "2026-11-01T00:00:00.000Z", isAnonymous: false, emailVerified: true },
      { id: "test", email: "b@example.com", createdAt: "2026-11-01T00:00:00.000Z", isAnonymous: false, emailVerified: true },
    ];
    raw.drills = [
      { userId: "real", at: "2026-11-02T00:00:00.000Z", score: 80 },
      { userId: "test", at: "2026-11-02T00:00:00.000Z", score: 70 },
    ];
    raw.signIns = [
      { at: "2026-11-02T00:00:00.000Z", userId: null, method: "password", outcome: "failed", ip: "1.2.3.4" },
      { at: "2026-11-02T00:00:00.000Z", userId: "test", method: "password", outcome: "ok", ip: "1.2.3.4" },
    ];
    const out = withoutTestAccounts(raw, new Set(["test"]));
    expect(out.users.map((u) => u.id)).toEqual(["real"]);
    expect(out.drills.map((d) => d.userId)).toEqual(["real"]);
    expect(out.signIns.map((s) => s.userId)).toEqual([null]);
    expect(withoutTestAccounts(raw, new Set())).toBe(raw);
  });
});
