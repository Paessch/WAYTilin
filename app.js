'use strict';
// Editor de Cromos: capa propia, para que los repintados de la app no borren lo que se está escribiendo
const RAREZAS = { com: 'Común', poco: 'Poco común', rara: 'Rara', epica: 'Épica', leg: 'Legendaria' };

function capaEditor(html) {
  let c = document.getElementById('editorCromos');
  if (!c) {
    c = document.body.appendChild(document.createElement('div'));
    c.id = 'editorCromos';
    c.style.cssText = 'position:fixed;inset:0;z-index:50;overflow:auto;background:#000;color:#fff;padding:calc(16px + env(safe-area-inset-top)) 16px 40px';
  }
  c.innerHTML = '<div style="max-width:420px;margin:auto;display:grid;gap:12px">' + html + '</div>';
  return c;
}

async function abrirEditor() {
  await intentar(async () => {
    const { cartas } = await api('listarCromos');
    const c = capaEditor(`<button data-x>Cerrar</button><h2>Editor de Cromos</h2><button class="principal" data-nueva>Nueva carta</button>
      ${cartas.map((k, i) => `<button data-i="${i}">${esc(k.titulo)} · ${RAREZAS[k.rareza]}</button>`).join('')}`);
    c.querySelector('[data-x]').onclick = () => c.remove();
    c.querySelector('[data-nueva]').onclick = () => editarCarta();
    c.querySelectorAll('[data-i]').forEach(b => b.onclick = () => editarCarta(cartas[b.dataset.i]));
  });
}

const cargarFotoCromo = src => new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('No se puede leer esa imagen')); i.src = src; });

async function editarCarta(k = { titulo: '', descripcion: '', rareza: 'com', marco: '#e5262b' }) {
  let guardada = {};
  if (k.id) guardada = await intentar(() => api('fotoCromo', { id: k.id }));
  if (!guardada) return;
  let foto = null, logo = guardada.logo || '', logoNuevo = false;
  const c = capaEditor(`<button data-x>Volver</button><h2>${k.id ? 'Editar' : 'Nueva'} carta</h2>
    <p role="note">⚠️ Las cartas serán visibles dentro de SkyVerso.</p>
    <div id="carta" style="border:8px solid;border-radius:16px;padding:8px;width:240px;margin:auto;text-align:center;position:relative">
      <canvas width="600" height="750" style="width:100%;display:block;border-radius:8px"></canvas>
      <img id="logoVista" alt="" style="position:absolute;top:14px;right:14px;width:48px;height:48px;object-fit:contain">
      <b></b><div></div><small></small></div>
    <label>Foto <input type="file" accept="image/*" id="foto"></label>
    <label>Zoom <input type="range" id="zoom" min="1" max="4" step="0.01" value="1"></label>
    <label>Mover en horizontal <input type="range" id="px" min="0" max="1" step="0.01" value="0.5"></label>
    <label>Mover en vertical <input type="range" id="py" min="0" max="1" step="0.01" value="0.5"></label>
    <label>Título <input id="titulo" maxlength="40"></label>
    <label>Descripción <textarea id="desc" maxlength="160"></textarea></label>
    <label>Rareza <select id="rareza">${Object.entries(RAREZAS).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>
    <label>Color del marco <input type="color" id="marco"></label>
    <label>Logo <input type="file" accept="image/*" id="logo"></label>
    <button data-sinlogo>Quitar logo</button>
    <p id="msg" role="status"></p><button class="principal" data-guardar>Guardar</button>`);
  const q = s => c.querySelector(s), lienzo = q('canvas'), g = lienzo.getContext('2d');
  q('#titulo').value = k.titulo; q('#desc').value = k.descripcion; q('#rareza').value = k.rareza; q('#marco').value = k.marco;

  const vista = () => {
    q('#carta').style.borderColor = q('#marco').value;
    q('#carta b').textContent = q('#titulo').value || 'Título';
    q('#carta div').textContent = q('#desc').value;
    q('#carta small').textContent = RAREZAS[q('#rareza').value];
    q('#logoVista').hidden = !logo;
    if (logo) q('#logoVista').src = logo;
  };
  const dibujar = img => {
    const e = Math.max(600 / img.width, 750 / img.height) * q('#zoom').value;
    g.fillStyle = '#000'; g.fillRect(0, 0, 600, 750);
    g.drawImage(img, (600 - img.width * e) * q('#px').value, (750 - img.height * e) * q('#py').value, img.width * e, img.height * e);
  };
  const leer = async input => {
    const url = URL.createObjectURL(input.files[0]);
    try { return await cargarFotoCromo(url); } finally { URL.revokeObjectURL(url); }
  };
  const fallar = e => { q('#msg').textContent = e.message; };

  vista();
  if (guardada.foto) cargarFotoCromo(guardada.foto).then(i => { if (!foto) g.drawImage(i, 0, 0); }).catch(fallar);
  c.oninput = ev => { if (ev.target.type !== 'file') { vista(); if (foto) dibujar(foto); } };
  q('#foto').onchange = () => leer(q('#foto')).then(i => { foto = i; dibujar(i); }).catch(fallar);
  q('#logo').onchange = () => leer(q('#logo')).then(i => {
    const e = Math.min(1, 160 / Math.max(i.width, i.height)), l = document.createElement('canvas');
    l.width = Math.round(i.width * e); l.height = Math.round(i.height * e);
    l.getContext('2d').drawImage(i, 0, 0, l.width, l.height);
    logo = l.toDataURL('image/png'); logoNuevo = true; vista();
  }).catch(fallar);
  q('[data-sinlogo]').onclick = () => { logo = ''; logoNuevo = false; q('#logo').value = ''; vista(); };
  q('[data-x]').onclick = () => abrirEditor();
  q('[data-guardar]').onclick = async () => {
    if (!foto && !guardada.foto) return fallar(new Error('Elige una foto'));
    if (!confirm('La carta será visible dentro de SkyVerso. ¿Guardar?')) return;
    q('[data-guardar]').disabled = true;
    try {
      await api('guardarCromo', { carta: { id: k.id, titulo: q('#titulo').value, descripcion: q('#desc').value, rareza: q('#rareza').value, marco: q('#marco').value,
        foto: foto ? lienzo.toDataURL('image/jpeg', 0.82) : '', logo: logoNuevo ? logo : '', sinLogo: !logo } });
      await abrirEditor();
    } catch (e) { fallar(e); q('[data-guardar]').disabled = false; }
  };
}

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

'use strict';
const $ = s => document.querySelector(s);
const guardado = {
  get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  set(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} },
  json(k, def) { try { return JSON.parse(this.get(k)) || def; } catch (e) { return def; } }
};
// La sesión se guarda en el móvil: solo se pide entrar la primera vez
let token = guardado.get('token3');
let modo = 'entrar';         // pantalla de acceso: 'entrar' o 'registrar'
let instalar = null;         // aviso de instalación que ofrece Android
// Identificador de este móvil, para que un veto no se salte con otra cuenta
const dispositivo = guardado.get('dispositivo') || Math.random().toString(36).slice(2) + Date.now().toString(36);
guardado.set('dispositivo', dispositivo);
// Se abre al momento con lo último que se vio; después se actualiza
let datos = token ? guardado.json('datos', null) : null;
const ANTES = { story: 'recuerdos', lab: 'recuerdos' };
let tab = ANTES[guardado.get('tab')] || guardado.get('tab') || 'inicio';
let sub = guardado.get('sub') || 'albumes'; // sección de Recuerdos
let vistaActual = '';
let albumAbierto = null;
let planAbierto = null;
let chatVisto = '';          // último mensaje pintado
let suscripcion = null;      // suscripción a los avisos de este móvil
let eligiendo = null;        // Set con los archivos seleccionados, o null
let listos = [];             // archivos descargados, a la espera de guardarse
let labHtml = '';
let ocupado = 0;

// La dirección del servidor se escribe una vez y se queda en este móvil: no está publicada en ningún sitio
const idDe = url => (String(url || '').trim().match(/^https:\/\/script\.google\.com\/.*\/s\/([\w-]+)\/exec$/) || [])[1];
const urlDe = id => `https://script.google.com/macros/s/${id}/exec`;
let idScript = idDe(guardado.get('servidor'));
// El recibidor de avisos no puede leer lo anterior: se le deja una copia
function copiarServidor() {
  if (!idScript) return;
  try { caches.open('ajustes').then(c => c.put('https://lab.local/servidor', new Response(urlDe(idScript)))).catch(() => {}); } catch (e) {}
}
function guardarServidor(id) {
  idScript = id;
  guardado.set('servidor', urlDe(id));
  copiarServidor();
}
async function sha(t) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function credenciales(usuario, password) {
  usuario = usuario.trim().toLowerCase();
  const sal = (await pedir('sal')).sal || idScript;
  return { usuario, sal, llave: await sha(await sha(usuario + ':' + password) + '|' + sal) };
}

const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));

// Los avisos usan "popover" para verse también por encima de las ventanas
function flotar(el, ver) {
  if (!el.showPopover) { el.style.display = ver ? 'block' : 'none'; return; }
  if (el.matches(':popover-open')) el.hidePopover();
  if (ver) el.showPopover();
}
function aviso(t) {
  const a = $('#aviso');
  a.textContent = t; flotar(a, true);
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => flotar(a, false), 5000);
}
function cargando(si, mensaje) {
  ocupado = Math.max(0, ocupado + (si ? 1 : -1));
  $('#cargando span').textContent = mensaje || '';
  flotar($('#cargando'), ocupado > 0);
}

async function pedir(accion, extra, id = idScript) {
  // Se distingue no llegar al servidor de que conteste otra cosa
  let r, j;
  try {
    r = await fetch(urlDe(id), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ accion, dispositivo, ...extra })
    });
  } catch (e) { throw new Error('No se puede llegar al servidor. Revisa la implementación de Apps Script (acceso: cualquier usuario)'); }
  try { j = await r.json(); }
  catch (e) { throw new Error('El servidor contesta con un error. Revisa que Codigo.gs esté pegado entero y publicado como nueva versión'); }
  if (!j.ok) throw Object.assign(new Error(j.error), { codigo: j.codigo });
  return j;
}
// Petición con la sesión iniciada
async function api(accion, extra) {
  try { return await pedir(accion, { token, ...extra }); }
  catch (e) {
    if (e.codigo === 'fuera') { olvidar(); pintar(); }
    throw e;
  }
}
function olvidar() {
  dejarAvisos(); espacio = null; token = ''; datos = null; paseDiscord = ''; planAbierto = null; albumAbierto = null; eligiendo = null; modo = 'entrar'; tab = 'inicio';
  guardado.set('datos', ''); vistas.clear();
  guardado.set('token3', '');
  $('#modal').close(); cerrarPagina();
  try { caches.delete('lab').catch(() => {}); } catch (e) {}
}

// Ejecuta algo mostrando "Cargando" y los errores
async function intentar(fn) {
  cargando(true);
  try { return await fn(); }
  catch (e) { console.error(e); aviso(e.message); }
  finally { cargando(false); }
}

async function refrescar() {
  if (!token) return pintar();
  const mia = token;
  const r = await api('estado', { sal: idScript });
  if (token !== mia) return;
  const nuevo = r.pendiente ? { pendiente: true } : r;
  delete nuevo.ok;
  const igual = JSON.stringify(nuevo) === JSON.stringify(datos);
  datos = nuevo;
  guardado.set('datos', r.pendiente ? '' : JSON.stringify(nuevo));
  // Sin cambios no se repinta: así no se borra lo que se esté escribiendo
  if (!igual || !$('#vista').childElementCount) await pintar();
}
// Actualizar sin el cartel de "Cargando"
const actualizar = () => refrescar().catch(() => {});
const accion = (nombre, extra) => intentar(async () => {
  const r = await api(nombre, extra);
  $('#modal').close();
  await refrescar();
  return r;
});

// ---------- Imágenes ----------
async function cargarImagen(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}
function lienzo(img, lado, cuadrado) {
  const c = document.createElement('canvas');
  const corte = Math.min(img.width, img.height);
  const w = cuadrado ? corte : img.width, h = cuadrado ? corte : img.height;
  const escala = Math.min(1, lado / Math.max(w, h));
  c.width = Math.max(1, Math.round(w * escala));
  c.height = Math.max(1, Math.round(h * escala));
  c.getContext('2d').drawImage(img, (img.width - w) / 2, (img.height - h) / 2, w, h, 0, 0, c.width, c.height);
  return c;
}
// Imagen pequeña para guardar junto a los datos (avatar o portada)
async function miniatura(archivo, lado, cuadrado) {
  const img = await cargarImagen(archivo);
  for (let l = lado, q = .8; ; l = Math.round(l * .85), q = Math.max(.5, q - .1)) {
    const d = lienzo(img, l, cuadrado).toDataURL('image/jpeg', q);
    if (d.length <= 30000) return d;
  }
}
// Las fotos del álbum se comprimen antes de subirlas
async function comprimirFoto(archivo) {
  if (!archivo.type.startsWith('image/') || archivo.type === 'image/gif') return archivo;
  try {
    const c = lienzo(await cargarImagen(archivo), 1920);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .82));
    return blob && blob.size < archivo.size
      ? new File([blob], archivo.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : archivo;
  } catch (e) { return archivo; }
}
const base64 = blob => new Promise((ok, mal) => {
  const f = new FileReader();
  f.onload = () => ok(f.result.split(',')[1]);
  f.onerror = () => mal(f.error);
  f.readAsDataURL(blob);
});

async function subir(evento, archivos) {
  const TROZO = 5 * 1024 * 1024;
  let n = 0;
  cargando(true, 'Preparando...');
  try {
    for (const original of archivos) {
      n++;
      const a = await comprimirFoto(original);
      const tipo = a.type || 'application/octet-stream';
      const { subida } = await api('iniciar', { evento, nombre: a.name, tipo, total: a.size });
      for (let inicio = 0; inicio < a.size; inicio += TROZO) {
        $('#cargando span').textContent = `Subiendo ${n} de ${archivos.length}: ${Math.round(inicio / a.size * 100)}% (no cierres la app)`;
        await api('trozo', { subida, inicio, datos: await base64(a.slice(inicio, inicio + TROZO)) });
      }
    }
    aviso('Subida completada');
  } catch (e) { aviso(e.message); }
  cargando(false);
  $('#modal').close();
  await intentar(refrescar);
  await intentar(pintar);
}

async function comprobarModelo(a) {
  if (!a.size || a.size > 40 * 1048576) throw new Error('El modelo debe ocupar menos de 40 MB');
  if (await a.slice(0, 4).text() !== 'glTF') throw new Error('El trofeo tiene que ser un archivo .glb');
}
async function subirPrivado(accion, nombre, a, extra) {
  const TROZO = 5 * 1024 * 1024;
  const { subida } = await api(accion, { nombre, total: a.size, ...extra });
  for (let inicio = 0; inicio < a.size; inicio += TROZO) {
    $('#cargando span').textContent = `Subiendo: ${Math.round(inicio / a.size * 100)}% (no cierres la app)`;
    await api('trozo', { subida, inicio, datos: await base64(a.slice(inicio, inicio + TROZO)) });
  }
}

// ---------- Piezas de pantalla ----------
const inicial = p => esc((p.nombre || '?')[0].toUpperCase());
const avatar = (p, clase = '') => p.avatar
  ? `<img class="avatar ${clase}" src="${esc(p.avatar)}" alt="">`
  : `<div class="avatar ${clase}">${inicial(p)}</div>`;
// Huecos para los componentes: se rellenan después de pintar
const hueco = (pieza, clave, props = {}, clase = '') =>
  `<div class="pz ${clase}" data-pz="${pieza}" data-clave="${esc(clave)}" data-p="${esc(JSON.stringify(props))}"></div>`;
const campo = (label, name, value = '', attrs = {}, type = 'text', rows = 0) =>
  hueco('campo', '', { label, name, type, rows, attrs, defaultValue: String(value ?? '') }, 'pz-campo');
