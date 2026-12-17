/* Service worker del panel Street Dog.
 *
 * Solo sirve para que el panel se pueda instalar como app y para mostrar las
 * notificaciones push. NO intercepta pedidos ni guarda nada en caché: así nunca
 * queda una versión vieja del panel y no interfiere con Cloudflare Access.
 *
 * Contenido de cada push (JSON): { title, body, url, tag, alta }.
 */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let aviso = {};
  try {
    aviso = event.data ? event.data.json() : {};
  } catch {
    aviso = { body: event.data ? event.data.text() : '' };
  }
  const titulo = aviso.title || 'Street Dog';
  event.waitUntil(
    self.registration.showNotification(titulo, {
      body: aviso.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      tag: aviso.tag || undefined,
      renotify: Boolean(aviso.tag),
      requireInteraction: Boolean(aviso.alta),
      data: { url: aviso.url || '/' },
    })
  );
});

// Tocar la notificación: usa una ventana del panel si ya hay una abierta; si no, abre una.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const destino = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const v of ventanas) {
      if (new URL(v.url).origin === self.location.origin) {
        try {
          await v.focus();
          await v.navigate(destino);
          return;
        } catch {
          // Ventana que este worker no controla: se abre una nueva.
        }
      }
    }
    await self.clients.openWindow(destino);
  })());
});
