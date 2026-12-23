// 凡几 · 离线缓存：壳与静态资源走缓存，/api 永远走网络
const C = 'fanji-v5-20261222'
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg']).catch(() => {}))) })
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.pathname.includes('/api/')) return
  e.respondWith(fetch(e.request).then(r => { if (r.ok && u.origin === location.origin) { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)) } return r }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))))
})
