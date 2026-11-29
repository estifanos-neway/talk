#!/usr/bin/env node
// Placeholder for the background worker (analysis jobs from the queue). Today analysis still runs inside the web
// app; the queue thread replaces this file with the real pg-boss worker. It stays up so compose has the service shape.
console.log("talk worker: no queue yet, idling");
const stop = () => process.exit(0);
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
setInterval(() => {}, 1 << 30);
