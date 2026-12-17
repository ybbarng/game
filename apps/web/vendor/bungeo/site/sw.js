// 빌드가 만든 파일이다. 고치려면 web/scripts/service-worker.ts를 고친다.
const PREFIX = "bungeo-";
const CACHE = PREFIX + "3f9130e4ea93";
const PRECACHE = ["./apple-touch-icon.png","./assets/glint-DaAoa-qR.png","./assets/glint-hdr-H-Y7KFNq.avif","./assets/index-FzsVeOjW.js","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./index.html","./manifest.webmanifest"];
const PAGE = "./index.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith(req.mode === "navigate" ? pageFirst(req) : cacheFirst(req));
});

async function pageFirst(req) {
  const cache = await caches.open(CACHE);
  const cached = (await cache.match(req, { ignoreSearch: true })) || (await cache.match(PAGE));
  const network = fetch(req).then((res) => {
    if (res.ok) void cache.put(PAGE, res.clone());
    // 서버가 잠깐 아프면 옛 페이지라도 연다. 404·넘겨주기는 서버 뜻대로 둔다.
    return res.status >= 500 && cached ? cached : res;
  });
  if (!cached) return network;
  const late = new Promise((done) => setTimeout(() => done(cached), 4000));
  return Promise.race([network.catch(() => cached), late]);
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) void cache.put(req, res.clone());
  return res;
}
