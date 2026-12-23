// Serves the app from the cache so it works offline. User files never pass through here.
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = [SHELL_CACHE, OCR_CACHE];
      const old = (await caches.keys()).filter(
        (name) => /^(shell|ocr)-/.test(name) && !keep.includes(name),
      );
      await Promise.all(old.map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

async function respond(request) {
  const { pathname, origin } = new URL(request.url);
  const isOcr = pathname.startsWith(OCR_PREFIX);
  const cache = await caches.open(isOcr ? OCR_CACHE : SHELL_CACHE);
  const key = request.mode === "navigate" ? HOME : origin + pathname;
  const cached = await cache.match(key, { ignoreVary: true });
  // A copy has no URL of its own, so a worker keeps the URL it was started with.
  // The export worker reads its settings from that URL.
  if (cached) return new Response(cached.body, cached);
  const response = await fetch(request);
  if (isOcr && response.ok) await cache.put(key, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin) return;
  // The worker covers the whole site, because its web workers are loaded from outside
  // /pdf, but only /pdf is this app's page. Other pages on the site are left alone.
  if (request.mode === "navigate" && pathname !== HOME && !pathname.startsWith(`${HOME}/`)) return;
  event.respondWith(respond(request));
});