const cuando = iso => iso ? new Date(iso).toLocaleString('es-ES', { weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }) : '';
const paraInput = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const soyLider = () => datos.banda.lider === datos.yo.id;
const gestiono = () => soyLider() || datos.banda.gestores.includes(datos.yo.id);
const persona = id => datos.banda.miembros.find(m => m.id === id) || { id, nombre: 'Ex miembro' };
const rol = e => e.tipo === 'reto' ? 'Comandante del reto' : 'Organizador de la quedada';

function modal(html) {
  const m = $('#modal');
  m.innerHTML = `<div class="hoja-top"><button class="texto-b" data-hacer="cerrar">Cerrar</button></div>${html}`;
  if (!m.open) m.showModal();
  montar(m);
}

// ---------- Componentes ----------
const vistas = new Map(); // los que tienen estado se conservan al repintar
function propsDe(pieza, clave, base) {
  const [, id, i] = clave.split(':');
  if (pieza === 'deslizar') return { ...base, width: Math.min(380, Math.max(220, Math.min(innerWidth, 560) - 32)), corner: 28,
    onConfirm: () => accion('asistencia', { evento: id, respuesta: 'voy' }) };
  if (pieza === 'interruptor') return { ...base, onChange: v => clave.startsWith('gala:') ? votarPremio(id, Number(i), v) : votar(id, Number(i), v) };
  if (pieza === 'carrete') return { ...base, onListo: () => { guardado.set('desvelado_' + id, '1'); intentar(pintar); } };
  if (pieza === 'crear') return { onPick: crear };
  if (pieza === 'hora') return { ...base, step: '1', onChange: min => {
    const c = $(`#modal [name=${clave.split(':')[1]}]`);
    if (c) c.value = String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
  } };
  return base;
}
function montar(raiz) {
  if (!window.Piezas) throw new Error('Falta piezas.js: súbelo a GitHub junto a index.html');
  for (let el of raiz.querySelectorAll('[data-pz]')) {
    const { pz, clave, p } = el.dataset;
    if (clave && pz !== 'hora') {
      const guardada = vistas.get(clave);
      if (guardada && guardada !== el) { guardada.className = el.className; guardada.dataset.p = p; el.replaceWith(guardada); el = guardada; }
      else vistas.set(clave, el);
    }
    window.Piezas.poner(el, pz, propsDe(pz, clave, JSON.parse(p)));
  }
}
function votar(encuesta, opcion, valor) {
  api('votar', { encuesta, opcion, valor }).then(actualizar).catch(e => { aviso(e.message); intentar(pintar); });
}

// ---------- Pantallas ----------
function pantallaAcceso() {
  if (!idScript) return `<div class="acceso"><h1>WAYTilin</h1><h2>1. El servidor</h2>${formularioServidor()}<p class="suave">Después entrarás en el grupo.</p></div>`;
  const nuevo = modo === 'registrar';
  return `<div class="acceso"><h1>WAYTilin</h1>
    <form data-form="acceso">
      <h2>${nuevo ? 'Crear cuenta' : 'Iniciar sesión'}</h2>
      ${nuevo ? campo('Tu nombre', 'nombre', '', { required: true, maxLength: 40 }) : ''}
      ${campo('Usuario', 'usuario', '', { required: true, autoCapitalize: 'off', autoComplete: 'username', pattern: '[A-Za-z0-9._\\-]{3,20}' })}
      ${campo(nuevo ? 'Contraseña (mínimo 6)' : 'Contraseña', 'password', '', { required: true, minLength: 6, autoComplete: nuevo ? 'new-password' : 'current-password' }, 'password')}
      ${nuevo ? elegirCumple() : ''}
      ${nuevo ? campo('Clave del grupo', 'clave', '', { required: true, minLength: 4, maxLength: 60, autoComplete: 'off' }, 'password') : ''}
      <button class="principal">${nuevo ? 'Crear cuenta' : 'Entrar'}</button>
    </form>
    <button class="texto-b" data-hacer="cambiarModo">${nuevo ? 'Ya tengo cuenta' : 'No tengo cuenta: crear una'}</button>
    <button class="texto-b suave" data-hacer="cambiarServidor">Cambiar servidor</button></div>`;
}
function formularioServidor() {
  return `<form data-form="servidor">
    ${campo('Dirección /exec', 'url', '', { required: true, autoCapitalize: 'off', autoComplete: 'off' }, 'url')}
    <p class="suave">Es la dirección de Apps Script. Te la da el líder y solo se pide una vez en este móvil.</p>
    <button class="principal">Guardar</button></form>`;
}
let paseDiscord = '';
function cajaDiscord() {
  const d = datos.yo.discord;
  if (d) return `<div class="bloque"><p>Discord vinculado: <b>${esc(d)}</b></p><button class="ancho" data-hacer="desvincularDiscord">Desvincular</button></div>`;
  return `<div class="bloque">${paseDiscord
    ? `<a class="principal" target="_blank" rel="noopener" href="https://skyverso.vercel.app/vincular.html#pase=${paseDiscord}">1. Abrir SkyVerso</a><button class="ancho" data-hacer="comprobarDiscord">2. Comprobar vinculación</button>`
    : '<button class="principal" data-hacer="vincularDiscord">Vincular Discord</button>'}</div>`;
}

function pantallaPerfil() {
  const y = datos.yo;
  return `<form data-form="perfil" class="bloque">
      <div class="centro">${avatar(y, 'grande')}<label class="enlace-b">Cambiar foto<input type="file" name="foto" accept="image/*" hidden></label></div>
      ${campo('Nombre', 'nombre', y.nombre, { required: true, maxLength: 40 })}
      ${campo('Apodo', 'apodo', y.apodo, { maxLength: 30 })}
      ${elegirCumple(y.cumple)}
      <button class="principal">Guardar</button>
    </form>
    <p class="suave">Tu usuario es <b>${esc(y.usuario)}</b>.</p>
    <details><summary>Cambiar contraseña</summary>
      <form data-form="clave">
        ${campo('Contraseña actual', 'actual', '', { required: true, autoComplete: 'current-password' }, 'password')}
        ${campo('Contraseña nueva', 'nueva', '', { required: true, minLength: 6, autoComplete: 'new-password' }, 'password')}
        <button class="principal">Cambiar contraseña</button>
      </form></details>
    ${cajaDiscord()}
    ${datos.banda.lider === datos.yo.id ? '<button class="ancho" data-hacer="diagnostico">Diagnóstico</button>' : ''}
    ${datos.banda.editaCromos ? '<button class="principal" data-hacer="abrirEditor">Editor de Cromos</button>' : ''}
    ${cajaAvisos()}
    ${instalar ? '<button class="principal" data-hacer="instalar">Instalar en este móvil</button>' : ''}
    <button class="ancho" data-hacer="cambiarServidor">Cambiar servidor</button>
    <button class="ancho peligro" data-hacer="cerrarSesion">Cerrar sesión</button>`;
}

function pantallaBanda() {
  const b = datos.banda, lider = soyLider(), gestor = gestiono();
  const cifra = (n, t) => `<div><b>${n}</b><span>${t}</span></div>`;
  return `<div class="ficha-grupo">${avatar(b, 'grande')}
      <div class="cifras">${cifra(b.miembros.length, 'miembros')}${cifra(datos.eventos.length, 'planes')}${cifra((datos.trofeos || []).length, 'trofeos')}</div></div>
    <h2 class="nombre-grupo">${esc(b.nombre)}</h2>
    ${b.descripcion ? `<div class="texto">${esc(b.descripcion)}</div>` : ''}
    ${b.portada ? `<img class="portada ancha" src="${esc(b.portada)}" alt="">` : ''}
    <div class="fila botonera">
      ${lider ? '<button data-hacer="copiarInvitacion">Copiar invitación</button><button data-hacer="copiarServidor">Copiar servidor</button>' : ''}
      ${gestor ? '<button data-hacer="editarBanda">Ajustes de entrada</button>' : ''}</div>
    ${b.pendientes.length ? '<h2>Quieren entrar</h2>' + b.pendientes.map(m => `
      <div class="linea">${avatar(m)}<span class="crece">${esc(m.nombre)}</span>
        <button class="azul" data-hacer="aceptar" data-id="${esc(m.id)}">Aceptar</button><button data-hacer="rechazar" data-id="${esc(m.id)}">No</button></div>`).join('') : ''}
    <h2>Miembros</h2>
    ${b.miembros.map(m => {
      const esGestor = b.gestores.includes(m.id), otro = m.id !== datos.yo.id;
      const acciones = (lider && !otro ? `<button data-hacer="${b.editores.includes(m.id) ? 'quitarEditor' : 'darEditor'}" data-id="${esc(m.id)}">${b.editores.includes(m.id) ? 'Quitar Editor de Cromos' : 'Hacerme Editor de Cromos'}</button>` : '')
        + (lider && otro ? `<button data-hacer="${esGestor ? 'quitarPermiso' : 'darPermiso'}" data-id="${esc(m.id)}">${esGestor ? 'Quitar permisos' : 'Dar permisos'}</button><button data-hacer="ceder" data-id="${esc(m.id)}">Hacer líder</button><button data-hacer="${b.editores.includes(m.id) ? 'quitarEditor' : 'darEditor'}" data-id="${esc(m.id)}">${b.editores.includes(m.id) ? 'Quitar Editor de Cromos' : 'Hacer Editor de Cromos'}</button><button data-hacer="${b.controladores.includes(m.id) ? 'quitarControl' : 'darControl'}" data-id="${esc(m.id)}">${b.controladores.includes(m.id) ? 'Quitar Controlador' : 'Dar Controlador'}</button>` : '')
        + (gestor && otro && m.id !== b.lider && (lider || !esGestor) ? `<button class="peligro" data-hacer="expulsar" data-id="${esc(m.id)}">Expulsar y vetar</button>` : '');
      return `<div class="linea miembro">${avatar(m)}
      <div class="crece"><b>${esc(m.nombre)}</b> ${m.id === b.lider ? '<span class="etiqueta">Líder</span>' : esGestor ? '<span class="etiqueta">Gestor</span>' : ''}<div class="suave">${esc(m.apodo)}</div></div>
      ${acciones ? `<details class="mas"><summary aria-label="Opciones de ${esc(m.nombre)}">•••</summary><div class="fila">${acciones}</div></details>` : ''}
    </div>`; }).join('')}
    ${b.vetados.length ? '<h2>Vetados</h2>' + b.vetados.map(v => `<div class="linea"><span class="crece">${esc(v.usuario)}</span>
      <button data-hacer="quitarVeto" data-id="${esc(v.id)}">Quitar veto</button></div>`).join('') : ''}
    ${lider ? '' : '<button class="ancho peligro" data-hacer="dejar">Salir del grupo</button>'}`;
}
// ---------- Vitrina de trofeos ----------
function vitrina() {
  const trofeos = datos.trofeos || [];
  return `<div class="vitrina">${trofeos.map(t => `<figure class="trofeo">
      <div class="hueco3d" data-trofeo="${esc(t.id)}"><i class="giro" role="img" aria-label="Cargando trofeo"></i></div>
      <figcaption class="placa">${esc(t.nombre)}<small>${t.ganador ? 'Ganado por ' + esc(t.ganador) : 'Puesto por ' + esc(persona(t.autor).nombre)}</small></figcaption>
      ${t.autor === datos.yo.id || gestiono() ? `<button class="texto-b peligro" data-hacer="borrarTrofeo" data-id="${esc(t.id)}">Quitar</button>` : ''}
    </figure>`).join('') || '<p class="suave vacio">La vitrina está vacía. Los trofeos llegan al superar retos, o puedes crear uno arriba.</p>'}</div>`;
}
let cargaVisor = null;
function visor3d() {
  return cargaVisor || (cargaVisor = new Promise((ok, mal) => {
    const js = document.createElement('script');
    js.type = 'module';
    js.src = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@4/dist/model-viewer.min.js';
    js.onload = ok;
    js.onerror = () => { cargaVisor = null; js.remove(); mal(new Error('No se ha podido cargar el visor 3D')); };
    document.head.append(js);
  }));
}
// Se descarga por trozos la primera vez y se guarda en el móvil, como el Lab
async function archivoPrivado(accion, datosPeticion, id) {
  const clave = `https://lab.local/${id}`;
  let archivo = await copia(clave);
  if (archivo) return archivo;
  const partes = [];
  let inicio = 0, r;
  do {
    r = await api(accion, { ...datosPeticion, inicio });
    const bytes = Uint8Array.from(atob(r.datos), c => c.charCodeAt(0));
    if (!bytes.length) throw new Error('La descarga se ha interrumpido');
    partes.push(new Blob([bytes])); inicio += bytes.length;
  } while (inicio < r.total);
  archivo = new Blob(partes);
  await copia(clave, archivo);
  return archivo;
}
const modelos = new Map(); // los ya puestos se reutilizan al repintar
let colocando = false;
async function colocarTrofeos() {
  if (colocando) return;
  colocando = true;
  let hueco;
  while ((hueco = $('.hueco3d:not([data-listo])'))) {
    const id = hueco.dataset.trofeo;
    hueco.dataset.listo = '1';
    try {
      let m = modelos.get(id);
      if (!m) {
        await visor3d();
        const archivo = await archivoPrivado('verTrofeo', { trofeo: id }, id);
        m = document.createElement('model-viewer');
        m.setAttribute('camera-controls', '');
        m.setAttribute('touch-action', 'pan-y'); // se puede seguir bajando la página
        m.setAttribute('shadow-intensity', '1');
        m.setAttribute('interaction-prompt', 'none');
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) m.setAttribute('auto-rotate', '');
        m.addEventListener('error', () => { modelos.delete(id); m.replaceWith('Este modelo no se puede mostrar'); });
        m.src = URL.createObjectURL(archivo);
        modelos.set(id, m);
      }
      m.alt = 'Trofeo en 3D';
      // La pantalla puede haberse repintado mientras se descargaba
      $(`.hueco3d[data-trofeo="${CSS.escape(id)}"]`)?.replaceChildren(m);
    } catch (e) { hueco.textContent = e.message; }
  }
  colocando = false;
}

