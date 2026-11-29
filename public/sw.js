// Talk's service worker: shows the daily reminder as a notification and opens Talk when it is tapped.
// It does nothing else (no offline cache). Registered from Settings when the learner picks notifications.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let msg = {};
  try {
    msg = event.data ? event.data.json() : {};
  } catch {}
  const title = msg.title || "Talk";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: msg.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: msg.tag || "talk",
      data: { url: msg.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin);
  // Only Talk's own pages open from a notification.
  const target = url.origin === self.location.origin ? url.href : self.location.origin + "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const w of windows) {
        if (new URL(w.url).origin === self.location.origin && "navigate" in w) return w.focus().then(() => w.navigate(target));
      }
      return self.clients.openWindow(target);
    }),
  );
});
