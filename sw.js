// Financial Freedom service worker: only receives bill reminders. It caches nothing and does not
// handle fetch, so the app loads and syncs exactly as it did before.

self.addEventListener('push', function (event) {
  var d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = {}; }
  event.waitUntil(self.registration.showNotification(d.title || 'Financial Freedom', {
    body: d.body || 'A bill is due soon.',
    icon: 'icons/icon-192.png',
    tag: 'bills'
  }));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].url.indexOf(self.registration.scope) === 0 && list[i].focus) return list[i].focus();
    }
    return self.clients.openWindow('./');
  }));
});