// ---------- Controlador ----------
let espacio = null;       // último dato de almacenamiento recibido
const COLORES = [['', 'Azul'], ['verde', 'Verde'], ['rojo', 'Rojo'], ['morado', 'Morado']];
function pantallaControlador() {
  const b = datos.banda;
  return `<h2>Almacenamiento Drive</h2>
    <div id="alertaEspacio" role="status"></div>
    <div id="donut"></div>
    <div id="detalle" class="caja"><p class="suave">Calculando el espacio...</p></div>
    <h2>Visualización</h2>
    <form data-form="visual" class="bloque">
      <div class="fila">${avatar(b, 'grande')}<label class="crece">Foto del grupo<input type="file" name="foto" accept="image/*"></label></div>
      ${campo('Nombre', 'nombre', b.nombre, { required: true, maxLength: 40 })}
      ${area('Descripción', 'descripcion', b.descripcion, 500, 'Quiénes sois')}
      ${b.portada ? `<div class="portadaActual"><img class="portada" src="${esc(b.portada)}" alt="Portada actual"><button type="button" data-hacer="quitarPortada">Quitar portada</button></div>` : ''}
      <label>Portada del grupo<input type="file" name="portada" accept="image/*"></label>
      <input type="hidden" name="sinPortada" value="">
      ${lista('Color del grupo', 'color', b.color, COLORES)}
      <button class="principal">Guardar</button>
    </form>`;
}
const cajaDonut = document.createElement('div'); // se conserva al repintar
function dibujarEspacio() {
  const hueco = $('#donut');
  if (!hueco || !espacio || !window.Almacen) return;
  const e = espacio, fmt = window.Almacen.fmt;
  const app = e.planes + e.trofeos + e.lab;
  const libre = e.limite ? Math.max(0, e.limite - e.usado) : 0;
  const secciones = [
    ['Planes', e.planes, '#3d7bff'], ['Trofeos', e.trofeos, '#ffb224'], ['Lab', e.lab, '#c86ff0'],
    ['Papelera', e.papelera, '#f0653d'], ['Otros', Math.max(0, e.usado - app - e.papelera), '#38bdf8'], ['Libre', libre, '#34c759']
  ];
  const lleno = e.limite ? Math.floor(e.usado * 100 / e.limite) : 0;
  $('#alertaEspacio').innerHTML = lleno < 80 ? '' : `<div class="alerta${lleno >= 95 ? ' grave' : ''}">
    <strong>${lleno >= 95 ? 'El Drive está casi lleno' : 'El Drive se está llenando'}: ${lleno} %</strong>
    <p>Quedan ${fmt(libre)} libres. Descarga los álbumes antiguos, comprueba que se han guardado y bórralos para siempre.</p>
    ${e.papelera ? `<p>En la papelera hay ${fmt(e.papelera)}. Vaciarla desde Google Drive también libera espacio.</p>` : ''}</div>`;
  hueco.replaceChildren(cajaDonut);
  const cats = secciones.filter(s => s[1] > 0).map(([name, amount, hue]) => ({ name, amount, hue }));
  if (cats.length) window.Almacen.pintar(cajaDonut, cats, e.usado);
  $('#detalle').innerHTML = `<table class="tabla"><tbody>${secciones.slice(0, 5).map(([n, v]) => `<tr><th>${n}</th><td>${fmt(v)}</td></tr>`).join('')}
    <tr class="total"><th>Ocupado</th><td>${fmt(e.usado)}</td></tr>
    <tr><th>Libre</th><td>${e.limite ? fmt(libre) : 'Sin límite'}</td></tr>
    ${e.limite ? `<tr><th>Capacidad</th><td>${fmt(e.limite)}</td></tr>` : ''}</tbody></table>
    <p class="suave">"Planes" son las fotos y vídeos de los álbumes. "Otros" es lo demás de esa cuenta de Google (correo, fotos, archivos).</p>
    <button data-hacer="actualizarEspacio">Actualizar</button>`;
}
async function cargarEspacio() {
  if (!$('#donut')) return;
  try {
    dibujarEspacio();
    espacio = await api('almacenamiento');
    dibujarEspacio();
  } catch (e) {
    const d = $('#detalle');
    if (d) d.innerHTML = `<p>${esc(e.message)}</p><button data-hacer="actualizarEspacio">Reintentar</button>`;
  }
}

// El modo oscuro sigue al móvil. El donut lo lee de este atributo
const oscuro = matchMedia('(prefers-color-scheme: dark)');
const tono = () => { document.documentElement.dataset.fill = oscuro.matches ? 'dark' : 'light'; };
oscuro.addEventListener('change', tono);
tono();

const sinConexion = () => '<p>Conectando...</p><button data-hacer="reintentar">Reintentar</button> <button data-hacer="cerrarSesion">Cerrar sesión</button> <button data-hacer="cambiarServidor">Cambiar servidor</button>';

// ---------- Planes ----------
const CATEGORIAS = ['Deporte', 'Ocio', 'Gastronomía', 'Naturaleza', 'Cultura', 'Aprendizaje', 'Otra'];
const SUGERENCIAS = ['principiantes', 'para todos los niveles', 'al aire libre', 'gratis', 'bajo techo'];
const REPETIR = { semanal: 'Cada semana', quincenal: 'Cada dos semanas', mensual: 'Cada mes' };
const MODALIDAD = { individual: 'Individual', equipos: 'Por equipos', grupal: 'Grupal' };
const misAnillos = e => ({ voy: e.participantes, quiza: e.quiza || [], no: e.novan || [] });
const enlace = (url, texto) => `<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${texto}</a>`;
const mapaUrl = q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
const chips = e => [e.categoria, ...(e.etiquetas || [])].filter(Boolean).map(t => `<span class="etiqueta">${esc(t)}</span>`).join(' ');
const fechas = e => [cuando(e.inicio), e.fin ? 'hasta ' + cuando(e.fin) : ''].filter(Boolean).map(esc).join(' ');
const nombres = ids => ids.map(id => esc(persona(id).nombre)).join(', ');
const numero = n => Number(n).toLocaleString('es-ES', { maximumFractionDigits: 2 });

// Para apuntarse se desliza; lo demás son botones
function botonesAsistencia(e, lugar = 'lista') {
  if (e.terminado || e.creador === datos.yo.id) return '';
  const yo = datos.yo.id, va = e.participantes.includes(yo);
  const reto = e.tipo === 'reto';
  const tarde = reto && e.unirseTarde === false && e.inicio && new Date(e.inicio) <= new Date();
  const vencido = !reto && e.limite && new Date(e.limite) <= new Date();
  const boton = (r, texto, activo, parado) =>
    `<button data-hacer="responder" data-id="${esc(e.id)}" data-r="${r}" class="${activo ? 'elegido' : ''}" aria-pressed="${!!activo}" ${parado ? 'disabled' : ''}>${texto}</button>`;
  if (va) return `<div class="fila botonera"><span class="vas">✓ Estás dentro</span>${boton('no', reto ? 'Desapuntarme' : 'No voy')}</div>`;
  if (tarde) return '<p class="suave">Ya ha empezado y no admite gente nueva</p>';
  const otros = reto ? '' : `<div class="fila botonera">${boton('quiza', 'Quizá', (e.quiza || []).includes(yo), vencido)}${boton('no', 'No voy', (e.novan || []).includes(yo))}</div>`;
  return (vencido ? '<p class="suave">Plazo para apuntarse cerrado</p>'
    : hueco('deslizar', `${lugar}:${e.id}`, {}, 'pz-desliza')) + otros;
}

// Barra de avance
function barra(valor, meta, unidad) {
  const pct = Math.min(100, Math.round(valor / meta * 100));
  return `<div class="barra" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
    <div class="suave">${unidad === '%' ? pct + ' %' : numero(valor) + ' de ' + numero(meta) + ' ' + esc(unidad)}${valor >= meta ? ' · ¡Meta cumplida!' : ''}</div>`;
}
const metaDe = e => ({ meta: e.meta || 100, unidad: e.meta ? e.unidad || '' : '%' });
const valorDe = (e, id) => e.progreso?.[id]?.v || 0;
const sumaDe = (e, ids) => ids.reduce((s, id) => s + valorDe(e, id), 0);

function progresoReto(e) {
  const { meta, unidad } = metaDe(e);
  const yo = datos.yo.id, va = e.participantes.includes(yo);
  const equipos = e.modalidad === 'equipos', grupal = e.modalidad === 'grupal';
  // Sin meta numérica cada uno va en porcentaje: en grupo se hace la media
  const total = ids => e.meta ? sumaDe(e, ids) : ids.length ? sumaDe(e, ids) / ids.length : 0;
  let html = '<h2>Progreso</h2>';
  if (va && equipos) {
    html += `<div class="caja">Tu equipo<div class="fila">${e.equipos.map((n, i) =>
      `<button data-hacer="equipo" data-id="${esc(e.id)}" data-r="${i}" class="${e.equipoDe?.[yo] === i ? 'elegido' : ''}" ${e.terminado ? 'disabled' : ''}>${esc(n)}</button>`).join('')}</div></div>`;
  }
  if (va && !e.terminado) {
    html += `<form data-form="avance" data-id="${esc(e.id)}" class="caja">
      ${campo(`Mi avance total (${unidad || 'cantidad'})`, 'valor', valorDe(e, yo) || '', { required: true, min: 0, max: e.meta ? undefined : 100, step: 'any', inputMode: 'decimal' }, 'number')}
      <button class="principal">Guardar mi avance</button></form>`;
  }
  if (grupal) html += `<div class="caja"><b>Entre todos</b>${barra(total(e.participantes), meta, unidad)}</div>`;
  let filas = equipos
    ? e.equipos.map((n, i) => {
      const ids = e.participantes.filter(id => e.equipoDe?.[id] === i);
      return { nombre: n, detalle: nombres(ids) || 'Sin gente todavía', valor: total(ids) };
    })
    : e.participantes.map(id => ({ nombre: persona(id).nombre, detalle: '', valor: valorDe(e, id), t: e.progreso?.[id]?.t || '9' }));
  if (e.ranking) filas.sort((a, b) => b.valor - a.valor || String(a.t).localeCompare(String(b.t)));
  html += `<div class="caja">${e.ranking ? '<b>Clasificación</b>' : ''}${filas.map((f, i) => `<div class="puesto">
    <div><b>${e.ranking ? (['🥇', '🥈', '🥉'][i] && f.valor > 0 ? ['🥇', '🥈', '🥉'][i] : (i + 1) + '.') + ' ' : ''}${esc(f.nombre)}</b> <span class="suave">${f.detalle}</span></div>
    ${barra(f.valor, meta, unidad)}</div>`).join('')}</div>`;
  if (equipos) {
    const sueltos = e.participantes.filter(id => e.equipoDe?.[id] === undefined);
    if (sueltos.length) html += `<p class="suave">Sin equipo: ${nombres(sueltos)}</p>`;
  }
  return html;
}

// Cada plan es una publicación: quién, foto, datos y acciones
function tarjeta(e) {
  const reto = e.tipo === 'reto', n = e.participantes.length;
  const { meta, unidad } = metaDe(e);
  const autor = persona(e.creador);
  return `<article class="post">
    <header>${avatar(autor)}<div class="crece"><b>${esc(autor.nombre)}</b><div class="suave">${esc(e.lugar || rol(e))}</div></div><span class="etiqueta">${reto ? 'Reto' : 'Quedada'}</span></header>
    ${e.portada ? `<button class="foto" data-hacer="verPlan" data-id="${esc(e.id)}"><img class="portada" data-portada="${esc(e.id)}" src="${esc(e.portada)}" alt="${esc(e.nombre)}"></button>` : ''}
    <div class="cuerpo">
      <h3>${esc(e.nombre)}</h3>
      <div class="suave">${fechas(e)}</div>
      ${reto && e.objetivo ? `<div>${esc(e.objetivo)}</div>` : ''}
      ${!reto && e.precio ? `<div>${esc(e.precio)}</div>` : ''}
      <div class="suave">${n} ${n === 1 ? 'persona apuntada' : 'personas apuntadas'}${e.trofeo ? ' · Con trofeo' : ''}</div>
      <div class="chips">${reto && e.dificultad ? `<span class="etiqueta">${esc(e.dificultad)}</span> ` : ''}${chips(e)}
        ${e.repetir ? `<span class="etiqueta">${REPETIR[e.repetir]}</span>` : ''}
        ${e.terminado ? '<span class="etiqueta">Finalizado</span>' : ''}
        ${reto && e.superado !== null ? `<span class="etiqueta">${e.superado ? 'Superado' : 'No superado'}</span>` : ''}</div>
      ${reto && e.modalidad === 'grupal' ? barra(e.meta ? sumaDe(e, e.participantes) : sumaDe(e, e.participantes) / (n || 1), meta, unidad) : ''}
      ${botonesAsistencia(e)}
      <button class="ancho" data-hacer="verPlan" data-id="${esc(e.id)}">Ver ${reto ? 'reto' : 'quedada'}</button>
    </div></article>`;
}

// ---------- El carrete ----------
const empezado = e => !!e.inicio && new Date(e.inicio) <= new Date();
const sinRevelar = e => !e.terminado || (e.revela && new Date(e.revela) > new Date());
const camara = e => `<div class="fila botonera camara">
  <label class="principal">Hacer foto<input type="file" data-subir="${esc(e.id)}" accept="image/*" capture="environment" hidden></label>
  <label class="boton">Grabar vídeo<input type="file" data-subir="${esc(e.id)}" accept="video/*" capture="environment" hidden></label></div>`;
const galeria = (e, texto = 'Añadir de la galería') =>
  `<label class="boton ancho">${texto}<input type="file" data-subir="${esc(e.id)}" accept="image/*,video/*" multiple hidden></label>`;
const cuantas = n => n === 1 ? '1 recuerdo guardado' : (n || 0) + ' recuerdos guardados';
function carrete(e) {
  const va = e.participantes.includes(datos.yo.id);
  let dentro;
  if (!e.terminado && !empezado(e)) dentro = '<p class="suave">Se abre cuando empiece. Nadie verá las fotos hasta la mañana siguiente.</p>';
  else if (!e.terminado) dentro = `<p>${cuantas(e.nFotos)}. Nadie los ve hasta la mañana siguiente.</p>${va ? camara(e) : '<p class="suave">Apúntate para hacer fotos.</p>'}`;
  else if (sinRevelar(e)) dentro = `<p>${cuantas(e.nFotos)}. Se revela el ${esc(cuando(e.revela))}.</p>${galeria(e)}`;
  else dentro = `<button class="principal" data-hacer="irAlbum" data-id="${esc(e.id)}">Ver el álbum</button>`;
  return `<h2>Carrete</h2><div class="carrete">${dentro}</div>`;
}

// Ficha completa de un plan
function fichaPlan(e) {
  const reto = e.tipo === 'reto', yo = datos.yo.id;
  const manda = e.creador === yo || soyLider();
  const gente = misAnillos(e);
  const dato = (titulo, v) => v ? `<div class="dato"><b>${titulo}</b><div class="texto">${esc(v)}</div></div>` : '';
  const sitio = e.mapa ? e.mapa.lat + ',' + e.mapa.lng : e.punto;
  const actividades = String(e.actividades || '').split('\n').map(x => x.trim()).filter(Boolean);
  const telefono = String(e.contacto || '').replace(/\D/g, '');
  const wa = telefono.length === 9 ? '34' + telefono : telefono;
  const enChat = e.participantes.includes(yo) || gente.quiza.includes(yo) || soyLider();
  const cuerpo = reto
    ? [dato('Objetivo', e.objetivo),
      dato('Para superarlo', [e.meta ? numero(e.meta) + ' ' + (e.unidad || '') : '', e.requisito].filter(Boolean).join('. ')),
      dato('Modalidad', MODALIDAD[e.modalidad]), dato('Dificultad', e.dificultad), dato('Material necesario', e.material),
      e.unirseTarde === false ? dato('Inscripción', 'Solo antes de que empiece') : '']
    : [e.punto || e.mapa ? `<div class="dato"><b>Punto de encuentro</b><div class="texto">${esc(e.punto)}</div>${enlace(mapaUrl(sitio), 'Cómo llegar')}</div>` : '',
      e.mapa ? `<div class="mapa" id="mapaFicha" data-lat="${esc(e.mapa.lat)}" data-lng="${esc(e.mapa.lng)}"></div>` : '',
      dato('Precio aproximado', e.precio), dato('Qué hay que llevar', e.llevar),
      actividades.length ? `<div class="dato"><b>Plan del día</b><ol>${actividades.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>` : '',
      dato('Requisitos para asistir', e.requisitos), dato('Si llueve o surge un imprevisto', e.planB),
      dato('Apuntarse antes del', cuando(e.limite)), dato('Se repite', REPETIR[e.repetir])];
  return `<article class="detalle">
      ${e.portada ? `<img class="portada" style="view-transition-name:portada" src="${esc(e.portada)}" alt="">` : ''}
      <div class="fila"><h1 class="crece">${esc(e.nombre)}</h1><span class="etiqueta">${reto ? 'Reto' : 'Quedada'}</span></div>
      <div class="chips">${chips(e)}</div>
      <div class="suave">${fechas(e)}</div>
      ${e.lugar ? `<div>📍 ${enlace(mapaUrl(e.lugar), esc(e.lugar))}</div>` : ''}
      ${e.descripcion ? `<p class="texto">${esc(e.descripcion)}</p>` : ''}
      <div>${rol(e)}: <b>${esc(persona(e.creador).nombre)}</b></div>
      ${wa ? `<div>${enlace('https://wa.me/' + wa, 'Escribir por WhatsApp')} o ${enlace('tel:' + telefono, 'llamar')}</div>` : ''}
      ${e.trofeo ? `<div>Trofeo en juego: <b>${esc(e.trofeo)}</b></div>` : ''}
      <div class="chips">${e.terminado ? '<span class="etiqueta">Finalizado</span>' : ''}
        ${reto && e.superado !== null ? `<span class="etiqueta">${e.superado ? 'Superado' : 'No superado'}</span>` : ''}</div>
      ${botonesAsistencia(e, 'ficha')}
      ${enChat ? '<button class="ancho" data-hacer="irChat">Abrir el chat</button>' : ''}
    </article>
    ${carrete(e)}
    ${cuerpo.some(Boolean) ? `<div class="caja">${cuerpo.join('')}</div>` : ''}
    ${reto ? progresoReto(e) : ''}
    <h2>${reto ? 'Participantes' : 'Asistentes'}</h2>
    <div class="caja">${reto ? nombres(e.participantes) : [['Van', gente.voy], ['Quizá', gente.quiza], ['No van', gente.no]]
      .filter(x => x[1].length).map(x => `<div><b>${x[0]} (${x[1].length})</b>: ${nombres(x[1])}</div>`).join('')}</div>
    <h2>Chat</h2>
    ${enChat ? `<div class="caja"><div id="chat" class="chat" data-id="${esc(e.id)}" aria-live="polite"><p><i class="giro" role="img" aria-label="Cargando mensajes"></i></p></div>
      <form data-form="mensaje" data-id="${esc(e.id)}" class="fila envio"><input name="texto" class="crece" maxlength="500" placeholder="Escribe un mensaje" autocomplete="off" aria-label="Mensaje" required><button>Enviar</button></form></div>`
      : '<p class="suave">Apúntate para leer y escribir en el chat.</p>'}
    ${manda ? `<h2>Organizar</h2><div class="fila">
      ${!e.terminado ? `<button data-hacer="finalizar" data-id="${esc(e.id)}">Finalizar</button>` : ''}
      ${e.terminado && reto ? `<button data-hacer="siSuperado" data-id="${esc(e.id)}">Superado</button><button data-hacer="noSuperado" data-id="${esc(e.id)}">No superado</button>` : ''}
      <button data-hacer="editar" data-id="${esc(e.id)}">Editar</button><button class="peligro" data-hacer="borrar" data-id="${esc(e.id)}">Borrar</button></div>` : ''}`;
}

