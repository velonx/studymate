// StudyMate service worker: makes the app shell load offline.
//
// It deliberately never caches /api responses. Student data is kept offline by the
// app itself (and wiped on sign-out), so a shared device never serves one student's
// data from this cache to another.
const SHELL = "studymate-shell-v1";
const RUNTIME = "studymate-runtime-v1";
const PRECACHE = ["/index.html", "/manifest.webmanifest", "/favicon.svg", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== RUNTIME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin && url.pathname.startsWith("/api/")) return; // never cache private data
  if (url.pathname.startsWith("/.well-known/")) return; // app verification files: always from the server

  // Pages: network first so deploys show up immediately; the cached shell when offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          if (res.ok) caches.open(SHELL).then((c) => c.put("/index.html", copy));
          return res;
        })
        .catch(() => caches.match("/index.html")),
    );
    return;
  }

  // Hashed build assets never change: cache first.
  if (url.origin === self.location.origin && url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(RUNTIME).then((c) => c.put(request, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Fonts and icons: serve cached, refresh in the background.
  if (url.origin === self.location.origin || url.hostname.endsWith("fonts.googleapis.com") || url.hostname.endsWith("fonts.gstatic.com")) {
    event.respondWith(
      caches.open(RUNTIME).then((cache) =>
        cache.match(request).then((hit) => {
          const network = fetch(request)
            .then((res) => {
              if (res.ok || res.type === "opaque") cache.put(request, res.clone());
              return res;
            })
            .catch(() => hit || Response.error());
          return hit || network;
        }),
      ),
    );
  }
});

// Task reminders (Web Push). The server sends {title, body, tag, url}.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { /* fall back to the defaults below */ }
  event.waitUntil(
    self.registration.showNotification(data.title || "StudyMate", {
      body: data.body || "",
      tag: data.tag, // a newer reminder for the same task replaces the old one
      icon: "/icon-192.png",
      badge: "/favicon.svg",
      data: { url: data.url || "/dashboard" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/dashboard", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      return open ? open.focus().then((w) => ("navigate" in w ? w.navigate(target) : w)) : self.clients.openWindow(target);
    }),
  );
});
