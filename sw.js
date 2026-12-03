const CACHE = "sto-v7";
const SHELL = ["./", "index.html", "styles.css", "app.js", "config.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "img/hero.svg", "img/hero2.svg", "img/svc-battery.jpg", "img/svc-diag.jpg", "img/svc-elec.jpg", "img/svc-gen.jpg", "img/svc-install.svg", "img/svc-light.svg", "img/svc-starter.jpg", "img/svc-tire-change.svg", "img/svc-tire-season.svg", "img/svc-wiring.jpg", "img/team-1.svg", "img/team-2.svg", "img/team-3.svg", "img/work-1.svg", "img/work-2.svg", "img/work-3.svg", "img/work-4.svg", "img/work-5.svg", "img/work-6.svg"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Спершу мережа (щоб зміни конфігурації з'являлися одразу), офлайн — з кешу
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request).then(r => r || caches.match("index.html")))
  );
});
