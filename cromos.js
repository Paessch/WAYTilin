// Pestaña Cromos (copia del progreso de SkyVerso) y diagnóstico del líder
let cromosVistos = null;
async function pantallaCromos() {
  const ir = '<a class="principal" target="_blank" rel="noopener" href="https://skyverso.vercel.app/">Ir a SkyVerso</a>';
  if (!datos.yo.discord) return '<p class="suave vacio">Vincula tu Discord para ver tus cromos.</p><button class="principal" data-hacer="irPerfil">Vincular Discord</button>';
  if (!cromosVistos || cromosVistos.de !== datos.yo.id || Date.now() - cromosVistos.en > 60000) {
    try { cromosVistos = { de: datos.yo.id, en: Date.now(), p: (await api('misCromos')).progreso }; }
    catch (e) { return `<p class="suave vacio">${esc(e.message)}</p>${ir}`; }
  }
  const p = cromosVistos.p;
  if (!p) return `<p class="suave vacio">Abre SkyVerso con tu Discord y espera unos segundos para traer tu progreso.</p>${ir}`;
  const rarezas = { com: 'Común', poco: 'Poco común', rara: 'Rara', epica: 'Épica', leg: 'Legendaria' };
  return ir + p.ediciones.map(e => `<h2>${esc(e.nombre)} · ${e.cartas.length}/${Number(e.total)}</h2>${e.cartas.map(([n, r, c]) =>
    `<div class="linea"><span class="crece">${esc(n)}</span><small>${esc(rarezas[r] || r)}${c > 1 ? ' ×' + Number(c) : ''}</small></div>`).join('')}`).join('')
    + `<p class="suave">Actualizado: ${esc(new Date(p.cuando).toLocaleString('es-ES'))}</p>`;
}

async function verDiagnostico() {
  await intentar(async () => {
    const d = (await api('diagnostico')).diag, p = d.puente || {};
    const filas = [['Dirección del puente configurada', d.direccionPuente], ['Clave configurada', d.clave], ['El puente responde y acepta la clave', !!d.puente],
      ['Discord vinculado', d.discord && p.vinculado], ['Tienes el rol de editor', d.editor], ['Almacén de fotos conectado', p.almacen], ['Copia de SkyVerso recibida', p.copia]];
    const c = capaEditor(`<button data-x>Cerrar</button><h2>Diagnóstico</h2>${filas.map(([t, ok]) => `<div>${ok ? '✅' : '❌'} ${t}</div>`).join('')}
      <div>Cartas guardadas: ${Number(p.cartas) || 0}</div>${d.error ? `<p>${esc(d.error)}</p>` : ''}`);
    c.querySelector('[data-x]').onclick = () => c.remove();
  });
}
