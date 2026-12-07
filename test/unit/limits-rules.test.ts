import { describe, expect, it } from "vitest";
import { addMonths, allowanceFor, monthsSince } from "../../src/lib/limits/periods";
import { cutToSpeech } from "../../src/lib/limits/clip";
import { deviceId, hashDevice, hashNetwork, meterFrom, networkPrefix } from "../../src/lib/limits/meter";
import { minutesMessage } from "../../src/lib/limits/messages";
import { minutesLine, renewLine, type MinutesView } from "../../src/lib/limits/words";
import { isThrowawayEmail } from "../../src/lib/accounts/signup-guard";

const d = (s: string) => new Date(s);
const MIN = 60;

describe("plan periods", () => {
  it("adds months on the same day, or the month's last day", () => {
    expect(addMonths(d("2026-01-31T10:00:00Z"), 1).toISOString()).toBe("2026-02-28T10:00:00.000Z");
    expect(addMonths(d("2026-11-29T08:00:00Z"), 1).toISOString()).toBe("2026-12-29T08:00:00.000Z");
    expect(addMonths(d("2026-11-29T08:00:00Z"), 14).toISOString()).toBe("2028-01-29T08:00:00.000Z");
  });

  it("counts whole months", () => {
    const from = d("2026-01-31T10:00:00Z");
    expect(monthsSince(from, d("2026-02-27T00:00:00Z"))).toBe(0);
    expect(monthsSince(from, d("2026-02-28T10:00:00Z"))).toBe(1);
    expect(monthsSince(from, d("2026-03-30T00:00:00Z"))).toBe(1);
    expect(monthsSince(from, d("2026-03-31T10:00:00Z"))).toBe(2);
  });

  it("gives a free account 60 minutes in its first month, then 15 a month", () => {
    const user = { createdAt: d("2026-11-10T12:00:00Z"), isAnonymous: false };
    const first = allowanceFor(user, null, d("2026-11-29T00:00:00Z"));
    expect(first).toMatchObject({ plan: "free", seconds: 60 * MIN, firstMonth: true });
    expect(first.renews?.toISOString()).toBe("2026-12-10T12:00:00.000Z");
    const later = allowanceFor(user, null, d("2027-01-15T00:00:00Z"));
    expect(later).toMatchObject({ plan: "free", seconds: 15 * MIN, firstMonth: false });
    expect(later.start.toISOString()).toBe("2027-01-10T12:00:00.000Z");
  });

  it("gives Pro 150 minutes for the billing period, and only while it lasts", () => {
    const user = { createdAt: d("2026-10-01T00:00:00Z"), isAnonymous: false };
    const row = { plan: "pro", periodStart: d("2026-11-20T00:00:00Z"), periodEnd: d("2026-12-20T00:00:00Z") };
    expect(allowanceFor(user, row, d("2026-11-29T00:00:00Z"))).toMatchObject({ plan: "pro", seconds: 150 * MIN });
    // Lapsed on 20 Dec: back to free, and the free month counts from the end of Pro.
    const after = allowanceFor(user, row, d("2026-12-25T00:00:00Z"));
    expect(after).toMatchObject({ plan: "free", seconds: 15 * MIN });
    expect(after.start.toISOString()).toBe("2026-12-20T00:00:00.000Z");
  });

  it("gives guests 5 minutes in total, and the owner no limit", () => {
    expect(allowanceFor({ createdAt: d("2026-11-29T00:00:00Z"), isAnonymous: true }, null, d("2027-05-01T00:00:00Z"))).toMatchObject({ plan: "guest", seconds: 5 * MIN, renews: null });
    expect(allowanceFor({ createdAt: d("2026-11-29T00:00:00Z"), isAnonymous: false, unlimited: true }, null, d("2026-11-29T00:00:00Z")).seconds).toBe(Infinity);
  });
});

describe("what learners read", () => {
  it("says what happened and what to do", () => {
    const free = allowanceFor({ createdAt: d("2026-11-10T12:00:00Z"), isAnonymous: false }, null, d("2026-11-29T00:00:00Z"));
    expect(minutesMessage(free).message).toBe("You've used your 60 free minutes for this month. 15 more arrive on 10 December. Pro gives you 150 minutes a month.");
    expect(minutesMessage(free).action).toEqual({ label: "See plans", href: "/pricing", buy: { item: "pro", label: "Get Pro" } });
    const guest = allowanceFor({ createdAt: d("2026-11-10T12:00:00Z"), isAnonymous: true }, null, d("2026-11-29T00:00:00Z"));
    expect(minutesMessage(guest).action.href).toBe("/signup");
  });

  it("shows minutes left in one line", () => {
    const v: MinutesView = { plan: "free", planMin: 60, usedMin: 18, leftMin: 42, creditsMin: 0, renews: "2026-12-10T12:00:00.000Z", firstMonth: true, out: false };
    expect(minutesLine(v)).toBe("42 of 60 free minutes left this month");
    expect(renewLine(v)).toBe("New minutes on 10 December");
    expect(minutesLine({ ...v, plan: "pro", planMin: 150, usedMin: 30, creditsMin: 75 })).toBe("120 of 150 Pro minutes left, plus 75 extra");
    expect(minutesLine({ ...v, plan: "guest", planMin: 5, usedMin: 2 })).toBe("3 of 5 minutes left without an account");
  });
});

