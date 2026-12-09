// Service worker do Mare Tenebrosum: guarda o jogo para abrir sem internet.
// Páginas: tenta a rede primeiro (para pegar versões novas) e cai no cache se estiver offline.
// Arquivos do jogo (JS, CSS, imagens, fontes): usa o cache e atualiza em segundo plano.
const CACHE = "mare-tenebrosum-v3";

// Na instalação, baixa a lista de arquivos do build (precache.json) e guarda todos.
const precache = async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(["./", "./index.html", "./manifest.webmanifest"]);
  try {
    const response = await fetch("./precache.json", { cache: "no-store" });
    if (response.ok) await cache.addAll(await response.json());
  } catch {
    // Sem a lista: os arquivos entram no cache à medida que o jogo os usa.
  }
};

self.addEventListener("install", (event) => {
  event.waitUntil(precache());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put("./index.html", copy));
          return response;
        })
        .catch(() => caches.match("./index.html", { ignoreVary: true }))
    );
    return;
  }
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((cached) => {
      const fresh = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached ?? fresh;
    })
  );
});
