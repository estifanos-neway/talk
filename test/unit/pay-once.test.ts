import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { standInAssessPronunciation, standInTranscribe } from "@/lib/speech/standin";

/**
 * One recording is paid for once, however often it is tried (TAL-76). In December 2026 recordings were charged to
 * Azure 12 to 14 times each: OpenAI was out of credit, and every retry scored the speech again before failing at the
 * coach. This runs the real analysis over and over with the paid services replaced by counters.
 */
const state = vi.hoisted(() => ({
  paid: { azure: 0, others: 0, whisper: 0, speakers: 0 },
  ready: null as Error | null,
  coach: null as Error | null,
  othersFails: null as Error | null,
  azureMs: 0,
  completed: 0,
}));

vi.mock("@/lib/standins/guard", () => ({ standInsOn: () => false, assertStandInsAllowed: () => {} }));
vi.mock("@/lib/speech/azure", async (original) => ({
  ...(await original<typeof import("@/lib/speech/azure")>()),
  assessPronunciation: async (pcm: Buffer) => {
    state.paid.azure++;
    await new Promise((r) => setTimeout(r, state.azureMs));
    return standInAssessPronunciation(pcm);
  },
}));
vi.mock("@/lib/speech/others", () => ({
  transcribeOthers: async () => {
    if (state.othersFails) throw state.othersFails;
    state.paid.others++;
    return { segments: [], service: "azure" };
  },
}));
vi.mock("@/lib/speech/fillers", () => ({ countHesitations: async () => (state.paid.whisper++, { um: 1 }) }));
vi.mock("@/lib/speech/diarize", async (original) => ({
  ...(await original<typeof import("@/lib/speech/diarize")>()),
  diarize: async (pcm: Buffer) => (state.paid.speakers++, standInTranscribe(pcm).map((s) => ({ speaker: "A", ...s }))),
}));
vi.mock("@/lib/speech/voiceprint", () => ({ learnVoice: async () => {}, matchSpeaker: async () => null }));
vi.mock("@/lib/clips", () => ({ saveClips: async () => [], saveWordClips: async () => [] }));
vi.mock("@/lib/analysis/progress", () => ({ setStage: () => {} }));
vi.mock("@/lib/limits", () => ({ checkCanAnalyse: async () => ({ leftSec: Infinity }), chargeSpeech: async () => {} }));
vi.mock("@/lib/db", () => ({ completeSession: async () => void state.completed++, recordObservations: async () => {} }));
vi.mock("@/lib/llm", () => ({
  getLanguageModel: () => ({
    id: "test",
    ready: async () => {
      if (state.ready) throw state.ready;
    },
  }),
}));
vi.mock("@/lib/analysis/coach", () => ({
  getCoachFeedback: async () => {
    if (state.coach) throw state.coach;
    return { scores: { grammar: 70, vocabulary: 70, clarity: 70, relevance: null } };
  },
}));

const NO_CREDIT = new Error("429 You have no credits remaining.");

/** Half a minute of a steady tone, loud enough to count as speech. */
function speech(sec = 30): Buffer {
  const pcm = Buffer.alloc(sec * 32000);
  for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(8000 * Math.sin(i / 10)), i * 2);
  return pcm;
}

describe("one recording is paid for once", () => {
  let tmp: string;
  let analyseRecording: typeof import("@/lib/analysis/pipeline").analyseRecording;
  let processUpload: typeof import("@/lib/analysis/upload").processUpload;
  const saved = { dir: process.env.TALK_DATA_DIR, s3: process.env.S3_ENDPOINT };
  const pcm = speech();
  const recording = (sessionId: string) => ({ userId: "u1", sessionId, source: "meeting" as const, topic: null, mic: { pcm, durationSec: 30 }, others: { pcm, durationSec: 30 } });

  beforeAll(async () => {
    tmp = mkdtempSync(path.join(os.tmpdir(), "talk-pay-once-"));
    process.env.TALK_DATA_DIR = tmp;
    delete process.env.S3_ENDPOINT;
    ({ analyseRecording } = await import("@/lib/analysis/pipeline"));
    ({ processUpload } = await import("@/lib/analysis/upload"));
  });
  beforeEach(() => {
    Object.assign(state, { paid: { azure: 0, others: 0, whisper: 0, speakers: 0 }, ready: null, coach: null, othersFails: null, azureMs: 0, completed: 0 });
  });
  afterAll(() => {
    if (saved.dir === undefined) delete process.env.TALK_DATA_DIR;
    else process.env.TALK_DATA_DIR = saved.dir;
    if (saved.s3) process.env.S3_ENDPOINT = saved.s3;
    rmSync(tmp, { recursive: true, force: true });
  });

  it("pays each speech service once when the coach step fails 14 times and then works", async () => {
    state.coach = NO_CREDIT;
    for (let i = 0; i < 14; i++) await expect(analyseRecording(recording("s1"))).rejects.toThrow("no credits");
    state.coach = null;
    await analyseRecording(recording("s1"));
    expect(state.completed).toBe(1);
    expect(state.paid).toEqual({ azure: 1, others: 1, whisper: 1, speakers: 0 });
  });

  it("pays nothing while OpenAI is known to refuse everything", async () => {
    state.ready = NO_CREDIT;
    for (let i = 0; i < 14; i++) await expect(analyseRecording(recording("s2"))).rejects.toThrow("no credits");
    expect(state.paid).toEqual({ azure: 0, others: 0, whisper: 0, speakers: 0 });
  });

  it("keeps Azure's scoring even when the call audio's transcript fails first", async () => {
    state.othersFails = new Error("Azure Speech error: connection lost");
    state.azureMs = 30; // still running when the other step fails; the try's process would end here
    await expect(analyseRecording(recording("s3"))).rejects.toThrow("connection lost");
    state.othersFails = null;
    await analyseRecording(recording("s3"));
    expect(state.paid.azure).toBe(1);
  });

  it("splits an upload by speaker once, however often its analysis is tried", async () => {
    state.coach = NO_CREDIT;
    const upload = () => processUpload({ userId: "u1", sessionId: "s4", pcm, durationSec: 30, topic: null, source: "meeting" });
    for (let i = 0; i < 3; i++) await expect(upload()).rejects.toThrow("no credits");
    state.coach = null;
    await upload();
    expect(state.paid).toEqual({ azure: 1, others: 0, whisper: 1, speakers: 1 });
  });
});
