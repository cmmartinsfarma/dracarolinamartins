/* Quebra-Nozes 2026 — cache mínimo da lembrança */
const CACHE = "qn-2026-v14";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/carolina.webp",
  "./assets/logo.png?v=3",
  "./assets/liberte-dance-studio.png",
  "./assets/nutcracker-ultra.webp",
  "./assets/icon-180.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Só grava no cache respostas válidas e do próprio domínio, para nunca
// cachear páginas de erro (404/500) ou respostas opacas.
function isCacheable(response) {
  return !!response && response.ok && response.type === "basic";
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  // HTML: rede primeiro, cache como reserva (para atualizar fotos e textos).
  // A tela de bloqueio ("X-QN-Locked") nunca entra no cache: senão quem já
  // ativou o presente receberia o bloqueio ao abrir a página offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const locked = response.headers.get("X-QN-Locked") === "1";
          if (isCacheable(response) && !locked) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put("./index.html", copy));
          }
          return response;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  // Assets: cache primeiro
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (isCacheable(response)) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
