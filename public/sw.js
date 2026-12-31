// Always tries the network first, and keeps a copy so the editor also opens offline.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open("screeny").then((c) => c.put(e.request, copy))); }
      return res;
    }).catch(async () => (await caches.match(e.request)) || Response.error())
  );
});