describe("guest networks", () => {
  it("reads the network part of an address", () => {
    expect(networkPrefix("203.0.113.42")).toBe("203.0.113.");
    expect(networkPrefix("::ffff:203.0.113.42")).toBe("203.0.113.");
    expect(networkPrefix("2001:db8:0:12::1")).toBe("2001:db8:0:12:");
    expect(networkPrefix("2001:0db8:0000:0012:abcd::")).toBe("2001:db8:0:12:");
    expect(networkPrefix("nonsense")).toBeNull();
    expect(networkPrefix(null)).toBeNull();
  });

  it("stores only a hash, the same for one network", () => {
    const a = hashNetwork("203.0.113.");
    expect(a).not.toContain("203");
    expect(a).toBe(hashNetwork("203.0.113."));
    expect(a).not.toBe(hashNetwork("203.0.114."));
  });
});

describe("phone app device IDs", () => {
  const id = "Q2hhbmdlZC1pbi10aGUtYXBwLW9ubHk_abc-123";
  it("reads the phone app's cookie and nothing else", () => {
    expect(deviceId(new Headers({ cookie: `a=1; talk_device=${id}; b=2` }))).toBe(id);
    expect(deviceId(new Headers({ cookie: "talk_device=short" }))).toBeNull();
    expect(deviceId(new Headers({ cookie: "talk_device=has spaces and ; things" }))).toBeNull();
    expect(deviceId(new Headers({ cookie: "other=1" }))).toBeNull();
    expect(deviceId(new Headers())).toBeNull();
  });

  it("keeps only a hash, and websites have none", () => {
    const m = meterFrom(new Headers({ cookie: `talk_device=${id}`, "x-forwarded-for": "203.0.113.9" }));
    expect(m.device).toBe(hashDevice(id));
    expect(m.device).not.toContain(id.slice(0, 8));
    expect(m.device).not.toBe(m.network);
    expect(meterFrom(new Headers({ "x-forwarded-for": "203.0.113.9" })).device).toBeNull();
  });
});

describe("throwaway email", () => {
  it("refuses known throwaway domains and their subdomains", () => {
    expect(isThrowawayEmail("x@mailinator.com")).toBe(true);
    expect(isThrowawayEmail("x@sub.mailinator.com")).toBe(true);
    expect(isThrowawayEmail("x@gmail.com")).toBe(false);
    expect(isThrowawayEmail("x@icloud.com")).toBe(false);
    expect(isThrowawayEmail("nonsense")).toBe(false);
  });
});

const RATE = 16000;
function audio(parts: [number, "tone" | "quiet"][]): Buffer {
  const total = parts.reduce((n, [ms]) => n + ms, 0);
  const buf = Buffer.alloc(Math.round((total / 1000) * RATE) * 2);
  let i = 0;
  for (const [ms, kind] of parts) {
    const n = Math.round((ms / 1000) * RATE);
    for (let k = 0; k < n; k++, i++) buf.writeInt16LE(kind === "tone" ? Math.round(Math.sin((2 * Math.PI * 220 * i) / RATE) * 8000) : 0, i * 2);
  }
  return buf;
}

describe("cutting a recording to the minutes left", () => {
  // 10 s speech, 30 s quiet, 10 s speech, 30 s quiet, 10 s speech: about 30 s of speech in 90 s.
  const pcm = audio([[10000, "tone"], [30000, "quiet"], [10000, "tone"], [30000, "quiet"], [10000, "tone"]]);

  it("leaves it whole when the speech fits", () => {
    const r = cutToSpeech(pcm, 60);
    expect(r.endMs).toBeNull();
    expect(r.speechSec).toBeLessThan(40);
  });

  it("counts speech, not silence, and cuts where the minutes run out", () => {
    const r = cutToSpeech(pcm, 15);
    // 15 s of speech is reached in the second speaking part, after the first long silence.
    expect(r.endMs).toBeGreaterThan(40000);
    expect(r.endMs).toBeLessThan(50000);
    expect(r.speechSec).toBeLessThanOrEqual(15.5);
    expect(r.speechSec).toBeGreaterThan(13);
  });

  it("never cuts with no limit", () => {
    expect(cutToSpeech(pcm, Infinity).endMs).toBeNull();
  });
});
