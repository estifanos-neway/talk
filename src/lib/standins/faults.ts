import fs from "node:fs";
import { currentUsageUserId } from "../usage";
import { standInsOn } from "./guard";

/**
 * Outages on demand, for end-to-end tests: the stand-in AI and speech fail the way the real providers do, for one
 * learner at a time (so journeys running side by side don't disturb each other). A test asks the stand-in server
 * (POST /_test/faults), which writes TALK_STANDIN_FAULTS_FILE: { "<userId>": { "llm": "<fault>", "speech": "<fault>" } }.
 *
 *   llm:    "quota"  OpenAI's out-of-credit answer (Talk pauses the recording and alerts the owner)
 *           "error"  a server error (retried)
 *           "slow"   answers after 20 seconds
 *   speech: "quota"  Azure's quota answer (paused)
 *           "down"   the service can't be reached (retried)
 *           "slow"   answers after 20 seconds
 */
export type Fault = "quota" | "error" | "down" | "slow";

let cache: { at: number; value: Record<string, { llm?: Fault; speech?: Fault }> } = { at: -Infinity, value: {} };

function read() {
  const file = process.env.TALK_STANDIN_FAULTS_FILE;
  if (!file) return {};
  if (Date.now() - cache.at > 200) {
    try {
      cache = { at: Date.now(), value: JSON.parse(fs.readFileSync(file, "utf8")) };
    } catch {
      cache = { at: Date.now(), value: {} };
    }
  }
  return cache.value;
}

export function faultFor(service: "llm" | "speech"): Fault | null {
  if (!standInsOn()) return null;
  const userId = currentUsageUserId();
  if (!userId) return null;
  return read()[userId]?.[service] ?? null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Throws (or waits) as the real provider would. Messages are the providers' own words, which Talk recognises. */
export async function actOnFault(service: "llm" | "speech") {
  const fault = faultFor(service);
  if (!fault) return;
  if (fault === "slow") return sleep(20_000);
  if (service === "llm") {
    if (fault === "quota") throw new Error("429 You exceeded your current quota, please check your plan and billing details. (insufficient_quota) [stand-in openai]");
    throw new Error("500 The server had an error while processing your request. [stand-in openai]");
  }
  if (fault === "quota") throw new Error("Azure Speech error: 403 Quota exceeded for this subscription. [stand-in]");
  throw new Error("Azure Speech failed to start: Unable to contact server. [stand-in]");
}
