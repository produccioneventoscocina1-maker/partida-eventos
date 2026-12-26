// Guarda la propia web en el dispositivo para que abra sin conexión.
// Con conexión siempre se pide la versión nueva; solo si falla la red se usa la guardada.
const CACHE = "partida-web-v1";
const BASE = self.registration.scope;

async function guardarWeb() {
  const cache = await caches.open(CACHE);
  const r = await fetch(BASE, { cache: "no-store" });
  if (!r.ok) return;
  const html = await r.clone().text();
  await cache.put(BASE, r);
  const rutas = new Set([...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => new URL(m[1], BASE).href));
  // Los archivos llevan huella en el nombre: si ya están guardados, no se vuelven a bajar.
  await Promise.all([...rutas].map(async (u) => ((await cache.match(u)) ? null : cache.add(u).catch(() => {}))));
  // Quita lo viejo: lo que ya no cuelga de la página actual.
  for (const req of await cache.keys()) {
    if (req.url !== BASE && !rutas.has(req.url)) await cache.delete(req);
  }
}

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(guardarWeb().catch(() => {}));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const n of await caches.keys()) if (n !== CACHE && n.startsWith("partida-web-")) await caches.delete(n);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(BASE)) return; // solo la propia web

  if (req.mode === "navigate") {
    // La página: primero la red (así siempre es la última versión); sin red, la guardada.
    // «no-cache» obliga a preguntar al servidor si hay versión nueva: GitHub Pages deja guardar la página 10 minutos
    // y sin esto, justo después de publicar, se seguía abriendo la versión anterior.
    e.respondWith(
      fetch(req, { cache: "no-cache" })
        .then((r) => {
          if (r.ok) {
            const copia = r.clone();
            e.waitUntil(guardarWeb().catch(() => caches.open(CACHE).then((c) => c.put(BASE, copia))));
          }
          return r;
        })
        .catch(async () => (await caches.match(BASE)) || Response.error()),
    );
    return;
  }

  // Archivos de /assets: llevan huella en el nombre, así que la copia guardada nunca queda vieja.
  e.respondWith(
    caches.match(req).then(
      (guardado) =>
        guardado ||
        fetch(req).then((r) => {
          if (r.ok) {
            const copia = r.clone();
            e.waitUntil(caches.open(CACHE).then((c) => c.put(req, copia)));
          }
          return r;
        }),
    ),
  );
});