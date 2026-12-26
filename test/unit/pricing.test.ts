import { describe, expect, it } from "vitest";
import { doneUrl, pricingHref, safePath, sitePath } from "../../src/lib/billing/paths";
import { isLow, upgradeOffer, type MinutesView } from "../../src/lib/limits/words";

const view = (v: Partial<MinutesView>): MinutesView => ({
  plan: "free",
  planMin: 60,
  usedMin: 0,
  leftMin: 60,
  creditsMin: 0,
  renews: "2026-12-10T12:00:00.000Z",
  firstMonth: true,
  out: false,
  ...v,
});

describe("upgrade prompts", () => {
  it("stays quiet while there are plenty of minutes", () => {
    expect(upgradeOffer(view({ usedMin: 20, leftMin: 40 }))).toBeNull();
    expect(upgradeOffer(view({ plan: "pro", planMin: 150, leftMin: 100 }))).toBeNull();
  });

  it("calls a fifth of the plan low, and always warns at 5 minutes", () => {
    expect(isLow(view({ leftMin: 12 }))).toBe(true);
    expect(isLow(view({ leftMin: 13 }))).toBe(false);
    expect(isLow(view({ planMin: 15, leftMin: 5, firstMonth: false }))).toBe(true);
    expect(isLow(view({ planMin: 15, leftMin: 6, firstMonth: false }))).toBe(false);
    expect(isLow(view({ plan: "pro", planMin: 150, leftMin: 30 }))).toBe(true);
  });

  it("offers a free account Pro, and says when free minutes return", () => {
    const low = upgradeOffer(view({ leftMin: 4 }))!;
    expect(low).toMatchObject({ state: "low", title: "4 minutes left this month.", buy: { item: "pro", label: "Get Pro" } });
    expect(low.message).toBe("After 10 December, free accounts get 15 minutes a month. Pro gives you 150 minutes every month.");
    const out = upgradeOffer(view({ planMin: 15, leftMin: 0, firstMonth: false, out: true }))!;
    expect(out).toMatchObject({ state: "out", buy: { item: "pro" } });
    expect(out.message).toContain("15 free minutes come back on 10 December");
  });

  it("offers a Pro learner the top-up, never Pro again", () => {
    expect(upgradeOffer(view({ plan: "pro", planMin: 150, leftMin: 9 }))!.buy).toEqual({ item: "top-up", label: "Add 75 minutes" });
    const out = upgradeOffer(view({ plan: "pro", planMin: 150, leftMin: 0, out: true }))!;
    expect(out.buy.item).toBe("top-up");
    expect(out.message).toBe("You can still practise your lessons without a score. New minutes arrive on 10 December. You can add 75 minutes now. They never expire.");
  });

  it("leaves guests and unlimited accounts to their own screens", () => {
    expect(upgradeOffer(view({ plan: "guest", planMin: 5, leftMin: 1 }))).toBeNull();
    expect(upgradeOffer(view({ plan: "guest", planMin: 5, leftMin: 0, out: true }))).toBeNull();
    expect(upgradeOffer(view({ plan: "unlimited", planMin: null, leftMin: null }))).toBeNull();
  });
});

describe("coming back after paying", () => {
  it("keeps return links on this site", () => {
    expect(safePath("/path/abc", "/plan")).toBe("/path/abc");
    expect(safePath("//evil.example", "/plan")).toBe("/plan");
    expect(safePath("https://evil.example", "/plan")).toBe("/plan");
    expect(sitePath("/sessions/s1")).toBe("/sessions/s1");
    expect(sitePath(["/x"])).toBeNull();
  });

  it("sends Stripe back to /plan/done with the page the learner was on", () => {
    expect(doneUrl("https://t.test")).toBe("https://t.test/plan/done?session_id={CHECKOUT_SESSION_ID}");
    expect(doneUrl("https://t.test", "/path/ch-1")).toBe("https://t.test/plan/done?session_id={CHECKOUT_SESSION_ID}&next=%2Fpath%2Fch-1");
    expect(doneUrl("https://t.test", "//evil")).toBe("https://t.test/plan/done?session_id={CHECKOUT_SESSION_ID}");
  });

  it("remembers where the pricing page was opened from", () => {
    expect(pricingHref("/path/ch-1")).toBe("/pricing?from=%2Fpath%2Fch-1");
    expect(pricingHref("/pricing")).toBe("/pricing");
    expect(pricingHref(null)).toBe("/pricing");
  });
});
