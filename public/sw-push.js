// Gestione delle notifiche push dentro il service worker (importato da Workbox).
self.addEventListener('push', (event) => {
  let data = { title: 'Sfide Nuoto', body: "Novità sulla sfida della settimana!" };
  try {
    data = event.data ? JSON.parse(event.data.text()) : data;
  } catch (_) {}
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: 'sfide',
      renotify: true,
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow('/');
    }),
  );
});
