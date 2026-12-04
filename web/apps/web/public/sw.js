// Service Worker para PWA Mayorista / Catálogo
// Siempre va primero a la red: la app instalada recibe cada actualización del servidor apenas se publica.
// Lo único guardado en el teléfono es la página «Sin conexión», para no mostrar un error del navegador.
const CACHE_NAME = 'mayoristas-pwa-v2';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.add(new Request(OFFLINE_URL, { cache: 'reload' }))).catch(() => undefined));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // Las pantallas: red primero; sin conexión, la página «Sin conexión». El resto (datos, imágenes): directo a la red.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error())
    );
  }
});

// Evento Push (Notificaciones Web Push en segundo plano / app cerrada)
self.addEventListener('push', (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data = { body: event.data.text() };
    }
  }

  const title = data.title || 'Nuevo mensaje de WhatsApp';
  const options = {
    body: data.body || 'Has recibido un nuevo mensaje en el centro de atención.',
    icon: data.icon || '/api/icon',
    badge: data.badge || '/api/icon',
    vibrate: [200, 100, 200],
    data: {
      url: data.url || '/app/whatsapp',
      ...(data.data || {}),
    },
    tag: data.messageId || 'whatsapp-notification',
    renotify: true,
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Click en la notificación (Navegación / foco a la conversación)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/app/whatsapp';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Si ya hay una ventana abierta del sistema, enfocarla
      for (const client of clientList) {
        if ('focus' in client) {
          if (client.url.includes('/app/whatsapp')) {
            return client.focus().then(() => {
              if ('navigate' in client && targetUrl !== client.url) {
                return client.navigate(targetUrl);
              }
            });
          }
        }
      }
      // Si no está abierta, abrir una nueva ventana
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});