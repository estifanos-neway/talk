import { afterEach, describe, expect, it } from "vitest";
import { isLocalAddress, standInRefusal } from "@/lib/standins/guard";
import { soundSpans, standInAssessPronunciation, standInAssessScripted } from "@/lib/speech/standin";

const ok = { TALK_STANDINS: "1", BETTER_AUTH_URL: "http://127.0.0.1:3200", TALK_STANDIN_URL: "http://127.0.0.1:3901" } as unknown as NodeJS.ProcessEnv;

describe("stand-ins refuse to run anywhere but a local test stack", () => {
  it("knows this machine and private networks", () => {
    for (const h of ["localhost", "127.0.0.1", "::1", "[::1]", "10.0.2.2", "192.168.1.4", "172.20.0.3"]) expect(isLocalAddress(h), h).toBe(true);
    for (const h of ["talk.estifanos.dev", "staging.talk.estifanos.dev", "8.8.8.8", "172.32.0.1", "example.com"]) expect(isLocalAddress(h), h).toBe(false);
  });

  it("allows a local stack", () => expect(standInRefusal(ok)).toBeNull());

  it("refuses the live site, staging, no address, and a live Stripe key", () => {
    expect(standInRefusal({ ...ok, BETTER_AUTH_URL: "https://talk.estifanos.dev" })).toMatch(/refused/);
    expect(standInRefusal({ ...ok, BETTER_AUTH_URL: "https://staging.talk.estifanos.dev" })).toMatch(/refused/);
    expect(standInRefusal({ ...ok, BETTER_AUTH_URL: undefined })).toMatch(/needs BETTER_AUTH_URL/);
    expect(standInRefusal({ ...ok, STRIPE_SECRET_KEY: "sk_live_abc" })).toMatch(/live Stripe/);
    expect(standInRefusal({ ...ok, TALK_STANDIN_URL: undefined })).toMatch(/TALK_STANDIN_URL/);
  });
});

/** 16 kHz mono PCM: `sec` seconds of a loud tone, or of silence. */
function pcm(parts: { sec: number; loud: boolean }[]) {
  const total = parts.reduce((a, p) => a + p.sec, 0) * 16000;
  const buf = Buffer.alloc(Math.round(total) * 2);
  let i = 0;
  for (const p of parts) for (let n = 0; n < p.sec * 16000; n++, i++) buf.writeInt16LE(p.loud ? Math.round(8000 * Math.sin((2 * Math.PI * 160 * n) / 16000)) : 0, i * 2);
  return buf;
}

describe("stand-in speech", () => {
  const before = { ...process.env };
  afterEach(() => {
    process.env = { ...before };
  });
  const on = () => Object.assign(process.env, ok);

  it("hears nothing in silence and words where there is sound", () => {
    expect(soundSpans(pcm([{ sec: 3, loud: false }]))).toEqual([]);
    const spans = soundSpans(pcm([{ sec: 1, loud: false }, { sec: 2, loud: true }, { sec: 1, loud: false }, { sec: 3, loud: true }]));
    expect(spans).toHaveLength(2);
    expect(spans[0].startMs).toBeGreaterThanOrEqual(980);
    expect(spans[1].endMs - spans[1].startMs).toBeGreaterThan(2900);
  });

  it("answers like Azure: more sound, more words; silence, none", () => {
    on();
    expect(standInAssessPronunciation(pcm([{ sec: 2, loud: false }])).words).toHaveLength(0);
    const short = standInAssessPronunciation(pcm([{ sec: 3, loud: true }]));
    const long = standInAssessPronunciation(pcm([{ sec: 12, loud: true }]));
    expect(long.words.length).toBeGreaterThan(short.words.length);
    expect(long.transcript.length).toBeGreaterThan(20);
    expect(long.scores.accuracy).toBeGreaterThan(50);
    expect(long.weakPhonemes.length).toBeGreaterThan(0);
  });

  it("scores a read sentence, and a clip cut short skips the rest of it", () => {
    on();
    const sentence = "We were looking at the data and the users were dropping off after the first screen";
    const full = standInAssessScripted(pcm([{ sec: 8, loud: true }]), sentence);
    expect(full.words.every((w) => w.errorType !== "Omission")).toBe(true);
    const cut = standInAssessScripted(pcm([{ sec: 1, loud: true }]), sentence);
    expect(cut.words.some((w) => w.errorType === "Omission")).toBe(true);
    expect(cut.scores.completeness).toBeLessThan(full.scores.completeness);
  });

  it("refuses to answer when the stand-ins are not allowed", () => {
    Object.assign(process.env, ok, { BETTER_AUTH_URL: "https://talk.estifanos.dev" });
    expect(() => standInAssessPronunciation(pcm([{ sec: 1, loud: true }]))).toThrow(/refused/);
  });
});
