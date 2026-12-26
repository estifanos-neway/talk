import path from "node:path";
import { describe, expect, it } from "vitest";
import { SITE_URL } from "@/lib/legal/site";
import { planMove, readRepo } from "../../scripts/move-domain.mjs";

const FIRST = "talk.estifanos.dev";
const OLD = new URL(SITE_URL).host;
const files = readRepo(path.resolve(__dirname, "../..")) as Record<string, string>;

/** Lines in code that name `host`, other than the ones that keep old links and apps working. */
const naming = (host: string, from: Record<string, string>) =>
  Object.entries(from)
    .filter(([f]) => /^(src|desktop\/src|mobile\/(www|capacitor)|admin\/(src|deploy)|infra\/bin)/.test(f))
    .flatMap(([f, text]) => text.split("\n").filter((l) => l.includes(host) && !l.includes("former address")).map((l) => `${f}: ${l.trim()}`));

it.skipIf(OLD === FIRST)("no code uses the first address any more", () => {
  expect(naming(FIRST, files)).toEqual([]);
});

// Until the move has happened.
describe.runIf(OLD === FIRST)("writing a new domain into the repository", () => {
  const changed = OLD === FIRST ? (planMove(files, "talk.example") as Record<string, string>) : {};

  it("leaves the old name only on lines that keep old links and apps working", () => {
    const left = naming(OLD, { ...files, ...changed });
    expect(left).toEqual([]);
  });

  it("changes the site, both apps and the contact address", () => {
    expect(changed["src/lib/legal/site.ts"]).toContain('SITE_URL = "https://talk.example"');
    expect(changed["src/lib/legal/site.ts"]).toContain('"hello@talk.example"');
    expect(changed["desktop/src/settings.cjs"]).toContain('|| "https://talk.example"');
    expect(changed["desktop/src/settings.cjs"]).toContain(`["https://${OLD}"]; // former address`);
    expect(changed["mobile/capacitor.config.js"]).toContain('|| "https://talk.example"');
    expect(changed["src/lib/site-address.ts"]).toBeUndefined();
  });

  it("knows today's address as a former one, so nothing has to be added on the day", () => {
    expect(files["src/lib/site-address.ts"]).toContain(`"${OLD}", // former address`);
  });

  it("keeps the web server answering on the old names", () => {
    expect(changed["infra/caddy/talk.caddy"]).toMatch(new RegExp(`^talk\\.example, ${OLD} \\{$`, "m"));
    expect(changed["infra/caddy/talk.caddy"]).toMatch(/^www\.talk\.example \{$/m);
    expect(changed["infra/caddy/staging.caddy"]).toMatch(new RegExp(`^staging\\.talk\\.example, staging\\.${OLD} \\{$`, "m"));
    expect(changed["infra/caddy/admin.caddy"]).toMatch(new RegExp(`^admin\\.${OLD} \\{\\n\\tredir https://admin\\.talk\\.example\\{uri\\} permanent$`, "m"));
  });

  it("refuses anything but a plain domain", () => {
    for (const bad of ["https://talk.example", "www.talk.example", "talk", "talk.example/", OLD]) expect(() => planMove(files, bad), bad).toThrow();
  });
});
