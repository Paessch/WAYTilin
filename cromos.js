// Pestaña Cromos (copia del progreso de SkyVerso) y diagnóstico del líder
let cromosVistos = null;
async function pantallaCromos() {
  const ir = '<a class="principal" target="_blank" rel="noopener" href="https://skyverso.vercel.app/">Ir a SkyVerso</a>';
  if (!datos.yo.discord) return '<p class="suave vacio">Vincula tu Discord para ver tus cromos.</p><button class="principal" data-hacer="irPerfil">Vincular Discord</button>';
  if (!cromosVistos || cromosVistos.de !== datos.yo.id || Date.now() - cromosVistos.en > 60000) {
    try {
      const r = await api('misCromos');
      cromosVistos = { de: datos.yo.id, en: Date.now(), p: r.progreso, ticklin: r.ticklin || 0, cartas: r.cartas || [] };
    }
    catch (e) { return `<p class="suave vacio">${esc(e.message)}</p>${ir}`; }
  }
  const p = cromosVistos.p, quedadas = cajaQuedadas(cromosVistos);
  if (!p) return quedadas + `<p class="suave vacio">Abre SkyVerso con tu Discord y espera unos segundos para traer tu progreso.</p>${ir}`;
  const rarezas = { com: 'Común', poco: 'Poco común', rara: 'Rara', epica: 'Épica', leg: 'Legendaria' };
  return ir + quedadas + p.ediciones.map(e => `<h2>${esc(e.nombre)} · ${e.cartas.length}/${Number(e.total)}</h2>${e.cartas.map(([n, r, c, img]) =>
    `<div class="linea">${String(img || '').startsWith('https://skyverso.vercel.app/') ? `<img src="${esc(img)}" alt="" loading="lazy" style="width:48px;height:60px;object-fit:cover">` : ''}<span class="crece">${esc(n)}</span><small>${esc(rarezas[r] || r)}${c > 1 ? ' ×' + Number(c) : ''}</small></div>`).join('')}`).join('')
    + `<p class="suave">Actualizado: ${esc(new Date(p.cuando).toLocaleString('es-ES'))}</p>`;
}

async function verDiagnostico() {
  await intentar(async () => {
    const d = (await api('diagnostico')).diag, p = d.puente || {};
    const filas = [['Dirección del puente configurada', d.direccionPuente], ['Clave configurada', d.clave], ['El puente responde y acepta la clave', !!d.puente],
      ['Discord vinculado', d.discord && p.vinculado], ['Tienes el rol de editor', d.editor], ['Almacén de fotos conectado', p.almacen], ['Copia de SkyVerso recibida', p.copia]];
    const c = capaEditor(`<button data-x>Cerrar</button><h2>Diagnóstico</h2>${filas.map(([t, ok]) => `<div>${ok ? '✅' : '❌'} ${t}</div>`).join('')}
      <div>Cartas guardadas: ${Number(p.cartas) || 0}</div><h2>Modo de pruebas</h2>
      <button data-dar>Dar 1 Ticklin de prueba</button><button data-abrir>Abrir sobre de prueba</button><button data-borrar>Borrar pruebas</button><p role="status"></p>${d.error ? `<p>${esc(d.error)}</p>` : ''}`);
    c.querySelector('[data-x]').onclick = () => c.remove();
    const msg = t => { c.querySelector('[role=status]').textContent = t; };
    c.querySelector('[data-dar]').onclick = () => intentar(async () => { await api('modoPrueba'); msg('Ticklin de prueba añadido'); });
    c.querySelector('[data-borrar]').onclick = () => intentar(async () => { await api('modoPrueba', { borrar: true }); msg('Pruebas borradas'); });
    c.querySelector('[data-abrir]').onclick = () => sobre(true);
  });
}

// ---------- Quedadas, sobres y cartas ----------
const fotosCartas = new Map();
const tarjetaCromo = k => `<div data-carta="${esc(k.id)}" style="width:150px;border:5px solid ${/^#[0-9a-f]{6}$/i.test(k.marco) ? k.marco : '#888'};border-radius:12px;padding:6px;text-align:center">
  <img data-foto alt="" style="width:100%;aspect-ratio:4/5;object-fit:cover"><img data-logo alt="" hidden style="width:32px;height:32px;object-fit:contain">
  <b style="display:block">${esc(k.titulo)}</b><div>${esc(k.descripcion || '')}</div><small>${esc(RAREZAS[k.rareza] || '')}${k.veces > 1 ? ' ×' + Number(k.veces) : ''}</small></div>`;
const rejilla = cartas => `<div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center">${cartas.map(tarjetaCromo).join('')}</div>`;

async function ponerFotos() {
  for (const t of document.querySelectorAll('[data-carta]')) {
    const id = t.dataset.carta;
    if (!fotosCartas.has(id)) fotosCartas.set(id, api('fotoMia', { id }).catch(() => { fotosCartas.delete(id); return {}; }));
    fotosCartas.get(id).then(f => {
      if (f.foto) t.querySelector('[data-foto]').src = f.foto;
      if (f.logo) { const l = t.querySelector('[data-logo]'); l.src = f.logo; l.hidden = false; }
    });
  }
}

function cajaQuedadas(v) {
  setTimeout(ponerFotos, 100);
  const porMarcar = datos.eventos.filter(e => e.terminado && e.tipo !== 'reto' && (e.creador === datos.yo.id || datos.banda.lider === datos.yo.id));
  return `<h2>Quedadas</h2><p>Ticklin: <b>${Number(v.ticklin)}</b></p>
    ${v.ticklin > 0 ? '<button class="principal" onclick="sobre()">Abrir sobre (1 Ticklin)</button>' : ''}${rejilla(v.cartas)}
    ${porMarcar.length ? `<details><summary>Marcar asistencia</summary>${porMarcar.map(e => `<button class="ancho" onclick="asistencia('${esc(e.id)}')">${esc(e.nombre)}${(e.asistieron || []).length ? ' ✓' : ''}</button>`).join('')}</details>` : ''}`;
}

async function sobre(test) {
  await intentar(async () => {
    const { salen } = await api('abrirSobre', { test: !!test });
    const c = capaEditor(`<h2>${test ? 'Sobre de PRUEBA' : 'Tu sobre'}</h2>${rejilla(salen)}<button class="principal" data-x>Cerrar</button>`);
    c.querySelector('[data-x]').onclick = () => { c.remove(); cromosVistos = null; intentar(pintar); };
    ponerFotos();
  });
}

function asistencia(id) {
  const e = datos.eventos.find(x => x.id === id);
  const c = capaEditor(`<h2>¿Quién asistió?</h2><p>${esc(e.nombre)}. Con 5 o más, cada uno recibe 1 Ticklin. Marcarlo no se puede deshacer.</p>
    ${datos.banda.miembros.map(m => `<label><input type="checkbox" value="${esc(m.id)}" ${(e.asistieron || []).includes(m.id) ? 'checked' : ''}> ${esc(m.nombre)}</label>`).join('')}
    <button class="principal" data-ok>Guardar</button><button data-x>Cancelar</button>`);
  c.querySelector('[data-x]').onclick = () => c.remove();
  c.querySelector('[data-ok]').onclick = () => intentar(async () => {
    const asistentes = [...c.querySelectorAll('input:checked')].map(i => i.value);
    const { premiados } = await api('marcarAsistencia', { evento: id, asistentes });
    e.asistieron = asistentes; cromosVistos = null; c.remove();
    aviso(premiados ? `${premiados} Ticklin repartidos` : 'Asistencia guardada sin Ticklin nuevos'); pintar();
  });
}
