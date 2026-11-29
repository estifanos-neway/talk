import { describe, expect, it } from "vitest";
import { runHealthChecks } from "@/lib/health";

describe("runHealthChecks", () => {
  it("is ok when every check passes", async () => {
    const r = await runHealthChecks({ a: async () => {}, b: async () => {} });
    expect(r.ok).toBe(true);
    expect(r.checks.a.ok).toBe(true);
  });

  it("reports the failing check without throwing", async () => {
    const r = await runHealthChecks({
      good: async () => {},
      bad: async () => {
        throw new Error("connection refused");
      },
    });
    expect(r.ok).toBe(false);
    expect(r.checks.bad).toMatchObject({ ok: false, error: "connection refused" });
    expect(r.checks.good.ok).toBe(true);
  });
});