function pantallaPlanes() {
  const abierto = datos.eventos.find(e => e.id === planAbierto);
  if (abierto) return fichaPlan(abierto);
  const orden = (a, b) => (a.inicio || '9').localeCompare(b.inicio || '9');
  const pendientes = datos.eventos.filter(e => !e.terminado).sort(orden);
  const hechos = datos.eventos.filter(e => e.terminado).sort(orden).reverse();
  const encuestas = (datos.encuestas || []).slice().reverse();
  return `<div class="fila botonera"><button class="azul crece" data-hacer="nuevo">Nuevo plan</button><button class="crece" data-hacer="nuevaEncuesta">Nueva encuesta</button></div>
    ${encuestas.length ? '<h2>Encuestas</h2>' + encuestas.map(q => encuesta(q, 'planes')).join('') : ''}
    ${pendientes.map(tarjeta).join('') || '<p class="suave vacio">No hay nada pendiente. Crea el próximo plan.</p>'}
    ${hechos.length ? '<h2>Finalizados</h2>' + hechos.map(e => `<button class="linea ancho" data-hacer="verPlan" data-id="${esc(e.id)}">
      ${e.portada ? `<img class="mini" data-portada="${esc(e.id)}" src="${esc(e.portada)}" alt="">` : '<span class="mini"></span>'}
      <span class="crece"><b>${esc(e.nombre)}</b><span class="suave">${esc(cuando(e.inicio))}</span></span></button>`).join('') : ''}`;
}

// ---------- Encuestas ----------
function encuesta(q, lugar) {
  const votos = Object.entries(q.votos || {});
  const total = votos.filter(v => v[1].length).length;
  return `<section class="encuesta">
    <div class="fila"><h3 class="crece">${esc(q.pregunta)}</h3>${q.autor === datos.yo.id || gestiono() ? `<button class="texto-b peligro" data-hacer="borrarEncuesta" data-id="${esc(q.id)}">Borrar</button>` : ''}</div>
    <div class="suave">${esc(persona(q.autor).nombre)} · ${total} ${total === 1 ? 'voto' : 'votos'}</div>
    ${q.opciones.map((o, i) => {
      const quien = votos.filter(v => v[1].includes(i)).map(v => v[0]);
      return `<div class="eleccion"><div class="crece"><div class="fila"><span class="crece">${esc(o)}</span><b>${quien.length}</b></div>
        <div class="barra"><span style="width:${total ? quien.length / total * 100 : 0}%"></span></div>
        <div class="suave">${nombres(quien)}</div></div>
        ${hueco('interruptor', `${lugar}:${q.id}:${i}`, { valor: quien.includes(datos.yo.id), etiqueta: o }, 'pz-voto')}</div>`;
    }).join('')}</section>`;
}
function formularioEncuesta() {
  modal(`<h2>Nueva encuesta</h2><form data-form="encuesta">
    ${campo('Pregunta', 'pregunta', '', { required: true, maxLength: 120 })}
    ${campo('Opción 1', 'o1', '', { required: true, maxLength: 60 })}
    ${campo('Opción 2', 'o2', '', { required: true, maxLength: 60 })}
    ${[3, 4, 5, 6].map(i => campo(`Opción ${i} (si quieres)`, 'o' + i, '', { maxLength: 60 })).join('')}
    <p class="suave">Cada persona puede marcar varias.</p>
    <button class="principal">Publicar encuesta</button></form>`);
}

