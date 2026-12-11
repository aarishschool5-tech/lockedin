// Minimal service worker: shows notifications (including pushes from the server while the app is closed)
// and opens the app when one is tapped.
// It does not cache anything, so app updates work exactly as before.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { title: 'LockedIn', body: e.data ? e.data.text() : '' } }
  e.waitUntil(self.registration.showNotification(d.title || 'LockedIn', { body: d.body || '', tag: d.tag, icon: './icon-192.png', badge: './icon-192.png' }))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus()
      return self.clients.openWindow(self.registration.scope)
    }),
  )
})
