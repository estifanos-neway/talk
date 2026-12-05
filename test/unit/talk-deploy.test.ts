import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

/**
 * infra/bin/talk-deploy's gate, with stand-ins for docker and curl: the staging rehearsal must pass before production
 * is touched, the live check on production rolls back a broken deploy, and a rollback skips the rehearsal.
 * The fake docker answers the live check from FAKE_LC_<project> (0 pass, 1 fail, 9 no key) and logs every call.
 */
const SCRIPT = path.resolve(__dirname, "../../infra/bin/talk-deploy");
const hasBash = spawnSync("bash", ["--version"]).status === 0;

let dir = "";
let state = "";
let calls = "";

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "talk-deploy-"));
  state = path.join(dir, "state");
  calls = path.join(dir, "docker.log");
  fs.mkdirSync(path.join(dir, "infra/bin"), { recursive: true });
  fs.mkdirSync(path.join(dir, "fakebin"));
  fs.mkdirSync(state);
  fs.copyFileSync(SCRIPT, path.join(dir, "infra/bin/talk-deploy"));
  fs.writeFileSync(path.join(dir, "infra/bin/talk-backup"), "#!/usr/bin/env bash\necho backup >> \"$FAKE_LOG\"\n", { mode: 0o755 });
  fs.writeFileSync(
    path.join(dir, "fakebin/docker"),
    `#!/usr/bin/env bash
echo "docker $*" >> "$FAKE_LOG"
case "$1" in
  ps) echo "Up 1 minute (healthy)" ;;
  compose)
    if [[ "$*" == *" exec -T web "* ]]; then
      var="FAKE_LC_\${3//-/_}"; rc="\${!var:-0}"
      echo "[live-check] ok    site answers (1 ms)"
      [ "$rc" = 1 ] && echo "[live-check] FAIL  feedback within 150 s: still processing"
      exit "$rc"
    fi ;;
esac
exit 0
`,
    { mode: 0o755 },
  );
  fs.writeFileSync(path.join(dir, "fakebin/curl"), "#!/usr/bin/env bash\nprintf 200\n", { mode: 0o755 });
  fs.writeFileSync(path.join(state, "image-talk.env"), "TALK_IMAGE_TAG=sha-0000000\n");
});

function deploy(env: Record<string, string> = {}, target = "abcdef1234") {
  const r = spawnSync("bash", [path.join(dir, "infra/bin/talk-deploy"), target], {
    env: { PATH: `${path.join(dir, "fakebin")}:${process.env.PATH}`, TALK_STATE_DIR: state, FAKE_LOG: calls, ...env } as unknown as NodeJS.ProcessEnv,
    encoding: "utf8",
  });
  const log = fs.existsSync(calls) ? fs.readFileSync(calls, "utf8") : "";
  return { code: r.status, out: r.stdout + r.stderr, log, live: fs.readFileSync(path.join(state, "image-talk.env"), "utf8").trim() };
}

describe.skipIf(!hasBash)("talk-deploy: rehearsal and live check", () => {
  it("rehearses on staging, then goes live when both live checks pass", () => {
    const r = deploy();
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain("rehearsal passed");
    expect(r.out).toContain("live check passed on talk-staging");
    expect(r.out).toContain("live check passed on talk");
    expect(r.live).toBe("TALK_IMAGE_TAG=sha-abcdef1");
    // Staging is stopped again after the rehearsal; the backup comes after the rehearsal, before the switch.
    expect(r.log).toMatch(/-p talk-staging .* stop/);
    expect(r.log.indexOf("backup")).toBeGreaterThan(r.log.lastIndexOf("-p talk-staging"));
  });

  it("stops before touching production when the rehearsal fails (exit 5)", () => {
    const r = deploy({ FAKE_LC_talk_staging: "1" });
    expect(r.code, r.out).toBe(5);
    expect(r.out).toContain("rehearsal failed on staging: production not touched");
    expect(r.log).not.toContain("backup");
    expect(r.log).not.toMatch(/-p talk .*(run|up)/);
    expect(r.live).toBe("TALK_IMAGE_TAG=sha-0000000");
    expect(fs.readFileSync(path.join(state, "deploys.log"), "utf8")).toMatch(/ talk sha-abcdef1 refused-rehearsal /);
  });

  it("rolls back when the live check fails on production", () => {
    const r = deploy({ FAKE_LC_talk: "1" });
    expect(r.code, r.out).toBe(1);
    expect(r.out).toContain("live check FAILED on talk");
    expect(r.out).toContain("rolled back: sha-0000000 is live and healthy");
    expect(r.live).toBe("TALK_IMAGE_TAG=sha-0000000");
  });

  it("goes ahead, and says so, while no live check key is set up", () => {
    const r = deploy({ FAKE_LC_talk: "9", FAKE_LC_talk_staging: "9" });
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain("live check skipped: no TALK_LIVE_CHECK_KEY for talk-staging");
    expect(r.out).toContain("live check skipped: no TALK_LIVE_CHECK_KEY for talk");
  });

  it("a rollback to a version that was live before skips the rehearsal", () => {
    fs.writeFileSync(path.join(state, "deploys.log"), "2026-12-01T00:00:00Z talk sha-abcdef1 ok 60s\n");
    const r = deploy();
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain("no rehearsal: sha-abcdef1 was live before");
    expect(r.log).not.toContain("talk-staging");
  });
});

describe.skipIf(!hasBash)("talk-deploy: the checkout follows the deployed commit", () => {
  // The temp dir becomes a git checkout at commit A, with commit B on main; deploying B moves it there first.
  function checkoutWithNextCommit() {
    const git = (...args: string[]) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();
    git("init", "-q", "-b", "main");
    git("-c", "user.email=t@e.st", "-c", "user.name=t", "add", "infra");
    git("-c", "user.email=t@e.st", "-c", "user.name=t", "commit", "-q", "-m", "A");
    const a = git("rev-parse", "HEAD");
    fs.writeFileSync(path.join(dir, "infra/next.txt"), "B\n");
    git("-c", "user.email=t@e.st", "-c", "user.name=t", "add", "infra");
    git("-c", "user.email=t@e.st", "-c", "user.name=t", "commit", "-q", "-m", "B");
    const b = git("rev-parse", "HEAD");
    git("remote", "add", "origin", dir);
    git("checkout", "-q", "--detach", a);
    return { a, b, head: () => git("rev-parse", "HEAD") };
  }

  it("moves the checkout to the commit, and keeps it there once live", () => {
    const { b, head } = checkoutWithNextCommit();
    const r = deploy({}, b);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain(`moved to ${b}`);
    expect(head()).toBe(b);
    expect(r.live).toBe(`TALK_IMAGE_TAG=sha-${b.slice(0, 7)}`);
  });

  it("moves it back when the deploy is refused", () => {
    const { a, b, head } = checkoutWithNextCommit();
    const r = deploy({ FAKE_LC_talk_staging: "1" }, b);
    expect(r.code, r.out).toBe(5);
    expect(r.out).toContain("moved back");
    expect(head()).toBe(a);
  });

  it("leaves a checkout with local changes alone", () => {
    const { a, b, head } = checkoutWithNextCommit();
    fs.appendFileSync(path.join(dir, "infra/bin/talk-backup"), "# local edit\n");
    const r = deploy({}, b);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain("has local changes");
    expect(head()).toBe(a);
  });
});

it("talk-deploy is valid bash", () => {
  if (hasBash) execFileSync("bash", ["-n", SCRIPT]);
});