// ---------- Inicio ----------
function actividad() {
  const cosas = [
    ...datos.eventos.filter(e => e.creado).map(e => ({ f: e.creado, q: e.creador, t: `creó ${e.tipo === 'reto' ? 'el reto' : 'la quedada'} ${e.nombre}` })),
    ...(datos.trofeos || []).map(x => ({ f: x.fecha, q: x.autor, t: x.ganador ? `${x.nombre}: ganado por ${x.ganador}` : `puso el trofeo ${x.nombre}`, solo: !!x.ganador })),
    ...datos.lab.map(x => ({ f: x.fecha, q: x.autor, t: `añadió ${x.nombre} al Lab` }))
  ].sort((a, b) => String(b.f).localeCompare(String(a.f))).slice(0, 6);
  return cosas.length ? '<h2>Lo último</h2>' + cosas.map(c => `<div class="linea">${avatar(persona(c.q))}<div class="crece">
    ${c.solo ? '' : `<b>${esc(persona(c.q).nombre)}</b> `}${esc(c.t)}<div class="suave">${esc(cuando(c.f))}</div></div></div>`).join('') : '';
}
// Planes de hace un año (o más), con dos días de margen
function talDia() {
  const hoy = new Date();
  return datos.eventos.filter(e => {
    if (!e.inicio || !e.nFotos || sinRevelar(e)) return false;
    const d = new Date(e.inicio);
    if (d.getFullYear() >= hoy.getFullYear()) return false;
    const este = new Date(hoy.getFullYear(), d.getMonth(), d.getDate());
    return Math.abs(este - new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) <= 2 * 86400000;
  });
}
const miniaturaDrive = (id, ancho = 400) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${ancho}`;
// El Tilín: planes improvisados que duran dos horas
const CAMPANA = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 8H4c0-1 2-2 2-8"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
function zonaTilin() {
  const activos = (datos.tilines || []).filter(t => t.hasta > Date.now());
  const nombre = id => (datos.banda.miembros.find(m => m.id === id) || {}).nombre || 'Alguien';
  const tarjetas = activos.map(t => {
    const mio = t.autor === datos.yo.id;
    const van = Object.keys(t.respuestas).filter(id => t.respuestas[id] === 'voy').map(nombre);
    const pasan = Object.values(t.respuestas).filter(r => r === 'paso').length;
    const min = Math.ceil((t.hasta - Date.now()) / 60000);
    const boton = (r, texto) => `<button data-hacer="${r === 'voy' ? 'tilinVoy' : 'tilinPaso'}" data-id="${esc(t.id)}" class="${t.respuestas[datos.yo.id] === r ? 'elegido' : ''}" aria-pressed="${t.respuestas[datos.yo.id] === r}">${texto}</button>`;
    return `<div class="destacado tilin"><div class="suave">${mio ? 'Tu Tilín' : 'Tilín de ' + esc(nombre(t.autor))}, quedan ${min >= 60 ? Math.floor(min / 60) + ' h ' : ''}${min % 60} min</div>
      <b>${esc(t.texto)}</b>
      <div class="suave">${van.length ? 'Van: ' + esc(van.join(', ')) : 'Nadie se ha apuntado aún'}${pasan ? `. Pasan: ${pasan}` : ''}</div>
      <div class="fila">${mio ? `<button data-hacer="tilinFin" data-id="${esc(t.id)}">Terminar</button>` : boton('voy', 'Voy') + boton('paso', 'Paso')}</div></div>`;
  }).join('');
  const lanzado = activos.some(t => t.autor === datos.yo.id);
  return (lanzado ? '' : `<button class="principal lanzar-tilin" data-hacer="tilin">${CAMPANA} Tocar el Tilín</button>`) + tarjetas;
}
function formularioTilin() {
  modal(`<h2>Tocar el Tilín</h2>
    <form data-form="tilin">
      ${campo('¿Qué propones?', 'texto', '', { maxLength: 80 })}
      <p class="pista">Avisa a todo el grupo y desaparece a las dos horas.</p>
      <button class="principal">Avisar al grupo</button>
    </form>`);
}

// ---------- Awards: la gala anual ----------
const SECCION = { cajon: 'Sección de cajón', polemica: 'Sección Polémica', especial: 'Premio especial' };
const ESTADO = { votando: 'Votaciones abiertas', cerrada: 'Votaciones cerradas', gala: 'Gala en directo', celebrada: 'Celebrada' };
let galaAbierta = null, galaVista = null;
let preguntaAbierta = null, colaVotos = Promise.resolve();
const REGLAS = [['cajon', 'Sección de Cajón', 'Te puedes votar'], ['polemica', 'Sección Polémica', 'No te puedes votar'], ['especial', 'Premio especial', 'El ganador lo eliges tú']];
async function pantallaAwards() {
  const galas = [...(datos.galas || [])].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  const g = galas.find(x => x.id === galaAbierta);
  if (g) {
    if (!galaVista || galaVista.id !== g.id || g.v > galaVista.v) {
      try { galaVista = (await api('gala', { gala: g.id })).gala; }
      catch (e) { return `<div class="acceso">${sinConexion()}</div>`; }
    }
    return pantallaGala(galaVista);
  }
  return `${soyLider() ? '<button class="ancho principal" data-hacer="nuevaGala">Nueva gala</button>' : ''}
    ${galas.map(x => `<button class="destacado gala-ficha" data-hacer="verGala" data-id="${esc(x.id)}">
      <b>${esc(x.nombre)}</b><span class="suave">${x.fecha ? cuando(x.fecha) + ' · ' + new Date(x.fecha).getFullYear() : ''}</span>
      <span class="suave">${x.premios} premios. ${ESTADO[x.estado]}${x.falta ? '. Te falta votar' : ''}</span></button>`).join('')
    || '<p class="suave vacio">Todavía no hay ninguna gala.</p>'}`;
}
const descripcion = c => c.desc ? `<p class="suave desc">${esc(c.desc)}</p>` : '';
const elegidosDe = (g, c) => (g.misVotos[c.id] || '').split('+').filter(x => x);
const candidatos = (g, c) => g.personas.filter(x => !(c.seccion === 'polemica' && x.id === datos.yo.id));
// Cada pregunta es una encuesta; solo la abierta pinta sus interruptores, para que el móvil vaya ligero
function pregunta(g, c) {
  const mios = elegidosDe(g, c), pide = c.pareja ? 2 : 1, abierta = preguntaAbierta === c.id;
  const nombres = mios.map(id => (g.personas.find(x => x.id === id) || {}).nombre || '').join(' y ');
  return `<section class="encuesta">
    <button class="abrir" data-hacer="abrirPregunta" data-id="${esc(c.id)}" aria-expanded="${abierta}"><h3>${esc(c.nombre)}</h3>
      <span class="suave">${mios.length === pide ? 'Tu voto: ' + esc(nombres) : mios.length ? esc(nombres) + ', elige otra persona' : c.pareja ? 'Sin votar. Elige dos personas' : 'Sin votar'}</span></button>
    ${descripcion(c)}
    ${abierta ? candidatos(g, c).map((x, i) => `<div class="voto"><span class="crece">${esc(x.nombre)}</span>
      ${hueco('interruptor', `gala:${c.id}:${i}`, { valor: mios.includes(x.id), etiqueta: x.nombre }, 'pz-voto')}</div>`).join('') : ''}
  </section>`;
}
function votarPremio(cat, i, valor) {
  const g = galaVista, c = g?.cats.find(x => x.id === cat);
  if (!c) return;
  const persona = candidatos(g, c)[i].id;
  let quienes = elegidosDe(g, c).filter(x => x !== persona);
  if (valor) quienes = quienes.concat(persona).slice(c.pareja ? -2 : -1);
  g.misVotos[cat] = quienes.join('+');
  intentar(pintar);
  // En orden, para que un toque rápido no pise al anterior
  colaVotos = colaVotos.then(() => api('votarGala', { gala: g.id, cat, quienes })).then(actualizar)
    .catch(e => { aviso(e.message); galaVista = null; intentar(pintar); });
}
function premio(g, c) {
  const enDirecto = g.estado === 'gala' && g.presenta;
  let cuerpo = '';
  if (c.paso === 0) {
    cuerpo = enDirecto ? `<button class="principal" data-hacer="nominados" data-id="${esc(c.id)}">Mostrar nominados</button>` : '<p class="suave">Aún no se ha desvelado</p>';
  } else {
    cuerpo = `<ul class="nominados">${c.nominados.map(n => {
      const gana = c.paso === 2 && c.ganadores.includes(n.id);
      return `<li class="${gana ? 'gana' : ''}"><span>${esc(n.nombre)}</span>${c.paso === 2 && c.pct[n.id] !== undefined ? `<small>${c.cuantos?.[n.id] !== undefined ? c.cuantos[n.id] + (c.cuantos[n.id] === 1 ? ' voto, ' : ' votos, ') : ''}${c.pct[n.id]}%</small>` : ''}
        ${gana ? `<em>${c.medalla.includes(n.id) ? (c.pareja ? 'Medalla y diploma para los dos' : 'Medalla y diploma') : c.medalla.length ? 'Diploma' : 'Diploma, medalla por decidir'}</em>` : ''}</li>`;
    }).join('')}</ul>`;
    if (c.paso === 1 && enDirecto) cuerpo += `<button class="principal" data-hacer="ganador" data-id="${esc(c.id)}">Desvelar ganador</button>`;
    if (c.paso === 2) {
      if (!c.ganadores.length) cuerpo += '<p class="suave">Nadie ha recibido votos.</p>';
      if (g.presenta && c.ganadores.length > 1 && !c.medalla.length) cuerpo += `<p class="suave">Empate. ¿Para quién es la medalla?</p><div class="fila">${c.nominados.filter(n => c.ganadores.includes(n.id))
        .map(n => `<button data-hacer="darMedalla" data-id="${esc(c.id + '|' + n.id)}">${esc(n.nombre)}</button>`).join('')}</div>`;
      if (c.trofeo) cuerpo += `<div class="hueco3d" data-trofeo="${esc(c.trofeo)}"><i class="giro" role="img" aria-label="Cargando trofeo"></i></div>`;
    }
  }
  return `<article class="premio paso${c.paso}"><h3>${esc(c.nombre)}</h3>${descripcion(c)}${cuerpo}</article>`;
}
function pantallaGala(g) {
  const porSeccion = f => porGrupos(g.cats).map(cs => {
    const html = cs.map(f).join('');
    return html ? `<h2>${esc(cs[0].sec || SECCION[cs[0].seccion])}</h2>${cs[0].seccion === 'polemica' && g.estado === 'votando' ? '<p class="suave">Aquí no puedes votarte.</p>' : ''}${html}` : '';
  }).join('');
  const cabeza = `<div class="gala-cabeza"><h1>${esc(g.nombre)}</h1><p class="suave">${g.fecha ? cuando(g.fecha) : ''}
    ${g.presentadores.length ? '<br>Presentan: ' + esc(g.presentadores.map(id => persona(id).nombre).join(' y ')) : ''}<br>${ESTADO[g.estado]}</p></div>`;
  const boton = (estado, texto, clase = '') => `<button class="ancho ${clase}" data-hacer="estadoGala" data-id="${estado}">${texto}</button>`;
  const lider = soyLider() ? `${g.estado === 'votando' || g.estado === 'cerrada' ? '<button class="ancho" data-hacer="editarGala">Editar categorías y datos</button>' : ''}
    <button class="ancho peligro" data-hacer="borrarGala">Borrar gala</button>` : '';
  if (g.estado === 'votando') {
    const votables = g.cats.filter(c => c.votable);
    return `${cabeza}<p class="suave">Han votado ${g.hanVotado.length} de ${datos.banda.miembros.length}. Nadie ve los votos, tampoco el líder.</p>
      ${votables.length ? `${porSeccion(c => c.votable ? pregunta(g, c) : '')}<p class="suave">Tu voto se guarda al marcarlo y puedes cambiarlo mientras sigan abiertas.</p>` : '<p class="suave">Los resultados de esta gala ya están apuntados. Se desvelan en directo.</p>'}
      ${g.presenta ? boton('cerrada', 'Cerrar votaciones') + boton('gala', 'Empezar la gala', 'principal') : ''}${lider}`;
  }
  if (g.estado === 'cerrada') {
    return `${cabeza}${g.preparar ? `<div class="destacado"><b>Para preparar</b><div>${g.preparar.medallas} medallas y ${g.preparar.diplomas} diplomas</div></div>` : ''}
      <h2>Premios</h2><ol>${g.cats.map(c => `<li>${esc(c.nombre)}</li>`).join('')}</ol>
      ${g.presenta ? boton('gala', 'Empezar la gala', 'principal') + boton('votando', 'Reabrir votaciones') : ''}${lider}`;
  }
  return `${cabeza}${g.estado === 'gala' ? `<details><summary>Índice</summary><ol>${g.cats.map(c => `<li>${esc(c.nombre)}</li>`).join('')}</ol></details>` : ''}
    ${porSeccion(c => premio(g, c))}
    ${g.estado === 'gala' && g.presenta && g.cats.every(c => c.paso === 2) ? boton('celebrada', 'Terminar la gala', 'principal') : ''}${lider}`;
}
// Una gala a medias es mucho escribir: se pregunta antes de cerrarla
const seguirSinGuardar = () => !$('#modal .b-pregunta') || confirmar('¿Cerrar sin guardar la gala?');
$('#modal').addEventListener('cancel', ev => { if (!seguirSinGuardar()) ev.preventDefault(); });
const porGrupos = cats => cats.reduce((r, c) => {
  const u = r[r.length - 1];
  if (u && u[0].seccion === c.seccion && u[0].sec === c.sec) u.push(c); else r.push([c]);
  return r;
}, []);
// El formulario se va construyendo: secciones, dentro preguntas y, si ya se saben, resultados
function trozo(padre, html) {
  const caja = document.createElement('div');
  caja.innerHTML = html.trim();
  const el = caja.firstElementChild;
  padre.append(el);
  montar(el);
  return el;
}
function ponerSeccion(s) {
  const previas = $('#modal').querySelectorAll('.b-seccion').length;
  const regla = s ? s.seccion : previas === 1 ? 'polemica' : previas > 1 ? 'especial' : 'cajon';
  const nombre = s?.sec || REGLAS.find(r => r[0] === regla)[1];
  const el = trozo($('#modal .secciones'), `<div class="b-seccion">
    <label>Nombre de la sección<input class="s-nombre" required maxlength="60" value="${esc(nombre)}"></label>
    <label>Normas<select class="s-regla">${REGLAS.map(r => `<option value="${r[0]}" ${r[0] === regla ? 'selected' : ''}>${r[2]}</option>`).join('')}</select></label>
    <div class="preguntas"></div>
    <button type="button" class="ancho" data-hacer="masPregunta">Añadir pregunta</button>
    <button type="button" class="texto-b peligro" data-hacer="quitarBloque">Quitar sección</button></div>`);
  el.dataset.regla = regla;
  return el;
}
function ponerPregunta(seccion, c) {
  const el = trozo(seccion.querySelector('.preguntas'), `<div class="b-pregunta" data-id="${esc(c?.id || '')}">
    ${campo('Pregunta', 'p-nombre', c?.nombre, { required: true, maxLength: 80 })}
    ${campo('Descripción', 'p-desc', c?.desc, { maxLength: 240 }, 'text', 3)}
    <label>Se vota<select class="p-pareja"><option value="">Una persona</option><option value="1" ${c?.pareja ? 'selected' : ''}>Una pareja</option></select></label>
    <label class="solo-cajon">Si hay empate, la medalla es para (opcional)<input class="p-para" list="gente" placeholder="Nombre, o Ana y Luis"></label>
    <label class="solo-especial">Trofeo 3D de la vitrina<select class="p-trofeo"><option value="">Ninguno</option>${(datos.trofeos || []).map(t => `<option value="${esc(t.id)}">${esc(t.nombre)}</option>`).join('')}</select></label>
    <details><summary>Ya tengo el resultado</summary><div class="resultados"></div>
      <button type="button" data-hacer="masResultado">Añadir nombre</button></details>
    <button type="button" class="texto-b peligro" data-hacer="quitarBloque">Quitar pregunta</button></div>`);
  el.classList.toggle('es-pareja', !!c?.pareja);
  return el;
}
function ponerResultado(pregunta) {
  trozo(pregunta.querySelector('.resultados'), `<div class="b-resultado">
    <div class="dos"><input class="r-uno" list="gente" placeholder="Nombre" aria-label="Nombre"><input class="r-dos" list="gente" placeholder="Y su pareja" aria-label="Segundo nombre de la pareja"></div>
    <div class="fila"><input class="r-votos" inputmode="decimal" placeholder="Votos o %" aria-label="Votos o porcentaje">
      <label class="casilla"><input type="checkbox" class="r-gana">Ganador</label>
      <button type="button" class="texto-b peligro" data-hacer="quitarBloque">Quitar</button></div></div>`);
}
function leerFormularioGala() {
  const v = (el, q) => el.querySelector(q).value.trim();
  return [...document.querySelectorAll('#modal .b-seccion')].map(s => ({
    nombre: v(s, '.s-nombre'), regla: v(s, '.s-regla'),
    preguntas: [...s.querySelectorAll('.b-pregunta')].map(p => ({
      id: p.dataset.id, nombre: v(p, '[name=p-nombre]'), desc: v(p, '[name=p-desc]'), pareja: !!v(p, '.p-pareja'),
      para: v(p, '.p-para'), trofeo: v(p, '.p-trofeo'),
      resultados: [...p.querySelectorAll('.b-resultado')].map(r => ({
        quien: [v(r, '.r-uno')].concat(v(p, '.p-pareja') ? [v(r, '.r-dos')] : []),
        votos: v(r, '.r-votos'), gana: r.querySelector('.r-gana').checked
      })).filter(r => r.quien.some(x => x) || r.votos || r.gana)
    }))
  }));
}
function formularioGala(g) {
  modal(`<h2>${g ? 'Editar gala' : 'Nueva gala'}</h2>
    <form data-form="gala" data-id="${esc(g?.id || '')}">
      <label>Nombre<input name="nombre" required maxlength="60" value="${esc(g?.nombre || '')}" placeholder="2ª Gala de Los 11 Tilines Awards"></label>
      <label>Fecha y hora<input type="datetime-local" name="fecha" value="${paraInput(g?.fecha || '')}"></label>
      ${g ? '' : casilla('Ya se celebró (se ven los ganadores al momento)', 'celebrada', false)}
      <p>Presentan</p>${datos.banda.miembros.map(m => `<label class="casilla"><input type="checkbox" class="presenta" value="${esc(m.id)}" ${g?.presentadores.includes(m.id) ? 'checked' : ''}>${esc(m.nombre)}</label>`).join('')}
      <label>Personas sin cuenta que se pueden votar (separadas por comas)<input name="extras" value="${esc(g?.extras.join(', ') || '')}"></label>
      <datalist id="gente">${(g?.personas || datos.banda.miembros).map(x => `<option value="${esc(x.nombre)}">`).join('')}</datalist>
      ${g ? '<p class="pista">Los resultados ya apuntados no se enseñan. Se conservan si no escribes otros.</p>' : ''}
      <div class="secciones"></div>
      <button type="button" class="ancho" data-hacer="masSeccion">Añadir sección</button>
      <button class="principal ancho">Guardar gala</button>
    </form>`);
  if (g) porGrupos(g.cats).forEach(cs => {
    const s = ponerSeccion(cs[0]);
    cs.forEach(c => ponerPregunta(s, c));
  });
}
function irAGala(id) {
  tab = 'awards'; planAbierto = null; albumAbierto = null; galaAbierta = id || null; galaVista = null;
  $('#modal').close(); cerrarPagina();
  intentar(pintar); actualizar();
}
// Durante la gala los móviles miran cada pocos segundos si se ha desvelado algo
let mirando = false;
setInterval(async () => {
  if (mirando || ocupado || document.hidden || tab !== 'awards' || !galaAbierta || !galaVista || !token) return;
  if (galaVista.estado !== 'gala' && galaVista.estado !== 'cerrada') return;
  mirando = true;
  try {
    const g = (await api('gala', { gala: galaAbierta })).gala;
    if (galaVista && g.id === galaAbierta && g.v > galaVista.v) { galaVista = g; await pintar(); }
  } catch (e) {}
  mirando = false;
}, 3500);

// ---------- Cumpleaños ----------
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function elegirCumple(valor = '') {
  const [m, d] = valor.split('-').map(Number);
  const opciones = (lista, sel) => lista.map(([v, t]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${t}</option>`).join('');
  return `<label>Cumpleaños (opcional)</label><div class="par-cumple">
    <select name="cdia" aria-label="Día de cumpleaños"><option value="">Día</option>${opciones(Array.from({ length: 31 }, (_, i) => [i + 1, i + 1]), d)}</select>
    <select name="cmes" aria-label="Mes de cumpleaños"><option value="">Mes</option>${opciones(MESES.map((x, i) => [i + 1, x]), m)}</select></div>`;
}
function leerCumple(f) {
  const d = Number(f.cdia.value), m = Number(f.cmes.value);
  if (!d && !m) return '';
  if (!d || !m || d > new Date(2024, m, 0).getDate()) throw new Error('Revisa el día y el mes del cumpleaños');
  return `${dos(m)}-${dos(d)}`;
}
function diasHasta(cumple) {
  const [m, d] = cumple.split('-').map(Number);
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  let f = new Date(hoy.getFullYear(), m - 1, d);
  if (f < hoy) f = new Date(hoy.getFullYear() + 1, m - 1, d);
  return Math.round((f - hoy) / 86400000);
}
function zonaCumples() {
  const pronto = datos.banda.miembros.filter(m => m.cumple && diasHasta(m.cumple) <= 14).sort((a, b) => diasHasta(a.cumple) - diasHasta(b.cumple));
  const texto = n => n === 0 ? '¡Es hoy!' : n === 1 ? 'Mañana' : `En ${n} días`;
  return pronto.map(m => `<div class="destacado cumple">${avatar(m)}<span class="crece"><b>${m.id === datos.yo.id ? 'Tu cumpleaños' : 'Cumple ' + esc(m.nombre)}</b><span class="suave">${texto(diasHasta(m.cumple))}</span></span></div>`).join('')
    + (datos.yo.cumple ? '' : '<button class="ancho" data-hacer="ponerCumple">Añade tu cumpleaños</button>');
}

async function pantallaInicio() {
  const ahora = Date.now();
  const proximos = datos.eventos.filter(e => !e.terminado).sort((a, b) => (a.inicio || '9').localeCompare(b.inicio || '9'));
  const abiertos = proximos.filter(e => empezado(e) && e.participantes.includes(datos.yo.id));
  const revelados = datos.eventos.filter(e => e.terminado && e.nFotos && e.revela && !sinRevelar(e) && ahora - new Date(e.revela) < 3 * 86400000);
  const siguiente = proximos.find(e => !abiertos.includes(e));
  let recuerdos = '';
  for (const e of talDia().slice(0, 2)) {
    try {
      const a = await api('album', { evento: e.id });
      if (a.archivos.length) recuerdos += `<button class="taldia" data-hacer="irAlbum" data-id="${esc(e.id)}">
        <span><b>${esc(e.nombre)}</b> <span class="suave">${new Date(e.inicio).getFullYear()}</span></span>
        <span class="tira">${a.archivos.slice(0, 3).map(f => `<img referrerpolicy="no-referrer" src="${miniaturaDrive(f.id)}" alt="">`).join('')}</span></button>`;
    } catch (x) {}
  }
  const encuestas = (datos.encuestas || []).slice(-3).reverse();
  return `<div class="historias">
      <button data-hacer="nuevo"><span class="aro mas-plan">+</span><small>Crear</small></button>
      ${proximos.map(e => `<button data-hacer="verPlan" data-id="${esc(e.id)}"><span class="aro">${e.portada ? `<img data-portada="${esc(e.id)}" src="${esc(e.portada)}" alt="">` : `<span>${esc(e.nombre[0].toUpperCase())}</span>`}</span><small>${esc(e.nombre)}</small></button>`).join('')}
    </div>
    ${zonaTilin()}
    ${zonaCumples()}
    ${abiertos.map(e => `<div class="destacado"><b>Carrete abierto: ${esc(e.nombre)}</b><div class="suave">${cuantas(e.nFotos)}. Se revela mañana.</div>${camara(e)}</div>`).join('')}
    ${revelados.map(e => `<div class="destacado"><b>El carrete está revelado</b><div class="suave">${esc(e.nombre)}</div><button class="principal" data-hacer="irAlbum" data-id="${esc(e.id)}">Descubrir las fotos</button></div>`).join('')}
    ${siguiente ? '<h2>Próximo plan</h2>' + tarjeta(siguiente) : abiertos.length || revelados.length ? '' : '<p class="suave vacio">No hay planes a la vista. Pulsa Crear.</p>'}
    ${encuestas.length ? '<h2>Encuestas</h2>' + encuestas.map(q => encuesta(q, 'inicio')).join('') : ''}
    ${recuerdos ? '<h2>Tal día como hoy</h2>' + recuerdos : ''}
    ${actividad()}`;
}

const area = (etiqueta, nombre, valor, max, ayuda = '', filas = 2) =>
  campo(etiqueta, nombre, valor, { maxLength: max }, 'text', filas) + (ayuda ? `<p class="pista">${esc(ayuda)}</p>` : '');
