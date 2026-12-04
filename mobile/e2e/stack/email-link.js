// The newest email to EMAIL, caught by the stand-in server; output.link is its sign-in link.
const res = http.get(`${STANDIN}/_test/emails/latest?to=${encodeURIComponent(EMAIL)}&wait=20000`);
if (res.status !== 200) throw new Error(`no email for ${EMAIL} (${res.status})`);
const mail = JSON.parse(res.body);
if (!mail.link) throw new Error("the email has no link");
output.link = mail.link;
