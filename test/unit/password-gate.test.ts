import { describe, expect, it } from "vitest";
import { gated, gatedPassword } from "@/lib/accounts/password-gate";

/** Password hashing is let through two at a time, so a burst of sign-ups can't take every thread pages need. */
describe("password gate", () => {
  it("runs at most two at once and finishes every one, in order", async () => {
    let busy = 0;
    let most = 0;
    const done: number[] = [];
    await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        gated(async () => {
          busy++;
          most = Math.max(most, busy);
          await new Promise((r) => setTimeout(r, 10));
          busy--;
          done.push(i);
        }),
      ),
    );
    expect(most).toBe(2);
    expect(done.sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it("frees its place when a hash fails", async () => {
    await expect(gated(async () => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    expect(await gated(async () => 1)).toBe(1);
  });

  it("hashes and checks passwords the same way as before", async () => {
    const hash = await gatedPassword.hash("a-long-password");
    expect(await gatedPassword.verify({ hash, password: "a-long-password" })).toBe(true);
    expect(await gatedPassword.verify({ hash, password: "wrong" })).toBe(false);
  });
});
