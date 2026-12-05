import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

/**
 * infra/bin/talk-nightly with stand-ins for docker, curl and talk-say: what it checks, what it writes, and that a
 * failure goes to Slack once. The fake docker answers each script from FAKE_<what>_<project>.
 */
const SCRIPT = path.resolve(__dirname, "../../infra/bin/talk-nightly");
const hasBash = spawnSync("bash", ["--version"]).status === 0;
let dir = "";
let state = "";

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "talk-nightly-"));
  state = path.join(dir, "state");
  fs.mkdirSync(path.join(dir, "infra/bin"), { recursive: true });
  fs.mkdirSync(path.join(dir, "fakebin"));
  fs.mkdirSync(state);
  fs.copyFileSync(SCRIPT, path.join(dir, "infra/bin/talk-nightly"));
  fs.writeFileSync(path.join(state, "image-talk.env"), "TALK_IMAGE_TAG=sha-1234567\n");
  fs.writeFileSync(
    path.join(dir, "fakebin/docker"),
    `#!/usr/bin/env bash
echo "docker $*" >> "$FAKE_LOG"
p="\${3//-/_}"
if [[ "$*" == *" exec -T web "* ]]; then
  case "$*" in
    *live-check*) v="FAKE_LC_$p"; rc="\${!v:-0}"; echo "[live-check] ok    feedback within 180 s: done after 41 s (1 ms)"; [ "$rc" = 1 ] && echo "[live-check] FAIL  the feedback is about what was said: the transcript lacks: onboarding"; exit "$rc" ;;
    *google-keys*) v="FAKE_GK_$p"; rc="\${!v:-0}"; [ "$rc" = 1 ] && echo "[google-keys] Google refused the keys: invalid_client (The OAuth client was not found.)" || echo "[google-keys] ok"; exit "$rc" ;;
    *stripe-check*) v="FAKE_SC_$p"; rc="\${!v:-0}"; [ "$rc" = 1 ] && echo "[stripe-check] FAIL  paying for Pro puts the learner on Pro: the plan is still free after 90 s"; exit "$rc" ;;
    *email-check*) v="FAKE_EC_$p"; rc="\${!v:-0}"; [ "$rc" = 1 ] && echo "[email-check] FAIL  the verification email arrives within 180 s: nothing arrived" || echo "[email-check] ok    the verification email arrives within 180 s: \"Check your email\" after 6 s (1 ms)"; exit "$rc" ;;
    *staging-clean*) echo "[staging-clean] removed 3 test accounts"; exit 0 ;;
  esac
fi
exit 0
`,
    { mode: 0o755 },
  );
  fs.writeFileSync(path.join(dir, "fakebin/curl"), "#!/usr/bin/env bash\nprintf 200\n", { mode: 0o755 });
  fs.writeFileSync(path.join(dir, "fakebin/pgrep"), "#!/usr/bin/env bash\nexit 1\n", { mode: 0o755 });
  fs.writeFileSync(path.join(dir, "say"), '#!/usr/bin/env bash\necho "$*" >> "$FAKE_SAID"\n', { mode: 0o755 });
});

function nightly(env: Record<string, string> = {}) {
  const said = path.join(dir, "said.log");
  const r = spawnSync("bash", [path.join(dir, "infra/bin/talk-nightly")], {
    env: { PATH: `${path.join(dir, "fakebin")}:${process.env.PATH}`, TALK_STATE_DIR: state, TALK_SAY: path.join(dir, "say"), FAKE_LOG: path.join(dir, "docker.log"), FAKE_SAID: said, ...env } as unknown as NodeJS.ProcessEnv,
    encoding: "utf8",
  });
  return {
    code: r.status,
    out: r.stdout + r.stderr,
    last: JSON.parse(fs.readFileSync(path.join(state, "nightly.json"), "utf8")),
    said: fs.existsSync(said) ? fs.readFileSync(said, "utf8") : "",
    docker: fs.readFileSync(path.join(dir, "docker.log"), "utf8"),
  };
}

describe.skipIf(!hasBash)("talk-nightly", () => {
  it("runs every check on staging with the live version, writes the result, stops staging, says nothing when all pass", () => {
    const r = nightly();
    expect(r.code, r.out).toBe(0);
    expect(r.last.ok).toBe(true);
    expect(r.last.version).toBe("sha-1234567");
    expect(r.last.checks.map((c: { name: string; result: string }) => `${c.name}: ${c.result}`)).toEqual([
      "staging starts: ok",
      "real speech and AI feedback: ok",
      "payments in Stripe's test mode: ok",
      "a real sign-up email arrives and verifies: ok",
      "Google accepts staging's sign-in keys: ok",
      "Google accepts production's sign-in keys: ok",
      "staging test accounts cleared: ok",
    ]);
    expect(r.docker).toMatch(/-p talk-staging .* stop/);
    expect(r.said).toBe("");
  });

  it("a failure is reported once to Slack with what failed", () => {
    const r = nightly({ FAKE_GK_talk: "1", FAKE_LC_talk_staging: "1" });
    expect(r.code, r.out).toBe(1);
    expect(r.last.ok).toBe(false);
    expect(r.said.trim().split("\n")).toHaveLength(1);
    expect(r.said).toMatch(/^needs-you --text Nightly check with the real services failed on sha-1234567: /);
    expect(r.said).toContain("Google accepts production's sign-in keys: Google refused the keys: invalid_client");
    expect(r.said).toContain("the transcript lacks: onboarding");
  });

  it("reports a failed payment check, and skips it without a Stripe key", () => {
    const failed = nightly({ FAKE_SC_talk_staging: "1" });
    expect(failed.code, failed.out).toBe(1);
    expect(failed.said).toContain("payments in Stripe's test mode: [stripe-check] FAIL  paying for Pro puts the learner on Pro");
    const skipped = nightly({ FAKE_SC_talk_staging: "9" });
    expect(skipped.code, skipped.out).toBe(0);
    expect(skipped.last.checks[2]).toMatchObject({ name: "payments in Stripe's test mode", result: "skipped" });
  });

  it("reports a missing email, and skips the check without a test inbox", () => {
    const failed = nightly({ FAKE_EC_talk_staging: "1" });
    expect(failed.code, failed.out).toBe(1);
    expect(failed.said).toContain("a real sign-up email arrives and verifies: [email-check] FAIL  the verification email arrives within 180 s: nothing arrived");
    const skipped = nightly({ FAKE_EC_talk_staging: "9" });
    expect(skipped.code, skipped.out).toBe(0);
    expect(skipped.last.checks[3]).toMatchObject({ name: "a real sign-up email arrives and verifies", result: "skipped" });
  });

  it("without the live check key, that check is skipped and the rest still runs", () => {
    const r = nightly({ FAKE_LC_talk_staging: "9" });
    expect(r.code, r.out).toBe(0);
    expect(r.last.checks[1]).toMatchObject({ name: "real speech and AI feedback", result: "skipped" });
  });
});
