import { describe, expect, it } from "vitest";
import { isOurFailure, MESSAGES, providerOutage } from "@/lib/jobs/errors";
import { pauseDelayMs } from "@/lib/jobs/worker";

describe("provider outages", () => {
  it("knows an account problem from a passing failure", () => {
    expect(providerOutage("429 You have no credits remaining. Add credits to continue using the API at https://platform.openai.com/settings/organization/billing/.")).toBe("openai");
    expect(providerOutage("429 You exceeded your current quota, please check your plan and billing details.")).toBe("openai");
    expect(providerOutage('{"error":{"code":"insufficient_quota"}}')).toBe("openai");
    expect(providerOutage("401 Incorrect API key provided: sk-...")).toBe("openai");
    expect(providerOutage("Azure Speech: 401 Unauthorized")).toBe("azure");
    expect(providerOutage("Azure Speech: quota exceeded")).toBe("azure");
    expect(providerOutage("OpenAI: 500")).toBeNull();
    expect(providerOutage("Azure: 503")).toBeNull();
    expect(providerOutage("429 Rate limit reached for requests")).toBeNull();
  });

  it("waits longer each time a paused job is tried, up to two hours", () => {
    expect(pauseDelayMs(1)).toBe(10 * 60_000);
    expect(pauseDelayMs(2)).toBe(20 * 60_000);
    expect(pauseDelayMs(4)).toBe(80 * 60_000);
    expect(pauseDelayMs(9)).toBe(2 * 3600_000);
  });

  it("tells our failures from the recording's own", () => {
    expect(isOurFailure(MESSAGES.ours)).toBe(true);
    expect(isOurFailure("No speech from you was detected.")).toBe(false);
    expect(isOurFailure(null)).toBe(false);
  });
});
