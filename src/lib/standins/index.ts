import { installTestClock } from "./clock";
import { assertStandInsAllowed, standInsOn } from "./guard";

/**
 * Called first thing by the site (src/instrumentation.ts) and the worker (src/worker/index.ts). With TALK_STANDINS=1
 * it refuses to go on anywhere but a local test stack, then starts the test clock. Without it, it does nothing.
 */
export function startStandIns() {
  if (!standInsOn()) return;
  assertStandInsAllowed();
  installTestClock();
  console.warn("[stand-ins] On: stand-in speech, email, Google and clock (end-to-end tests only).");
}
