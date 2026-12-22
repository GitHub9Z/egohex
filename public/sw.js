/* EgoHex PWA service worker — installability + Web Push */
const CACHE = 'egohex-shell-v2'
const SHELL = [
  '/', '/landing.css?v=2', '/landing.js?v=2', '/ink.svg',
  '/favicon.svg', '/pwa/icon-192.png', '/apple-touch-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL).catch(() => undefined)).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('egohex-shell-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok && url.pathname === '/') {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(request, copy))
        }
        return res
      })
      .catch(() => caches.match(request).then((r) => r || caches.match('/'))),
  )
})

self.addEventListener('push', (event) => {
  let data = { title: 'EgoHex', body: '你有新私信', url: '/' }
  try {
    if (event.data) {
      const parsed = event.data.json()
      data = { ...data, ...parsed }
    }
  } catch {
    const text = event.data?.text()
    if (text) data.body = text
  }

  event.waitUntil(
    self.registration.showNotification(data.title || 'EgoHex', {
      body: data.body || '',
      icon: '/pwa/icon-192.png',
      badge: '/favicon.svg',
      tag: data.tag || 'egohex-dm',
      renotify: true,
      data: { url: data.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = event.notification.data?.url || '/'
  const urlToOpen = new URL(path, self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (!client.url.startsWith(self.location.origin)) continue
        if ('navigate' in client && typeof client.navigate === 'function') {
          return client.navigate(urlToOpen).then(() => client.focus())
        }
        if ('focus' in client) {
          client.focus()
          return client.postMessage({ type: 'egohex-dm-open', url: path })
        }
      }
      return self.clients.openWindow(urlToOpen)
    }),
  )
})
