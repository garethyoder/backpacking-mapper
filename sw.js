"use strict";
// Keeps the app itself on the phone, so that it opens with no service. Map tiles are in offline.js.
// Publishing puts the version in here (server/publish.js). Without one, as on a developer's computer, the server is asked first.
const VERSION = "dev";
const OURS = "backpacking-mapper-"; // other sites under the same address have files here too
const NAME = `${OURS}${VERSION}`;
const FILES = ["./", "style.css", "vendor/maplibre-gl.css", "vendor/maplibre-gl.js", "data/trails.js", "data/profiles.js", "data/points.js", "data/sides.js", "data/states.js", "data/popularity.js", "data/near-pa.js", "data/near-ny.js", "data/near-nj.js", "data/near-md.js", "data/near-wv.js", "data/near-oh.js", "data/near-links.js", "join.js", "data/guide.js", "data/towns.js",
  "cloud.js", "el.js", "blaze.js", "measure.js", "ahead.js", "store.js", "trips.js", "reviews.js", "offline.js", "backup.js", "install.js", "trail.js", "highlights.js", "fly.js", "report.js", "ask.js", "app.js", "settings.js", "record.js", "plan.js", "walk.js", "practice.js", "phone.js", "sync.js", "account.js",
  "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", (e) => e.waitUntil(caches.open(NAME).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" }))))));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(OURS) && name !== NAME) await caches.delete(name);
  await self.clients.claim();
})()));
// A new version waits until someone says yes to it.
self.addEventListener("message", (e) => { if (e.data === "update") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  const kept = async () => (await caches.open(NAME)).match(e.request.mode === "navigate" ? "./" : e.request, { ignoreSearch: true });
  e.respondWith((async () => {
    if (VERSION === "dev") return fetch(e.request).catch(async () => (await kept()) ?? Response.error());
    return (await kept()) ?? fetch(e.request);
  })());
});
