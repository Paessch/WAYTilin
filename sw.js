// Recibe los avisos, incluso con la app cerrada
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(clients.claim()));

self.addEventListener('push', ev => ev.waitUntil((async () => {
  let avisos = [];
  try {
    const sub = await self.registration.pushManager.getSubscription();
    // La dirección la deja guardada la app
    const url = await (await (await caches.open('ajustes')).match('https://lab.local/servidor')).text();
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ accion: 'avisos', endpoint: sub.endpoint }) });
    avisos = (await r.json()).avisos || [];
  } catch (e) {}
  // El móvil exige enseñar algo por cada aviso recibido
  if (!avisos.length) avisos = [{ t: 'WAYTilin', c: 'Hay novedades', tag: 'novedades' }];
  await Promise.all(avisos.map(a => self.registration.showNotification(a.t,
    { body: a.c, tag: a.tag, renotify: true, icon: 'icono-192.png?v=4', data: { plan: a.plan || '' } })));
})()));

self.addEventListener('notificationclick', ev => {
  ev.notification.close();
  const plan = ev.notification.data?.plan || '';
  ev.waitUntil((async () => {
    const abiertas = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (abiertas.length) {
      abiertas[0].postMessage({ plan });
      return abiertas[0].focus();
    }
    return clients.openWindow(plan ? './#plan=' + plan : './');
  })());
});
