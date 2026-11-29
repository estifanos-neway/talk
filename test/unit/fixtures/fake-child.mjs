// Stands in for dist/worker.mjs in tests of the child-process runner: `--run-job <user> <mode>` where mode says
// what to do: ok, learner (a recording problem), crash (exit without a result), or hang (never ends).
const [, , flag, , mode] = process.argv;
if (flag !== "--run-job") process.exit(2);
const send = (m, code) => process.send(m, () => process.exit(code));
if (mode === "ok") send({ ok: true }, 0);
else if (mode === "learner") send({ ok: false, learner: true, message: "No speech from you was detected." }, 1);
else if (mode === "crash") process.exit(3);
else setInterval(() => {}, 1000);