const lista = (etiqueta, nombre, valor, opciones) => `<label>${etiqueta}<select name="${nombre}">${opciones.map(([v, t]) =>
  `<option value="${esc(v)}" ${String(valor || '') === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const casilla = (texto, nombre, marcada) => `<label class="casilla"><input type="checkbox" name="${nombre}" ${marcada ? 'checked' : ''}>${texto}</label>`;

const dos = n => String(n).padStart(2, '0');
// Día y hora por separado: en las quedadas la hora se elige deslizando
function momento(titulo, fechaNombre, horaNombre, iso, porDefecto) {
  const d = iso ? new Date(iso) : null;
  const dia = d ? `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}` : '';
  const min = d ? d.getHours() * 60 + d.getMinutes() : porDefecto;
  const hora = `${dos(Math.floor(min / 60))}:${dos(min % 60)}`;
  return `<label>${titulo}<input type="date" name="${fechaNombre}" value="${dia}"></label>
    <div class="solo-quedada">${hueco('hora', 'hora:' + horaNombre, { start: min }, 'pz-hora')}<input type="hidden" name="${horaNombre}" value="${hora}"></div>
    <label class="solo-reto">Hora<input type="time" name="${horaNombre}Reto" value="${hora}"></label>`;
}

// Arriba solo el nombre y la fecha; lo demás, en "Más opciones". Cambia según el tipo
function formularioEvento(e = { tipo: 'quedada' }) {
  const reto = e.tipo === 'reto';
  modal(`<h2>${e.id ? 'Editar plan' : 'Nuevo plan'}</h2>
    <form data-form="evento" data-id="${esc(e.id || '')}" class="${e.tipo}">
      <div class="tipos" role="radiogroup" aria-label="Tipo de plan">
        <label><input type="radio" name="tipo" value="quedada" ${reto ? '' : 'checked'}><span>Quedada</span></label>
        <label><input type="radio" name="tipo" value="reto" ${reto ? 'checked' : ''}><span>Reto</span></label>
      </div>
      ${campo('Nombre', 'nombre', e.nombre, { required: true, maxLength: 60 })}
      ${momento('Fecha', 'fecha', 'hora', e.inicio, 18 * 60)}
      <details ${e.id ? 'open' : ''}>
        <summary>Más opciones</summary>
        <div class="solo-reto">
          ${campo('Objetivo del reto', 'objetivo', e.objetivo, { maxLength: 200 })}
          <div class="par">${campo('Meta (cantidad)', 'meta', e.meta || '', { min: 0, step: 'any', inputMode: 'decimal' }, 'number')}
          ${campo('Unidad', 'unidad', e.unidad, { maxLength: 20 })}</div>
          <label>Trofeo en 3D para quien lo supere (.glb)${e.trofeo ? `: ahora "${esc(e.trofeo)}"` : ''}<input type="file" name="modelo" accept=".glb,model/gltf-binary"></label>
          ${campo('Nombre del trofeo', 'trofeoNombre', '', { maxLength: 60 })}
        </div>
        ${momento('Día en que termina (opcional)', 'fechaFin', 'horaFin', e.fin, 23 * 60)}
        ${campo('Localización', 'lugar', e.lugar, { maxLength: 120 })}
        ${area('Descripción', 'descripcion', e.descripcion, 1000, '', 3)}
        <label>Portada<input type="file" name="portada" accept="image/*"></label>
        ${lista('Categoría', 'categoria', e.categoria, [['', 'Sin categoría'], ...CATEGORIAS.map(c => [c, c])])}
        ${campo('Etiquetas (con comas)', 'etiquetas', (e.etiquetas || []).join(', '), { maxLength: 200 })}
        <div class="fila sugerencias">${SUGERENCIAS.map(t => `<button type="button" data-hacer="sugerir" data-id="${esc(t)}">+ ${esc(t)}</button>`).join('')}</div>
        <div class="solo-reto">
          ${campo('Condición para superarlo', 'requisito', e.requisito, { maxLength: 200 })}
          ${lista('Modalidad', 'modalidad', e.modalidad, Object.entries(MODALIDAD))}
          ${campo('Equipos (con comas)', 'equipos', (e.equipos || []).join(', '), { maxLength: 200 })}
          ${lista('Dificultad', 'dificultad', e.dificultad, [['', 'Sin indicar'], ['Fácil', 'Fácil'], ['Intermedio', 'Intermedio'], ['Difícil', 'Difícil']])}
          ${area('Material necesario', 'material', e.material, 500)}
          ${casilla('Mostrar clasificación', 'ranking', e.ranking)}
          ${casilla('Se puede apuntar gente cuando ya ha empezado', 'unirseTarde', e.unirseTarde !== false)}
        </div>
        <div class="solo-quedada">
          ${campo('Punto de encuentro', 'punto', e.punto, { maxLength: 150 })}
          <button type="button" class="ancho" data-hacer="marcar">${e.mapa ? 'Cambiar marcador del mapa' : 'Marcar en el mapa'}</button>
          <input type="hidden" name="mapa" value="${e.mapa ? esc(e.mapa.lat + ',' + e.mapa.lng) : ''}">
          <div id="zonaMapa" hidden><div class="mapa" id="mapaForm"></div>
            <div class="fila botonera"><button type="button" data-hacer="miSitio">Usar mi ubicación</button><button type="button" data-hacer="sinMarcador">Quitar marcador</button></div></div>
          ${campo('Precio aproximado', 'precio', e.precio, { maxLength: 60 })}
          ${area('Qué hay que llevar', 'llevar', e.llevar, 500)}
          ${area('Itinerario', 'actividades', e.actividades, 1500, 'Una actividad por línea', 3)}
          ${area('Requisitos para asistir', 'requisitos', e.requisitos, 500)}
          <label>Fecha límite para apuntarse<input type="datetime-local" name="limite" value="${paraInput(e.limite)}"></label>
          ${lista('Se repite', 'repetir', e.repetir, [['', 'No se repite'], ...Object.entries(REPETIR)])}
          ${campo('Teléfono (lo verá el grupo)', 'contacto', e.contacto, { maxLength: 30 }, 'tel')}
          ${area('Plan alternativo', 'planB', e.planB, 500)}
        </div>
        ${casilla('Quien no participe también puede ver las fotos', 'visibleTodos', e.visibleTodos)}
      </details>
      <button class="principal">Guardar</button>
    </form>`);
}

// ---------- Mapa (OpenStreetMap, gratis y sin cuenta) ----------
let cargaMapa = null, mapaForm = null, marcador = null;
function leaflet() {
  return cargaMapa || (cargaMapa = new Promise((ok, mal) => {
    const base = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = base + 'leaflet.css';
    const js = document.createElement('script');
    js.src = base + 'leaflet.js';
    js.onload = () => ok(window.L);
    js.onerror = () => { cargaMapa = null; mal(new Error('No se ha podido cargar el mapa')); };
    document.head.append(css, js);
  }));
}
async function crearMapa(el, centro, zoom) {
  const L = await leaflet();
  const mapa = L.map(el).setView(centro, zoom);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    { maxZoom: 19, referrerPolicy: 'origin', attribution: '© OpenStreetMap' }).addTo(mapa);
  return { L, mapa };
}
const pin = (L, donde) => L.circleMarker(donde, { radius: 10, color: '#fff', weight: 3, fillColor: '#a92a22', fillOpacity: 1 });
function ponerMarcador(L, donde) {
  marcador?.remove();
  marcador = pin(L, donde).addTo(mapaForm);
  $('#modal [name=mapa]').value = donde[0].toFixed(6) + ',' + donde[1].toFixed(6);
}
async function abrirMapa() {
  const zona = $('#zonaMapa');
  if (!zona.hidden) return;
  zona.hidden = false;
  const actual = $('#modal [name=mapa]').value.split(',').map(Number);
  const hay = actual.length === 2;
  try {
    const { L, mapa } = await crearMapa($('#mapaForm'), hay ? actual : [40.2, -3.7], hay ? 16 : 5);
    mapaForm = mapa; marcador = null;
    if (hay) ponerMarcador(L, actual);
    mapa.on('click', ev => ponerMarcador(L, [ev.latlng.lat, ev.latlng.lng]));
  } catch (e) { zona.hidden = true; aviso(e.message); }
}
async function mapaDeFicha() {
  const el = $('#mapaFicha');
  if (!el) return;
  const donde = [Number(el.dataset.lat), Number(el.dataset.lng)];
  try { const { L, mapa } = await crearMapa(el, donde, 16); pin(L, donde).addTo(mapa); }
  catch (e) { el.remove(); }
}

// ---------- Chat ----------
function pintarChat(mensajes) {
  const caja = $('#chat');
  if (!caja) return;
  const ultimo = caja.dataset.id + (mensajes.at(-1)?.id || '-');
  if (ultimo === chatVisto && !caja.querySelector('.suave.espera')) return;
  chatVisto = ultimo;
  caja.innerHTML = mensajes.map(m => `<div class="msg ${m.autor === datos.yo.id ? 'mio' : ''}">
    <span class="suave">${esc(m.nombre)}, ${esc(cuando(m.fecha))}</span><div class="texto">${esc(m.texto)}</div></div>`).join('')
    || '<p class="suave">Aún no hay mensajes.</p>';
  caja.scrollTop = caja.scrollHeight;
}
// Se actualiza solo mientras la ficha está abierta
let pidiendoChat = false;
async function leerChat() {
  const caja = $('#chat');
  if (!caja || pidiendoChat || document.hidden) return;
  pidiendoChat = true;
  try {
    const id = caja.dataset.id;
    const r = await api('chat', { evento: id });
    if ($('#chat')?.dataset.id === id) pintarChat(r.mensajes);
  } catch (e) {}
  pidiendoChat = false;
}
setInterval(leerChat, 7000);

// ---------- Avisos al móvil ----------
const hayAvisos = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const bytes64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function prepararAvisos() {
  if (!hayAvisos()) return;
  try {
    const reg = await navigator.serviceWorker.register('sw.js');
    suscripcion = Notification.permission === 'granted' ? await reg.pushManager.getSubscription() : null;
    // Se vuelve a registrar por si el servidor la ha perdido o ha cambiado de cuenta
    if (suscripcion && token) await api('suscribir', { endpoint: suscripcion.endpoint, origen: location.origin });
  } catch (e) {}
}
async function activarAvisos() {
  if (await Notification.requestPermission() !== 'granted') {
    return aviso('Permite las notificaciones en los ajustes del móvil para recibir avisos');
  }
  await intentar(async () => {
    await navigator.serviceWorker.register('sw.js');
    const reg = await navigator.serviceWorker.ready;
    const { clave } = await api('clavePush');
    suscripcion = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes64(clave) });
    await api('suscribir', { endpoint: suscripcion.endpoint, origen: location.origin });
    aviso('Avisos activados en este móvil');
    await pintar();
  });
}
function dejarAvisos() {
  if (!suscripcion) return;
  const s = suscripcion;
  suscripcion = null;
  if (token) pedir('desuscribir', { token, endpoint: s.endpoint }).catch(() => {});
  s.unsubscribe().catch(() => {});
}
function cajaAvisos() {
  if (!hayAvisos()) {
    return '<div class="caja"><h3>Avisos</h3><p class="suave">En iPhone, añade primero la app a la pantalla de inicio y ábrela desde su icono (iOS 16.4 o posterior).</p></div>';
  }
  return `<div class="caja"><h3>Avisos</h3><p class="suave">Planes nuevos, mensajes del chat, gente que se apunta, fotos y recordatorios.</p>
    ${suscripcion ? '<div class="fila"><button data-hacer="probarAviso">Probar un aviso</button><button data-hacer="quitarAvisos">Desactivar</button></div>'
      : '<button class="principal" data-hacer="activarAvisos">Activar avisos en este móvil</button>'}</div>`;
}
// Al tocar un aviso se abre su plan
function irAPlan(id) {
  if (!id) return;
  tab = 'planes'; planAbierto = id;
  $('#modal').close(); cerrarPagina();
  intentar(pintar); actualizar();
}
function irATilin() {
  tab = 'inicio'; planAbierto = null;
  $('#modal').close(); cerrarPagina();
  intentar(pintar); actualizar();
}
navigator.serviceWorker?.addEventListener('message', ev => {
  if (ev.data?.plan) irAPlan(ev.data.plan);
  else if (ev.data?.tilin) irATilin();
  else if (ev.data?.awards) irAGala(ev.data.awards);
  else if (ev.data?.actualizar) actualizar();
});

const SECCIONES = [['albumes', 'Álbumes'], ['trofeos', 'Trofeos'], ['lab', 'Lab'], ['cromos', 'Cromos']];
async function pantallaRecuerdos() {
  const hechos = datos.eventos.filter(e => e.terminado).sort((a, b) => (b.inicio || '').localeCompare(a.inicio || ''));
  const e = hechos.find(x => x.id === albumAbierto);
  if (e) return pantallaAlbum(e);
  const cuerpo = sub === 'cromos' ? await pantallaCromos() : sub === 'trofeos' ? vitrina() : sub === 'lab' ? pantallaLab()
    : hechos.length ? `<div class="perfil-rejilla">${hechos.map(x => `<button data-hacer="album" data-id="${esc(x.id)}">
        ${x.portada ? `<img src="${esc(x.portada)}" alt="">` : x.foto ? `<img referrerpolicy="no-referrer" src="${miniaturaDrive(x.foto)}" alt="">` : ''}
        <span class="pie">${esc(x.nombre)}${sinRevelar(x) ? '<small>Sin revelar</small>' : ''}</span></button>`).join('')}</div>`
      : '<p class="suave vacio">Cuando finalice un reto o una quedada, su álbum aparecerá aquí.</p>';
  return `<div class="pestanitas" role="tablist">${SECCIONES.map(([k, n]) =>
      `<button role="tab" aria-selected="${sub === k}" data-hacer="seccion" data-id="${k}">${n}</button>`).join('')}</div>
    <div class="crear">${hueco('crear', 'crear', {}, 'pz-crear')}</div>
    ${cuerpo}`;
}
async function pantallaAlbum(e) {
  const a = await api('album', { evento: e.id });
  const participe = e.participantes.includes(datos.yo.id);
  const organizo = e.creador === datos.yo.id || soyLider();
  const cabeza = `<h1>${esc(e.nombre)}</h1><p class="suave">${rol(e)}: ${esc(persona(e.creador).nombre)}</p>`;
  const borrarTodo = organizo ? `<details><summary>Borrar el álbum entero</summary><div class="fila botonera">
      <button data-hacer="papelera" data-id="${esc(e.id)}">Mover a la papelera</button>
      <button class="peligro" data-hacer="destruir" data-id="${esc(e.id)}">Borrar para siempre</button></div></details>` : '';
  if (a.oculto) return `${cabeza}<div class="destacado centro"><b>El carrete aún no está revelado</b>
      <p>${cuantas(a.total)}. Se revela el ${esc(cuando(e.revela))}.</p></div>${galeria(e)}${borrarTodo}`;
  if (a.archivos.length && !guardado.get('desvelado_' + e.id)) {
    return `${cabeza}<div class="centro">${hueco('carrete', 'carrete:' + e.id, { src: miniaturaDrive(a.archivos[0].id, 600) }, 'pz-carrete')}
      <p class="suave">${cuantas(a.total || a.archivos.length)}</p></div>`;
  }
  const n = eligiendo ? eligiendo.size : 0;
  return `${cabeza}
    ${!a.permitido ? '<p>Este álbum es de los participantes: solo ves lo que subas tú.</p>' : ''}
    ${a.archivos.length > 1 ? `<div class="centro">${hueco('baraja', 'baraja:' + e.id, { cards: a.archivos.slice(0, 20).map(f => ({ id: f.id, title: (f.video ? '▶ ' : '') + f.autorNombre, src: miniaturaDrive(f.id, 600) })) }, 'pz-baraja')}</div>` : ''}
    ${galeria(e, 'Añadir fotos y vídeos')}
    ${(participe || organizo) && a.archivos.length ? `<div class="fila botonera">
      <button data-hacer="elegir">${eligiendo ? 'Cancelar selección' : 'Seleccionar'}</button>
      ${eligiendo ? `<button data-hacer="todo">Todo</button>
        ${participe ? `<button class="azul" data-hacer="descargar" ${n ? '' : 'disabled'}>Descargar (${n})</button>` : ''}
        ${organizo ? `<button data-hacer="selPapelera" ${n ? '' : 'disabled'}>A la papelera</button><button class="peligro" data-hacer="selDestruir" ${n ? '' : 'disabled'}>Borrar para siempre</button>` : ''}` : ''}
    </div>` : ''}
    <div class="rejilla">${a.archivos.map(f => `<button class="${eligiendo?.has(f.id) ? 'sel' : ''}" data-hacer="ver" data-id="${esc(f.id)}" data-bytes="${esc(f.bytes)}" data-nombre="${esc(f.autorNombre)}">
      <img loading="lazy" referrerpolicy="no-referrer" src="${miniaturaDrive(f.id)}" alt="${f.video ? 'Vídeo' : 'Foto'}">
      ${f.video ? '<span>▶</span>' : ''}</button>`).join('')}</div>
    ${a.permitido && !a.archivos.length ? '<p class="suave vacio">Aún no hay recuerdos.</p>' : ''}
    ${borrarTodo}`;
}
// Lo que abre el botón "Crear" de Recuerdos
function crear(cual) {
  if (cual === 'trofeo') return modal(`<h2>Nuevo trofeo</h2><form data-form="trofeo">
    ${campo('Nombre del trofeo', 'nombre', '', { required: true, maxLength: 60 })}
    <label>Modelo 3D (.glb)<input type="file" name="modelo" accept=".glb,model/gltf-binary" required></label>
    <button class="principal">Poner en la vitrina</button></form>`);
  if (cual === 'lab') return modal(`<h2>Nuevo archivo del Lab</h2><form data-form="lab">
    ${campo('Nombre', 'nombre', '', { required: true, maxLength: 60 })}
    <label>Archivo HTML<input type="file" name="archivo" accept=".html,.htm,text/html" required></label>
    <button class="principal">Añadir</button></form>`);
  const donde = datos.eventos.filter(e => e.terminado || (empezado(e) && e.participantes.includes(datos.yo.id)));
  modal(`<h2>¿A qué plan?</h2>${donde.map(e => galeria(e, esc(e.nombre))).join('') || '<p class="suave">Todavía no hay ningún plan empezado.</p>'}`);
}

