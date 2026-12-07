// The address "Open the Talk app" sends (talkapp://auth?token=...&next=NEXT), made now for the learner whose session
// cookies are SESSION (signed-in-link.sh --session). Its token works for 2 minutes, so make it right before openLink.
// /api/app-auth/done answers with a redirect to talkapp://, which the HTTP client can't follow: it hands it back.
const res = http.get(`${SITE}/api/app-auth/done?next=${encodeURIComponent(NEXT)}`, { headers: { Cookie: SESSION } });
const location = res.headers && (res.headers.location || res.headers.Location);
if (!location || location.indexOf("talkapp://auth?token=") !== 0) {
  throw new Error(`no app sign-in address (${res.status}: ${location || "no redirect"})`);
}
output.link = location;
