/**
 * Where an address opened from Talk's window belongs: Talk's own pages stay in the window, everything else (payment,
 * Google, links in texts) goes to the browser, and odd schemes go nowhere.
 */
function placeFor(url, server) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return "nowhere";
  }
  if (u.origin === new URL(server).origin) return "window";
  return u.protocol === "https:" || u.protocol === "mailto:" ? "browser" : "nowhere";
}

/** The page behind an address of Talk's site, e.g. "/sessions/1?x=2". Anything else opens Today. */
function pageOf(url, server) {
  if (!url || placeFor(url, server) !== "window") return "/";
  const u = new URL(url);
  return u.pathname + u.search;
}

const pathOf = (url) => {
  try {
    return new URL(url).pathname;
  } catch {
    return "";
  }
};
/** The site sends people without a session to these pages. */
const isSignedOutPage = (url) => /^\/(login|welcome)\/?$/.test(pathOf(url));
/** The site menu's Sign out. */
const isSignOut = (url) => pathOf(url) === "/api/logout";

module.exports = { placeFor, pageOf, isSignedOutPage, isSignOut };