// Descarga por trozos a través del script, para poder guardar en la galería
async function descargar(ids) {
  const tam = id => Number($(`.rejilla [data-id="${CSS.escape(id)}"]`)?.dataset.bytes || 0);
  if (ids.reduce((s, id) => s + tam(id), 0) > 150 * 1048576) {
    if (ids.length > 1) return aviso('Demasiado de una vez: selecciona menos de 150 MB');
    return modal(`<p>Este archivo es muy grande. Descárgalo desde Drive:</p>
      <a style="color:var(--ok)" target="_blank" rel="noopener noreferrer" href="https://drive.google.com/uc?export=download&id=${encodeURIComponent(ids[0])}">Descargar</a>`);
  }
  await intentar(async () => {
    listos = [];
    for (const [i, id] of ids.entries()) {
      $('#cargando span').textContent = `Preparando ${i + 1} de ${ids.length}...`;
      const partes = [];
      let inicio = 0, r;
      do {
        r = await api('descargar', { foto: id, inicio });
        const bytes = Uint8Array.from(atob(r.datos), c => c.charCodeAt(0));
        if (!bytes.length) throw new Error('La descarga se ha interrumpido');
        partes.push(bytes); inicio += bytes.length;
      } while (inicio < r.total);
      listos.push(new File(partes, r.nombre, { type: r.tipo }));
    }
    modal(`<p>${listos.length} archivo(s) listos.</p><button class="principal" data-hacer="guardar">Guardar en mi galería</button>
      <p class="suave">Si se abre el menú de compartir, elige "Guardar".</p>`);
  });
}

function pantallaLab() {
  return datos.lab.slice().reverse().map(l => `<div class="linea">
      <div class="crece"><b>${esc(l.nombre)}</b><div class="suave">${esc(persona(l.autor).nombre)}</div></div>
      <button class="azul" data-hacer="abrirLab" data-id="${esc(l.id)}">Abrir</button>
      ${l.autor === datos.yo.id || gestiono() ? `<button class="texto-b peligro" data-hacer="borrarLab" data-id="${esc(l.id)}">Borrar</button>` : ''}
    </div>`).join('') || '<p class="suave vacio">El Lab está vacío. Añade un archivo con Crear.</p>';
}

const TITULOS = { inicio: 'WAYTilin', planes: 'Planes', recuerdos: 'Recuerdos', awards: 'Awards', banda: 'Banda', perfil: 'Perfil', control: 'Controlador' };
const PRINCIPALES = ['inicio', 'planes', 'recuerdos', 'awards', 'banda'];
const ENGRANAJE = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>';
function cabecera() {
  const dentro = !PRINCIPALES.includes(tab) ? 'volverSeccion' : planAbierto && tab === 'planes' ? 'volverPlanes' : albumAbierto && tab === 'recuerdos' ? 'volver' : galaAbierta && tab === 'awards' ? 'volverGalas' : '';
  return `<header class="arriba">
    ${dentro ? `<button class="icono" data-hacer="${dentro}" aria-label="Volver">‹</button>` : ''}
    <span class="titulo crece ${tab === 'inicio' ? 'marca' : ''}">${TITULOS[tab]}</span>
    ${datos.banda.controla && tab !== 'control' ? `<button class="icono" data-hacer="irControl" aria-label="Controlador">${ENGRANAJE}</button>` : ''}
    ${tab !== 'perfil' ? `<button class="icono" data-hacer="irPerfil" aria-label="Perfil">${avatar(datos.yo, 'peq')}</button>` : ''}
  </header>`;
}
const calma = matchMedia('(prefers-reduced-motion: reduce)');
let turno = 0, ultimaPrincipal = 'inicio';
async function pintar() {
  const mio = ++turno;
  const dentro = !!(token && datos && !datos.pendiente);
  // Color del grupo y pestaña del Controlador según el permiso
  if (datos?.banda) guardado.set('color', datos.banda.color);
  document.documentElement.dataset.color = guardado.get('color');
  if (tab === 'control' && datos?.banda && !datos.banda.controla) tab = 'banda';
  if (!TITULOS[tab]) tab = 'inicio';
  if (PRINCIPALES.includes(tab)) ultimaPrincipal = tab;
  const pantallas = { inicio: pantallaInicio, control: pantallaControlador, perfil: pantallaPerfil, banda: pantallaBanda, awards: pantallaAwards, planes: pantallaPlanes, recuerdos: pantallaRecuerdos };
  const html = !token ? pantallaAcceso()
    : datos?.pendiente ? '<div class="acceso"><h1>Casi está</h1><p>El líder tiene que aceptarte.</p><button class="principal" data-hacer="reintentar">Comprobar</button> <button data-hacer="cerrarSesion">Cerrar sesión</button></div>'
    : !datos ? `<div class="acceso"><h1>WAYTilin</h1>${sinConexion()}</div>` : await pantallas[tab]();
  if (mio !== turno) return; // ya se ha cambiado de pantalla
  const clave = [tab, planAbierto, albumAbierto, galaAbierta, sub, !!token].join('|');
  const poner = () => {
    // La transición pinta un instante después: si ya hay algo más nuevo, no se pisa
    if (mio !== turno) return;
    // Al repintar la misma ficha no se pierde el mensaje a medias
    const borrador = $('#vista [data-form=mensaje] input')?.value;
    $('#vista').innerHTML = (dentro ? cabecera() : '') + html;
    montar($('#vista'));
    $('#menu').hidden = !dentro;
    if (dentro) window.Piezas.poner($('#menu'), 'dock', { active: tab, onSelect: irA, magnify: 1.3, lift: 7 });
    window.Piezas.limpiar();
    if ($('#chat')) {
      chatVisto = '';
      if (borrador) $('#vista [data-form=mensaje] input').value = borrador;
      leerChat();
    }
    mapaDeFicha();
    colocarTrofeos();
    cargarEspacio();
  };
  const cambia = clave !== vistaActual;
  vistaActual = clave;
  if (!cambia) return poner();
  // Transición corta; la portada del plan crece hasta ocupar la ficha
  if (planAbierto) {
    const foto = document.querySelector(`#vista [data-portada="${CSS.escape(planAbierto)}"]`);
    if (foto) foto.style.viewTransitionName = 'portada';
  }
  if (document.startViewTransition && !calma.matches && !document.hidden) {
    await document.startViewTransition(() => { poner(); scrollTo(0, 0); }).updateCallbackDone;
  } else { poner(); scrollTo(0, 0); }
}
// Cambiar de sección desde la barra de abajo
function irA(k) {
  tab = k; planAbierto = null; albumAbierto = null; galaAbierta = null; eligiendo = null; guardado.set('tab', tab);
  intentar(pintar); actualizar();
}

