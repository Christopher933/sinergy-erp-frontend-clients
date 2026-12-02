/*
 * Service worker de Pólux (PWA ligera).
 *
 * A propósito NO guarda en caché la app ni el API: todo se carga de la red como
 * siempre, así las versiones nuevas llegan con el aviso que ya existe
 * (AppUpdateService + app-version.json) y nunca se ven datos viejos.
 *
 * Solo hace dos cosas:
 *  1. Permite instalar la app (ícono en Android, iOS y escritorio).
 *  2. Si una navegación falla por falta de internet, muestra /offline.html.
 */
const OFFLINE_CACHE = 'pollux-offline-v1';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(OFFLINE_CACHE).then((cache) => cache.add(new Request(OFFLINE_URL, { cache: 'reload' }))),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== OFFLINE_CACHE).map((key) => caches.delete(key))),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Solo navegaciones (abrir/recargar páginas). Assets y API pasan directo a la red.
  if (event.request.mode !== 'navigate') return;

  event.respondWith(
    fetch(event.request).catch(async () => {
      const cache = await caches.open(OFFLINE_CACHE);
      return (await cache.match(OFFLINE_URL)) || Response.error();
    }),
  );
});
