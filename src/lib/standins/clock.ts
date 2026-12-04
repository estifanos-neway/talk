import fs from "node:fs";
import { assertStandInsAllowed, standInsOn } from "./guard";

/**
 * The test clock: with stand-ins on and TALK_TEST_CLOCK_FILE set, `Date.now()` and `new Date()` in this process run
 * ahead by the number of milliseconds written in that file (the stand-in server writes it when a test moves the clock).
 * The site and the worker read the same file, so both see the same "now". PostgreSQL's own now() is not moved; the
 * app passes its own times for everything a learner's day depends on.
 */
const RealDate = Date;
let offset = 0;
let checkedAt = -Infinity;

function currentOffset(file: string): number {
  const t = RealDate.now();
  if (t - checkedAt > 200) {
    checkedAt = t;
    try {
      offset = Number(fs.readFileSync(file, "utf8").trim()) || 0;
    } catch {
      offset = 0;
    }
  }
  return offset;
}

export function installTestClock() {
  const file = process.env.TALK_TEST_CLOCK_FILE;
  if (!standInsOn() || !file) return;
  assertStandInsAllowed();
  if ((globalThis.Date as unknown as { talkTestClock?: boolean }).talkTestClock) return;
  class TestDate extends RealDate {
    static talkTestClock = true;
    constructor(...args: unknown[]) {
      if (args.length === 0) super(RealDate.now() + currentOffset(file!));
      else super(...(args as [number]));
    }
    static now() {
      return RealDate.now() + currentOffset(file!);
    }
  }
  globalThis.Date = TestDate as unknown as DateConstructor;
}
