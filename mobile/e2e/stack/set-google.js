// The account the stand-in Google signs in as on the next Continue (e2e/README.md, POST /_test/google).
const res = http.post(`${STANDIN}/_test/google`, {
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: EMAIL, name: "App Tester" }),
});
if (res.status >= 300) throw new Error(`stand-in Google said ${res.status}`);
