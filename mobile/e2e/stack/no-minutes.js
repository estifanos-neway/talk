// Puts the learner EMAIL at their limit (POST /api/standins/minutes, only with stand-ins on).
const res = http.post(`${SITE}/api/standins/minutes`, {
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: EMAIL, leftSec: 0 }),
});
if (res.status >= 300) throw new Error(`minutes stand-in said ${res.status}`);
