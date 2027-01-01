/* Vorlage für den Service Worker. vite.config.ts setzt beim Build Version und Dateiliste ein. */
const PREFIX = 'dnd-combat-tracker-'
const CACHE = PREFIX + '__VERSION__'
const FILES = ['__FILES__']

// Alles vorab laden, damit die App danach ohne Netz startet. Aktiv wird eine neue Version erst auf Wunsch.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))),
  )
})

self.addEventListener('activate', (event) => {
  // Andere Projekte auf derselben Adresse haben eigene Caches, die bleiben stehen
  const clean = async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key)))
    await self.clients.claim()
  }
  event.waitUntil(clean())
})

self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  const answer = async () => {
    const cache = await caches.open(CACHE)
    return (await cache.match(request.mode === 'navigate' ? 'index.html' : request)) ?? fetch(request)
  }
  event.respondWith(answer())
})
