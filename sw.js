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
    { body: a.c, tag: a.tag, renotify: true, icon: 'icono-192.png?v=4', data: { plan: a.plan || '', tilin: a.tilin || '', awards: a.awards || '' },
      // Android enseña estos botones; iPhone no los admite
      actions: a.tilin ? [{ action: 'voy', title: 'Voy' }, { action: 'paso', title: 'Paso' }] : [] })));
  await avisarApp();
})()));

// Si la app está abierta, que se actualice
async function avisarApp() {
  (await clients.matchAll({ type: 'window', includeUncontrolled: true })).forEach(c => c.postMessage({ actualizar: true }));
}

// Contesta al Tilín sin abrir la app
async function responder(tilin, respuesta) {
  let texto = respuesta === 'voy' ? 'Has contestado: Voy' : 'Has contestado: Paso';
  try {
    const sub = await self.registration.pushManager.getSubscription();
    const url = await (await (await caches.open('ajustes')).match('https://lab.local/servidor')).text();
    const r = await (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ accion: 'responderAviso', endpoint: sub.endpoint, tilin, respuesta }) })).json();
    if (!r.ok) texto = r.error;
  } catch (e) { texto = 'No se ha podido responder. Abre la app'; }
  await self.registration.showNotification('El Tilín', { body: texto, tag: 'tilin-' + tilin, silent: true,
    icon: 'icono-192.png?v=4', data: { tilin } });
  await avisarApp();
}


self.addEventListener('notificationclick', ev => {
  ev.notification.close();
  const plan = ev.notification.data?.plan || '';
  const tilin = ev.notification.data?.tilin || '';
  const awards = ev.notification.data?.awards || '';
  if (tilin && ev.action) return ev.waitUntil(responder(tilin, ev.action));
  ev.waitUntil((async () => {
    const abiertas = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (abiertas.length) {
      abiertas[0].postMessage({ plan, tilin, awards });
      return abiertas[0].focus();
    }
    return clients.openWindow(plan ? './#plan=' + plan : tilin ? './#tilin' : awards ? './#awards=' + awards : './');
  })());
});
