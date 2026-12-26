const test = require("node:test");
const assert = require("node:assert");
const { placeFor, pageOf, isSignedOutPage, isSignOut } = require("../src/links.cjs");
const S = "https://talk.estifanos.dev";

test("Talk's pages stay in the window, other sites open in the browser", () => {
  assert.strictEqual(placeFor(`${S}/path`, S), "window");
  assert.strictEqual(placeFor("https://checkout.stripe.com/c/pay", S), "browser");
  assert.strictEqual(placeFor("https://talk.estifanos.dev.evil.example/", S), "browser");
  assert.strictEqual(placeFor("mailto:hello@example.com", S), "browser");
  for (const odd of ["http://talk.estifanos.dev/", "file:///etc/passwd", "javascript:alert(1)", "talkapp://auth", "nonsense"]) assert.strictEqual(placeFor(odd, S), "nowhere", odd);
});

test("a notification opens its own page; anything else opens Today", () => {
  assert.strictEqual(pageOf(`${S}/sessions/1?from=app`, S), "/sessions/1?from=app");
  assert.strictEqual(pageOf("https://elsewhere.example/x", S), "/");
  assert.strictEqual(pageOf(undefined, S), "/");
});

test("knows the site's signed-out pages and its Sign out", () => {
  assert.ok(isSignedOutPage(`${S}/login?next=%2Fpath`) && isSignedOutPage(`${S}/welcome`));
  assert.ok(!isSignedOutPage(`${S}/`) && !isSignedOutPage(`${S}/sessions/login`));
  assert.ok(isSignOut(`${S}/api/logout`) && !isSignOut(`${S}/login`));
});