// ---------- Acciones ----------
const confirmar = t => window.confirm(t);
async function copiar(t) {
  try { await navigator.clipboard.writeText(t); aviso('Copiado'); }
  catch (e) { modal(`<p>Cópialo a mano:</p><p class="texto">${esc(t)}</p>`); }
}
const botones = {
  ponerCumple: () => { tab = 'perfil'; intentar(pintar); },
  irChat: () => $('#chat')?.closest('.caja').scrollIntoView({ behavior: 'smooth', block: 'center' }),
  nuevaGala: () => formularioGala(),
  editarGala: () => formularioGala(galaVista),
  verGala: id => { galaAbierta = id; galaVista = null; preguntaAbierta = null; intentar(pintar); },
  abrirPregunta: id => { preguntaAbierta = preguntaAbierta === id ? null : id; intentar(pintar); },
  masSeccion: () => ponerSeccion(),
  masPregunta: (id, b) => ponerPregunta(b.closest('.b-seccion')),
  masResultado: (id, b) => ponerResultado(b.closest('.b-pregunta')),
  quitarBloque: (id, b) => {
    const el = b.closest('.b-resultado, .b-pregunta, .b-seccion');
    if (el.matches('.b-resultado') || confirmar('¿Quitar ' + (el.matches('.b-pregunta') ? 'esta pregunta' : 'esta sección con sus preguntas') + '?')) el.remove();
  },
  volverGalas: () => { galaAbierta = null; intentar(pintar); },
  estadoGala: estado => {
    const preguntas = { gala: '¿Empezar la gala? Las votaciones se cierran y ya no se puede volver atrás.', celebrada: '¿Terminar la gala?' };
    if (!preguntas[estado] || confirmar(preguntas[estado])) accion('estadoGala', { gala: galaAbierta, estado });
  },
  nominados: cat => accion('revelarGala', { gala: galaAbierta, cat, paso: 1 }),
  ganador: cat => accion('revelarGala', { gala: galaAbierta, cat, paso: 2 }),
  darMedalla: v => { const [cat, ...p] = v.split('|'); accion('medallaGala', { gala: galaAbierta, cat, persona: p.join('|') }); },
  borrarGala: () => {
    if (!confirmar('¿Borrar esta gala con sus votos y resultados?')) return;
    const id = galaAbierta;
    galaAbierta = null;
    accion('borrarGala', { gala: id });
  },
  tilin: () => formularioTilin(),
  tilinVoy: id => accion('responderTilin', { tilin: id, respuesta: 'voy' }),
  tilinPaso: id => accion('responderTilin', { tilin: id, respuesta: 'paso' }),
  tilinFin: id => accion('cerrarTilin', { tilin: id }),
  irPerfil: () => irA('perfil'),
  irControl: () => irA('control'),
  volverSeccion: () => irA(ultimaPrincipal),
  seccion: k => { sub = k; guardado.set('sub', k); intentar(pintar); },
  irAlbum: id => { tab = 'recuerdos'; sub = 'albumes'; albumAbierto = id; planAbierto = null; eligiendo = null; intentar(pintar); },
  nuevaEncuesta: () => formularioEncuesta(),
  borrarEncuesta: id => confirmar('¿Borrar la encuesta?') && accion('borrarEncuesta', { encuesta: id }),
  cerrar: () => seguirSinGuardar() && $('#modal').close(),
  reintentar: () => intentar(refrescar),
  cambiarServidor: () => modal(`<h2>Cambiar servidor</h2>${formularioServidor()}`),
  copiarInvitacion: () => copiar(`${location.origin}${location.pathname}#servidor=${idScript}`),
  copiarServidor: () => copiar(urlDe(idScript)),
  cambiarModo: () => { modo = modo === 'entrar' ? 'registrar' : 'entrar'; pintar(); },
  vincularDiscord: () => intentar(async () => { paseDiscord = (await api('crearPase')).pase; setTimeout(() => { paseDiscord = ''; }, 300000); pintar(); }),
  comprobarDiscord: () => intentar(async () => {
    const { pendiente } = await api('pendienteDiscord');
    if (!pendiente) throw new Error('Todavía no hay respuesta. Termina el paso 1 en SkyVerso');
    cargando(false);
    if (!await confirmar(`¿Es tu Discord @${pendiente.nombre}?`)) return;
    cargando(true);
    datos.yo.discord = (await api('confirmarDiscord', { discord: pendiente.discord })).discord;
    paseDiscord = '';
    pintar();
  }),
  desvincularDiscord: async () => await confirmar('¿Desvincular tu Discord?') && intentar(async () => {
    await api('desvincularDiscord');
    datos.yo.discord = '';
    pintar();
  }),
  cerrarSesion: () => confirmar('¿Cerrar sesión en este móvil?') && intentar(async () => {
    try { if (suscripcion) await pedir('desuscribir', { token, endpoint: suscripcion.endpoint }); } catch (e) {}
    try { await pedir('salir', { token }); } catch (e) {}
    olvidar(); await pintar();
  }),
  instalar: async () => { const aviso = instalar; instalar = null; await aviso.prompt(); intentar(pintar); },
  darControl: id => confirmar('Podrá ver el espacio del Drive y cambiar la imagen del grupo. ¿Seguir?') && accion('controlador', { usuario: id, valor: true }),
  darEditor: id => accion('editorCromos', { usuario: id, valor: true }),
  quitarEditor: id => accion('editorCromos', { usuario: id, valor: false }),
  abrirEditor: () => abrirEditor(),
  diagnostico: () => verDiagnostico(),
  quitarControl: id => accion('controlador', { usuario: id, valor: false }),
  quitarPortada: () => { $('#vista [name=sinPortada]').value = '1'; $('#vista .portadaActual')?.remove(); },
  actualizarEspacio: () => { espacio = null; intentar(pintar); },
  editarBanda: () => modal(`<h2>Ajustes de entrada</h2><form data-form="banda">
    ${campo('Plazas', 'plazas', datos.banda.plazas, { required: true, min: 2, max: 100 }, 'number')}
    ${campo('Nueva clave (opcional)', 'clave', '', { minLength: 4, maxLength: 60 })}
    <label><input type="checkbox" name="aprobar" ${datos.banda.aprobar ? 'checked' : ''}>Hay que aprobar cada entrada</label>
    <button class="principal">Guardar</button></form>`),
  aceptar: id => accion('resolver', { usuario: id, aceptar: true }),
  rechazar: id => accion('resolver', { usuario: id, aceptar: false }),
  darPermiso: id => confirmar('Podrá personalizar la banda y expulsar gente. ¿Seguir?') && accion('permisos', { usuario: id, valor: true }),
  quitarPermiso: id => accion('permisos', { usuario: id, valor: false }),
  ceder: id => confirmar('Dejarás de ser el líder. ¿Seguir?') && accion('cederLider', { usuario: id }),
  expulsar: id => confirmar('Se expulsará y no podrá volver a entrar. ¿Seguir?') && accion('expulsar', { usuario: id }),
  quitarVeto: id => confirmar('Podrá volver a entrar con la clave. ¿Seguir?') && accion('quitarVeto', { usuario: id }),
  dejar: () => confirmar('¿Salir del grupo?') && intentar(async () => { await api('dejarBanda'); olvidar(); await pintar(); }),
  nuevo: () => formularioEvento(),
  editar: id => formularioEvento(datos.eventos.find(e => e.id === id)),
  verPlan: id => { tab = 'planes'; planAbierto = id; intentar(pintar); actualizar(); },
  volverPlanes: () => { planAbierto = null; intentar(pintar); },
  responder: (id, el) => accion('asistencia', { evento: id, respuesta: el.dataset.r }),
  equipo: (id, el) => accion('equipo', { evento: id, equipo: el.dataset.r }),
  sugerir: t => {
    const c = $('#modal [name=etiquetas]');
    const ya = c.value.split(',').map(x => x.trim()).filter(Boolean);
    if (!ya.includes(t)) c.value = ya.concat(t).join(', ');
  },
  marcar: () => abrirMapa(),
  miSitio: () => navigator.geolocation?.getCurrentPosition(p => {
    const donde = [p.coords.latitude, p.coords.longitude];
    mapaForm.setView(donde, 16); ponerMarcador(window.L, donde);
  }, () => aviso('No se ha podido obtener tu ubicación'), { enableHighAccuracy: true, timeout: 10000 }),
  sinMarcador: () => { marcador?.remove(); marcador = null; $('#modal [name=mapa]').value = ''; },
  activarAvisos: () => activarAvisos(),
  quitarAvisos: () => { dejarAvisos(); intentar(pintar); },
  probarAviso: () => intentar(async () => {
    const r = await api('probarAviso');
    aviso(r.respuestas.length && r.respuestas.every(c => c >= 200 && c < 300)
      ? 'Aviso enviado: debería llegarte en unos segundos'
      : 'No se ha podido enviar (respuesta: ' + (r.respuestas.join(', ') || 'ninguna') + ')');
  }),
  finalizar: id => confirmar('¿Darlo por finalizado?') && accion('finalizar', { evento: id }),
  siSuperado: id => accion('superado', { evento: id, valor: true }).then(r => r && datos.eventos.find(e => e.id === id)?.trofeo && aviso('Trofeo entregado: ya está en Recuerdos')),
  noSuperado: id => accion('superado', { evento: id, valor: false }),
  borrar: id => confirmar('Se borrará también su álbum para siempre. ¿Seguir?') && accion('borrarEvento', { evento: id }),
  album: id => { albumAbierto = id; eligiendo = null; intentar(pintar); },
  volver: () => { albumAbierto = null; eligiendo = null; intentar(pintar); },
  elegir: () => { eligiendo = eligiendo ? null : new Set(); intentar(pintar); },
  todo: () => { document.querySelectorAll('.rejilla button').forEach(b => eligiendo.add(b.dataset.id)); intentar(pintar); },
  ver: (id, el) => {
    if (eligiendo) {
      eligiendo.has(id) ? eligiendo.delete(id) : eligiendo.add(id);
      return intentar(pintar);
    }
    modal(`<iframe allow="autoplay; fullscreen" allowfullscreen referrerpolicy="no-referrer" src="https://drive.google.com/file/d/${encodeURIComponent(id)}/preview"></iframe>
      <p class="suave">Subido por ${esc(el.dataset.nombre)}. Los vídeos pueden tardar unos minutos en estar listos.</p>`);
  },
  descargar: () => descargar([...eligiendo]),
  guardar: async () => {
    if (navigator.canShare?.({ files: listos })) {
      try { await navigator.share({ files: listos }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    for (const f of listos) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(f); a.download = f.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
  },
  selPapelera: () => borrarSeleccion(true),
  selDestruir: () => borrarSeleccion(false),
  papelera: id => confirmar('El álbum irá a la papelera del Drive (30 días) y desaparecerá de la app. ¿Seguir?') && accion('borrarAlbum', { evento: id, papelera: true }),
  destruir: id => confirmar('El álbum se borrará PARA SIEMPRE. ¿Seguir?') && accion('borrarAlbum', { evento: id, papelera: false }),
  borrarTrofeo: id => confirmar('¿Quitar este trofeo para siempre?') && accion('borrarTrofeo', { trofeo: id }).then(async r => {
    if (!r) return;
    modelos.delete(id);
    try { await (await caches.open('lab')).delete(`https://lab.local/${id}`); } catch (e) {}
  }),
  abrirLab: id => intentar(async () => {
    const l = datos.lab.find(x => x.id === id);
    const clave = `https://lab.local/${id}`;
    let archivo = await copia(clave);
    if (!archivo) {
      const partes = [];
      let inicio = 0, r;
      do {
        r = await api('verLab', { lab: id, inicio });
        const bytes = Uint8Array.from(atob(r.datos), c => c.charCodeAt(0));
        if (!bytes.length) throw new Error('La descarga se ha interrumpido');
        partes.push(new Blob([bytes])); inicio += bytes.length;
        $('#cargando span').textContent = `Descargando: ${Math.round(inicio / r.total * 100)}% (solo la primera vez)`;
      } while (inicio < r.total);
      archivo = new Blob(partes, { type: 'text/html' });
      await copia(clave, archivo);
    }
    await abrirPagina(archivo, l.nombre);
  }),
  // Se cierra al momento, aunque dentro de la página se haya navegado
  cerrarPagina: () => { cerrarPagina(); if (history.state?.lab) history.back(); },
  borrarLab: id => confirmar('¿Borrar para siempre?') && accion('borrarLab', { lab: id }).then(async r => {
    if (r) { try { await (await caches.open('lab')).delete(`https://lab.local/${id}`); } catch (e) {} }
  })
};
// Los HTML del Lab se abren a pantalla completa, pero aislados: no pueden leer
// tu sesión. El añadido permite que funcionen los enlaces internos y que no
// fallen los que usan localStorage (lo guardado se pierde al cerrar)
const PREPARAR = `<script>
for (const n of ['localStorage', 'sessionStorage']) {
  try { window[n].length; } catch (e) {
    const d = new Map();
    Object.defineProperty(window, n, { value: {
      getItem: k => d.has(String(k)) ? d.get(String(k)) : null,
      setItem: (k, v) => { d.set(String(k), String(v)); },
      removeItem: k => { d.delete(String(k)); },
      clear: () => d.clear(),
      key: i => [...d.keys()][i] ?? null,
      get length() { return d.size; }
    } });
  }
}
<\/script>`;
// Copia guardada en el móvil para no descargar el archivo cada vez
async function copia(clave, nueva) {
  try {
    const c = await caches.open('lab');
    if (nueva) return await c.put(clave, new Response(nueva));
    const r = await c.match(clave);
    return r && await r.blob();
  } catch (e) { return null; } // sin espacio: se descarga de nuevo
}
let direccion = '';
async function abrirPagina(archivo, nombre) {
  cerrarPagina();
  const caja = document.createElement('div');
  caja.id = 'pagina';
  caja.innerHTML = '<iframe id="lab" sandbox="allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock" allow="fullscreen; autoplay"></iframe><button data-hacer="cerrarPagina" aria-label="Cerrar">✕</button>';
  const marco = caja.querySelector('iframe');
  marco.title = nombre;
  // Se inserta tras <head> o el doctype para no alterar cómo se ve la página.
  // Solo se lee el principio como texto, byte a byte
  const cabeza = new TextDecoder('latin1').decode(await archivo.slice(0, 65536).arrayBuffer());
  const sitio = cabeza.match(/<head[^>]*>/i) || cabeza.match(/^(\xEF\xBB\xBF)?\s*<!doctype[^>]*>/i);
  const corte = sitio ? sitio.index + sitio[0].length : 0;
  direccion = URL.createObjectURL(new Blob(
    [archivo.slice(0, corte), '<meta charset="utf-8">', PREPARAR, archivo.slice(corte)],
    { type: 'text/html;charset=utf-8' }));
  marco.src = direccion;
  document.body.append(caja);
  document.body.style.overflow = 'hidden';
  history.pushState({ lab: true }, '');
}
function cerrarPagina() {
  $('#pagina')?.remove();
  if (direccion) { URL.revokeObjectURL(direccion); direccion = ''; }
  document.body.style.overflow = '';
}
// El gesto o botón "atrás" del móvil también cierra la página
window.addEventListener('popstate', cerrarPagina);

function borrarSeleccion(papelera) {
  if (!confirmar(`¿Borrar ${eligiendo.size} archivo(s) ${papelera ? '(a la papelera del Drive)' : 'PARA SIEMPRE'}?`)) return;
  const fotos = [...eligiendo];
  eligiendo = null;
  accion('borrarFotos', { evento: albumAbierto, fotos, papelera });
}

const formularios = {
  gala: f => intentar(async () => {
    const r = await api('guardarGala', { id: f.dataset.id, nombre: f.nombre.value, secciones: leerFormularioGala(), extras: f.extras.value,
      fecha: f.fecha.value ? new Date(f.fecha.value).toISOString() : '', celebrada: !!f.celebrada?.checked,
      presentadores: [...document.querySelectorAll('#modal .presenta:checked')].map(c => c.value) });
    $('#modal').close();
    galaAbierta = r.id; galaVista = null;
    await refrescar(); await pintar();
  }),
  tilin: f => accion('tilin', { texto: f.texto.value }),
  servidor: f => intentar(async () => {
    const id = idDe(f.url.value);
    if (!id) throw new Error('Esa dirección no es válida: tiene que terminar en /exec');
    await pedir('sal', {}, id); // comprueba que responde antes de guardarla
    guardarServidor(id);
    $('#modal').close();
    if (token) { datos = null; await refrescar(); prepararAvisos(); } else await pintar();
  }),
  acceso: f => intentar(async () => {
    const c = await credenciales(f.usuario.value, f.password.value);
    const r = modo === 'registrar'
      ? await pedir('registrar', { ...c, clave: f.clave.value, perfil: { nombre: f.nombre.value, cumple: leerCumple(f) } })
      : await pedir('entrar', c);
    token = r.token; datos = null; tab = 'inicio';
    guardado.set('token3', token);
    await refrescar();
    prepararAvisos();
  }),
  perfil: f => intentar(async () => {
    const foto = f.foto.files[0];
    await api('perfil', { perfil: { nombre: f.nombre.value, apodo: f.apodo.value, cumple: leerCumple(f),
      avatar: foto ? await miniatura(foto, 256, true) : datos.yo.avatar } });
    await refrescar(); await pintar(); aviso('Perfil guardado');
  }),
  banda: f => intentar(async () => {
    await api('editarBanda', { plazas: f.plazas.value, clave: f.clave.value, aprobar: f.aprobar.checked });
    $('#modal').close(); await refrescar();
  }),
  evento: f => intentar(async () => {
    const form = $('#modal [data-form=evento]');
    const viejo = datos.eventos.find(e => e.id === form.dataset.id) || {};
    const d = Object.fromEntries(new FormData(form));
    const foto = f.portada.files[0], modelo = d.tipo === 'reto' && f.modelo.files[0];
    if (modelo) await comprobarModelo(modelo);
    const iso = v => v ? new Date(v).toISOString() : '';
    const reto = d.tipo === 'reto';
    const junta = (dia, hora) => dia ? iso(`${dia}T${hora || '00:00'}`) : '';
    const coords = d.mapa ? d.mapa.split(',').map(Number) : null;
    for (const k of ['visibleTodos', 'ranking', 'unirseTarde']) d[k] = k in d;
    Object.assign(d, {
      id: viejo.id, inicio: junta(d.fecha, reto ? d.horaReto : d.hora), fin: junta(d.fechaFin, reto ? d.horaFinReto : d.horaFin),
      limite: iso(d.limite), mapa: coords && { lat: coords[0], lng: coords[1] },
      portada: foto ? await miniatura(foto, 640) : viejo.portada || '' });
    delete d.modelo;
    const { id } = await api('guardarEvento', { datos: d });
    // Si el trofeo falla, el plan ya está guardado y se puede reintentar al editarlo
    if (modelo) {
      try { await subirPrivado('iniciarTrofeo', d.trofeoNombre || 'Trofeo de ' + d.nombre, modelo, { reto: viejo.id || id }); }
      catch (e) { aviso('El plan se ha guardado, pero no el trofeo: ' + e.message); }
    }
    $('#modal').close(); await refrescar();
  }),
  encuesta: f => intentar(async () => {
    await api('crearEncuesta', { pregunta: f.pregunta.value, opciones: [1, 2, 3, 4, 5, 6].map(i => f['o' + i].value).filter(Boolean) });
    $('#modal').close(); await refrescar();
  }),
  clave: f => intentar(async () => {
    const actual = await credenciales(datos.yo.usuario, f.actual.value);
    const nueva = await credenciales(datos.yo.usuario, f.nueva.value);
    const r = await api('cambiarClave', { llave: actual.llave, nueva: nueva.llave });
    token = r.token; guardado.set('token3', token);
    f.actual.form.reset();
    aviso('Contraseña cambiada');
  }),
  avance: f => accion('avance', { evento: f.dataset.id, valor: f.valor.value }),
  mensaje: async f => {
    const campo = f.texto, texto = campo.value.trim();
    if (!texto) return;
    campo.value = '';
    try { await api('mensaje', { evento: f.dataset.id, texto }); await leerChat(); }
    catch (e) { campo.value = texto; aviso(e.message); }
  },
  trofeo: f => intentar(async () => {
    const a = f.modelo.files[0];
    await comprobarModelo(a);
    await subirPrivado('iniciarTrofeo', f.nombre.value, a);
    $('#modal').close(); sub = 'trofeos'; await refrescar();
  }),
  visual: f => intentar(async () => {
    const foto = f.foto.files[0], portada = f.portada.files[0];
    await api('visual', { nombre: f.nombre.value, descripcion: f.descripcion.value, color: f.color.value,
      avatar: foto ? await miniatura(foto, 256, true) : datos.banda.avatar,
      portada: portada ? await miniatura(portada, 640) : f.sinPortada.value ? '' : datos.banda.portada });
    await refrescar(); aviso('Imagen del grupo guardada');
  }),
  lab: f => intentar(async () => {
    const a = f.archivo.files[0];
    if (!a.size || a.size > 150 * 1048576) throw new Error('El HTML debe ocupar menos de 150 MB');
    await subirPrivado('iniciarLab', f.nombre.value, a);
    $('#modal').close(); sub = 'lab'; await refrescar();
  })
};

document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-hacer]');
  if (b && !ocupado && !b.disabled) botones[b.dataset.hacer](b.dataset.id, b);
});
document.addEventListener('submit', ev => {
  ev.preventDefault();
  if (ocupado) return;
  const f = ev.target;
  formularios[f.dataset.form](f.elements && Object.assign(f.elements, { dataset: f.dataset }), ev.submitter);
});
document.addEventListener('change', ev => {
  const el = ev.target;
  if (el.matches('[data-subir]') && el.files.length) subir(el.dataset.subir, [...el.files]);
  if (el.name === 'tipo') el.form.className = el.value; // cambia los campos del formulario
  if (el.matches('.s-regla')) el.closest('.b-seccion').dataset.regla = el.value;
  if (el.matches('.p-pareja')) el.closest('.b-pregunta').classList.toggle('es-pareja', !!el.value);
});
// Miniaturas que Google aún no tiene preparadas
document.addEventListener('error', ev => {
  const i = ev.target;
  if (i.tagName === 'IMG' && i.closest('.rejilla')) i.replaceWith(document.createTextNode(i.alt));
}, true);

// Android avisa de que la app se puede instalar
window.addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); instalar = ev; if (tab === 'perfil') intentar(pintar); });
// Restos de la versión anterior
['perfil2', 'bandas2', 'activa2', 'invitacion2'].forEach(k => guardado.set(k, ''));

// Enlace de invitación: solo vale si este móvil aún no tiene servidor, para que nadie pueda cambiarlo
const invitado = location.hash.match(/^#servidor=([\w-]+)$/);
if (invitado) {
  if (!idScript) guardarServidor(invitado[1]);
  history.replaceState(null, '', location.pathname);
}
copiarServidor();
$('#modal').addEventListener('close', () => { $('#modal').innerHTML = ''; window.Piezas.limpiar(); });
if (location.hash === '#tilin') history.replaceState(null, '', location.pathname);
const deGala = location.hash.match(/^#awards=(\w+)$/);
if (deGala) { tab = 'awards'; galaAbierta = deGala[1]; history.replaceState(null, '', location.pathname); }
const deAviso = location.hash.match(/^#plan=(\w+)$/);
if (deAviso) { tab = 'planes'; planAbierto = deAviso[1]; history.replaceState(null, '', location.pathname); }
intentar(pintar);
intentar(refrescar);
prepararAvisos();
