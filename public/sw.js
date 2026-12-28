// Workout OS service worker. A new version waits until the app asks it to take over, so it never interrupts a workout.
const VERSION = '5.5.1'
const CACHE = 'workout-os-v5.5.1'
const FILES = ['/', '/manifest.json', ...(self.__PRECACHE || [])] // the build fills __PRECACHE with every app file

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => {})))))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('message', (e) => {
  if (e.data?.type === 'version') e.ports[0]?.postMessage(VERSION)
  if (e.data?.type === 'activate') self.skipWaiting()
})
const save = (r, res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(r, copy)) } return res }

self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url)
  if (r.method !== 'GET' || u.origin !== self.location.origin || u.pathname.startsWith('/api/')) return // Supabase and the Garmin sync are never intercepted
  if (u.pathname.startsWith('/assets/') || u.pathname.startsWith('/anatomy/')) { // these never change within a version
    e.respondWith(caches.match(r).then((m) => m || fetch(r).then((res) => save(r, res))))
  } else if (r.mode === 'navigate') { // newest page when the network is quick, the saved one when it is slow or gone
    const net = fetch(r).then((res) => save(new Request('/'), res)), slow = new Promise((_, no) => setTimeout(() => no(new Error('slow')), 3000))
    e.respondWith(Promise.race([net, slow]).catch(() => caches.match('/').then((m) => m || net)))
  } else e.respondWith(fetch(r).then((res) => save(r, res)).catch(() => caches.match(r)))
})
