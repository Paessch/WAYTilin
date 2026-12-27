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
let datos = null;            // lo que devuelve el servidor de la banda activa
let tab = guardado.get('tab') || 'perfil';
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
  $('#cargando').textContent = mensaje || 'Cargando...';
  flotar($('#cargando'), ocupado > 0);
}

async function pedir(accion, extra, id = idScript) {
  const r = await fetch(urlDe(id), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ accion, dispositivo, ...extra })
  });
  const j = await r.json();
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
  dejarAvisos(); espacio = null; token = ''; datos = null; planAbierto = null; albumAbierto = null; eligiendo = null; modo = 'entrar'; tab = 'planes';
  guardado.set('token3', '');
  $('#modal').close(); cerrarPagina();
  try { caches.delete('lab').catch(() => {}); } catch (e) {}
}

// Ejecuta algo mostrando "Cargando" y los errores
async function intentar(fn) {
  cargando(true);
  try { return await fn(); }
  catch (e) { aviso(e instanceof TypeError ? 'No hay conexión con el servidor' : e.message); }
  finally { cargando(false); }
}

async function refrescar() {
  if (!token) return pintar();
  const mia = token;
  const r = await api('estado', { sal: idScript });
  if (token !== mia) return;
  datos = r.pendiente ? { pendiente: true } : r;
  await pintar();
}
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
        $('#cargando').textContent = `Subiendo ${n} de ${archivos.length}: ${Math.round(inicio / a.size * 100)}% (no cierres la app)`;
        await api('trozo', { subida, inicio, datos: await base64(a.slice(inicio, inicio + TROZO)) });
      }
    }
    aviso('Subida completada');
  } catch (e) { aviso(e.message); }
  cargando(false);
  await intentar(pintar);
}

async function subirPrivado(accion, nombre, a) {
  const TROZO = 5 * 1024 * 1024;
  const { subida } = await api(accion, { nombre, total: a.size });
  for (let inicio = 0; inicio < a.size; inicio += TROZO) {
    $('#cargando').textContent = `Subiendo: ${Math.round(inicio / a.size * 100)}% (no cierres la app)`;
    await api('trozo', { subida, inicio, datos: await base64(a.slice(inicio, inicio + TROZO)) });
  }
}

// ---------- Piezas de pantalla ----------
const inicial = p => esc((p.nombre || '?')[0].toUpperCase());
const avatar = (p, clase = '') => p.avatar
  ? `<img class="avatar ${clase}" src="${esc(p.avatar)}" alt="">`
  : `<div class="avatar ${clase}">${inicial(p)}</div>`;
const campo = (etiqueta, nombre, valor = '', extra = '') =>
  `<label>${etiqueta}<input name="${nombre}" value="${esc(valor)}" ${extra}></label>`;
const cuando = iso => iso ? new Date(iso).toLocaleString('es-ES', { weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }) : '';
const sello = iso => {
  if (!iso) return '';
  const d = new Date(iso), dos = n => String(n).padStart(2, '0');
  return `<span class="sello" aria-hidden="true">${dos(d.getDate())} ${dos(d.getMonth() + 1)} '${dos(d.getFullYear() % 100)}</span>`;
};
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
  m.innerHTML = `<div class="fila"><span class="crece"></span><button data-hacer="cerrar">Cerrar</button></div>${html}`;
  if (!m.open) m.showModal();
}

// ---------- Pantallas ----------
function pantallaAcceso() {
  if (!idScript) return `<h1>WAYTilin</h1><h2>1. El servidor</h2>${formularioServidor()}<p>Después entrarás en el grupo.</p>`;
  const nuevo = modo === 'registrar';
  return `<h1>WAYTilin</h1>
    <form data-form="acceso" class="caja">
      <h2 style="margin-top:0">${nuevo ? 'Crear cuenta' : 'Iniciar sesión'}</h2>
      ${nuevo ? campo('Tu nombre', 'nombre', '', 'required maxlength="40"') : ''}
      ${campo('Usuario', 'usuario', '', 'required autocapitalize="off" autocomplete="username" pattern="[A-Za-z0-9._\\-]{3,20}"')}
      ${campo(nuevo ? 'Contraseña (mínimo 6)' : 'Contraseña', 'password', '', `required minlength="6" type="password" autocomplete="${nuevo ? 'new' : 'current'}-password"`)}
      ${nuevo ? campo('Clave del grupo', 'clave', '', 'required minlength="4" maxlength="60" type="password" autocomplete="off"') : ''}
      <button class="principal">${nuevo ? 'Crear cuenta' : 'Entrar'}</button>
    </form>
    <button data-hacer="cambiarModo">${nuevo ? 'Ya tengo cuenta' : 'No tengo cuenta: crear una'}</button>
    <button data-hacer="cambiarServidor">Cambiar servidor</button>`;
}
function formularioServidor() {
  return `<form data-form="servidor" class="caja">
    ${campo('Dirección de Apps Script (termina en /exec)', 'url', '', 'required type="url" autocapitalize="off" autocomplete="off" placeholder="https://script.google.com/macros/s/.../exec"')}
    <p class="suave">Te la da el líder del grupo. Solo se pide una vez en este móvil.</p>
    <button class="principal">Guardar</button></form>`;
}
function pantallaPerfil() {
  const y = datos.yo;
  return `<h1>Perfil</h1>
    <form data-form="perfil" class="caja">
      <div class="fila">${avatar(y, 'grande')}<label class="crece">Cambiar avatar<input type="file" name="foto" accept="image/*"></label></div>
      ${campo('Nombre', 'nombre', y.nombre, 'required maxlength="40"')}
      ${campo('Apodo', 'apodo', y.apodo, 'maxlength="30"')}
      <button class="principal">Guardar</button>
    </form>
    <p class="suave">Tu usuario es <b>${esc(y.usuario)}</b>.</p>
    ${cajaAvisos()}
    ${instalar ? '<button class="principal" data-hacer="instalar">Instalar en este móvil</button>' : ''}
    <button data-hacer="cambiarServidor">Cambiar servidor</button>
    <button class="peligro" data-hacer="cerrarSesion">Cerrar sesión</button>`;
}

function pantallaBanda() {
  const b = datos.banda, lider = soyLider(), gestor = gestiono();
  return `<h1>Banda</h1>
    ${b.portada ? `<div class="caja portadaGrupo"><img class="portada" src="${esc(b.portada)}" alt=""></div>` : ''}
    <div class="caja fila">${avatar(b)}<div class="crece"><h3>${esc(b.nombre)}</h3><span class="suave">${b.miembros.length} de ${esc(b.plazas)} plazas</span>${b.descripcion ? `<div class="texto">${esc(b.descripcion)}</div>` : ''}</div>
      ${gestor ? '<button data-hacer="editarBanda">Ajustes de entrada</button>' : ''}</div>
    ${b.pendientes.length ? '<h2>Quieren entrar</h2>' + b.pendientes.map(m => `
      <div class="caja fila">${avatar(m)}<span class="crece">${esc(m.nombre)}</span>
        <button data-hacer="aceptar" data-id="${esc(m.id)}">Aceptar</button><button data-hacer="rechazar" data-id="${esc(m.id)}">No</button></div>`).join('') : ''}
    ${lider ? `<div class="caja">Para que alguien entre, envíale estas dos cosas en privado.
      <div class="fila"><button data-hacer="copiarInvitacion">Copiar enlace de invitación</button><button data-hacer="copiarServidor">Copiar dirección del servidor</button></div></div>` : ''}
    <h2>Miembros</h2>
    ${b.miembros.map(m => {
      const esGestor = b.gestores.includes(m.id), otro = m.id !== datos.yo.id;
      return `<div class="caja fila miembro">${avatar(m)}
      <div class="crece">${esc(m.nombre)} ${m.id === b.lider ? '<span class="etiqueta">Líder</span>' : esGestor ? '<span class="etiqueta">Gestor</span>' : ''}<div class="suave">${esc(m.apodo)}</div></div>
      ${lider && otro ? `<button data-hacer="${esGestor ? 'quitarPermiso' : 'darPermiso'}" data-id="${esc(m.id)}">${esGestor ? 'Quitar permisos' : 'Dar permisos'}</button><button data-hacer="ceder" data-id="${esc(m.id)}">Hacer líder</button><button data-hacer="${b.controladores.includes(m.id) ? 'quitarControl' : 'darControl'}" data-id="${esc(m.id)}">${b.controladores.includes(m.id) ? 'Quitar Controlador' : 'Dar Controlador'}</button>` : ''}
      ${gestor && otro && m.id !== b.lider && (lider || !esGestor) ? `<button class="peligro" data-hacer="expulsar" data-id="${esc(m.id)}">Expulsar y vetar</button>` : ''}
    </div>`; }).join('')}
    ${b.vetados.length ? '<h2>Vetados</h2>' + b.vetados.map(v => `<div class="caja fila"><span class="crece">${esc(v.usuario)}</span>
      <button data-hacer="quitarVeto" data-id="${esc(v.id)}">Quitar veto</button></div>`).join('') : ''}
    ${lider ? '' : '<button class="peligro" data-hacer="dejar">Salir del grupo</button>'}
    ${vitrina()}`;
}
// ---------- Vitrina de trofeos ----------
function vitrina() {
  const trofeos = datos.trofeos || [];
  return `<h2>Trofeos</h2>
    <div class="vitrina">${trofeos.map(t => `<figure class="trofeo">
      <div class="hueco3d" data-trofeo="${esc(t.id)}"><span class="suave">Cargando trofeo...</span></div>
      <figcaption class="placa">${esc(t.nombre)}<small>${esc(persona(t.autor).nombre)}</small></figcaption>
      ${t.autor === datos.yo.id || gestiono() ? `<button class="peligro" data-hacer="borrarTrofeo" data-id="${esc(t.id)}">Quitar</button>` : ''}
    </figure>`).join('') || '<p class="suave">La vitrina está vacía. Sube el primer trofeo.</p>'}</div>
    <form data-form="trofeo" class="caja">
      ${campo('Nombre del trofeo', 'nombre', '', 'required maxlength="60"')}
      <label>Modelo 3D (.glb)<input type="file" name="modelo" accept=".glb,model/gltf-binary" required></label>
      <button class="principal">Poner en la vitrina</button>
    </form>`;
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
  return `<h1>Controlador</h1>
    <h2>Almacenamiento Drive</h2>
    <div id="donut"></div>
    <div id="detalle" class="caja"><p class="suave">Calculando el espacio...</p></div>
    <h2>Visualización</h2>
    <form data-form="visual" class="caja">
      <div class="fila">${avatar(b, 'grande')}<label class="crece">Foto del grupo<input type="file" name="foto" accept="image/*"></label></div>
      ${campo('Nombre', 'nombre', b.nombre, 'required maxlength="40"')}
      ${area('Descripción', 'descripcion', b.descripcion, 500, 'Quiénes sois')}
      ${b.portada ? `<div class="portadaActual"><img class="portada" src="${esc(b.portada)}" alt="Portada actual"><button type="button" data-hacer="quitarPortada">Quitar portada</button></div>` : ''}
      <label>Portada del grupo<input type="file" name="portada" accept="image/*"></label>
      <input type="hidden" name="sinPortada" value="">
      ${lista('Color del grupo', 'color', b.color, COLORES)}
      <button class="principal">Guardar</button>
    </form>`;
}
let cargaDonut = null;
function donut() {
  return cargaDonut || (cargaDonut = new Promise((ok, mal) => {
    const js = document.createElement('script');
    js.src = 'almacen.js?v=1';
    js.onload = ok;
    js.onerror = () => { cargaDonut = null; js.remove(); mal(new Error('No se ha podido cargar el gráfico. ¿Está subido almacen.js?')); };
    document.head.append(js);
  }));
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
    await donut();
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

const sinConexion = () => '<h1>WAYTilin</h1><p>Conectando...</p><button data-hacer="reintentar">Reintentar</button> <button data-hacer="cerrarSesion">Cerrar sesión</button> <button data-hacer="cambiarServidor">Cambiar servidor</button>';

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

// Botones para apuntarse, iguales en la lista y en la ficha
function botonesAsistencia(e) {
  if (e.terminado || e.creador === datos.yo.id) return '';
  const yo = datos.yo.id, va = e.participantes.includes(yo);
  const tarde = e.tipo === 'reto' && e.unirseTarde === false && e.inicio && new Date(e.inicio) <= new Date();
  const vencido = e.tipo === 'quedada' && e.limite && new Date(e.limite) <= new Date();
  const boton = (r, texto, activo, parado) =>
    `<button data-hacer="responder" data-id="${esc(e.id)}" data-r="${r}" class="${activo ? 'elegido' : ''}" aria-pressed="${!!activo}" ${parado ? 'disabled' : ''}>${texto}</button>`;
  if (e.tipo === 'reto') {
    if (va) return boton('no', 'Desapuntarme');
    return tarde ? '<span class="suave">Ya ha empezado y no admite gente nueva</span>' : boton('voy', 'Me apunto');
  }
  const dudo = (e.quiza || []).includes(yo), no = (e.novan || []).includes(yo);
  return `<span class="opciones">${boton('voy', 'Voy', va, vencido && !va)}${boton('quiza', 'Quizá', dudo, vencido && !va && !dudo)}${boton('no', 'No voy', no)}</span>`
    + (vencido ? '<span class="suave">Plazo para apuntarse cerrado</span>' : '');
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
      <label>Mi avance total (${esc(unidad || 'cantidad')})<input name="valor" type="number" min="0" ${e.meta ? '' : 'max="100"'} step="any" inputmode="decimal" value="${valorDe(e, yo) || ''}" required></label>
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

function tarjeta(e) {
  const reto = e.tipo === 'reto', n = e.participantes.length;
  const { meta, unidad } = metaDe(e);
  return `<article class="caja plan ${e.tipo}">
    ${e.portada ? `<div class="foto"><img class="portada" src="${esc(e.portada)}" alt="">${sello(e.inicio)}</div>` : ''}
    <div class="fila"><h3 class="crece">${esc(e.nombre)}</h3><span class="etiqueta tipo">${reto ? 'Reto' : 'Quedada'}</span></div>
    <div class="suave">${fechas(e)}</div>
    ${reto && e.objetivo ? `<div>🎯 ${esc(e.objetivo)}</div>` : ''}
    ${e.lugar ? `<div>📍 ${esc(e.lugar)}</div>` : ''}
    ${!reto && e.precio ? `<div>💶 ${esc(e.precio)}</div>` : ''}
    <div class="suave">${rol(e)}: ${esc(persona(e.creador).nombre)}. ${n} ${n === 1 ? 'persona apuntada' : 'personas apuntadas'}</div>
    <div class="chips">${reto && e.dificultad ? `<span class="etiqueta">${esc(e.dificultad)}</span> ` : ''}${chips(e)}
      ${e.repetir ? `<span class="etiqueta">${REPETIR[e.repetir]}</span>` : ''}</div>
    ${reto && e.modalidad === 'grupal' ? barra(e.meta ? sumaDe(e, e.participantes) : sumaDe(e, e.participantes) / (n || 1), meta, unidad) : ''}
    <div class="fila" style="margin-top:10px">
      ${botonesAsistencia(e)}
      ${e.terminado ? '<span class="etiqueta">Finalizado</span>' : ''}
      ${reto && e.superado !== null ? `<span class="etiqueta">${e.superado ? '✅ Superado' : '❌ No superado'}</span>` : ''}
      <button data-hacer="verPlan" data-id="${esc(e.id)}">Ver ${reto ? 'reto' : 'quedada'}</button>
    </div></article>`;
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
  return `<button data-hacer="volverPlanes">← Planes</button>
    <article class="caja plan ${e.tipo}">
      ${e.portada ? `<div class="foto"><img class="portada" src="${esc(e.portada)}" alt="">${sello(e.inicio)}</div>` : ''}
      <div class="fila"><h1 class="crece">${esc(e.nombre)}</h1><span class="etiqueta tipo">${reto ? 'Reto' : 'Quedada'}</span></div>
      <div class="chips">${chips(e)}</div>
      <div class="suave">${fechas(e)}</div>
      ${e.lugar ? `<div>📍 ${enlace(mapaUrl(e.lugar), esc(e.lugar))}</div>` : ''}
      ${e.descripcion ? `<p class="texto">${esc(e.descripcion)}</p>` : ''}
      <div>${rol(e)}: <b>${esc(persona(e.creador).nombre)}</b></div>
      ${wa ? `<div>${enlace('https://wa.me/' + wa, 'Escribir por WhatsApp')} o ${enlace('tel:' + telefono, 'llamar')}</div>` : ''}
      <div class="fila" style="margin-top:10px">${botonesAsistencia(e)}
        ${e.terminado ? '<span class="etiqueta">Finalizado</span>' : ''}
        ${reto && e.superado !== null ? `<span class="etiqueta">${e.superado ? '✅ Superado' : '❌ No superado'}</span>` : ''}</div>
    </article>
    ${cuerpo.some(Boolean) ? `<div class="caja">${cuerpo.join('')}</div>` : ''}
    ${reto ? progresoReto(e) : ''}
    <h2>${reto ? 'Participantes' : 'Asistentes'}</h2>
    <div class="caja">${reto ? nombres(e.participantes) : [['Van', gente.voy], ['Quizá', gente.quiza], ['No van', gente.no]]
      .filter(x => x[1].length).map(x => `<div><b>${x[0]} (${x[1].length})</b>: ${nombres(x[1])}</div>`).join('')}</div>
    <h2>Chat</h2>
    ${enChat ? `<div class="caja"><div id="chat" class="chat" data-id="${esc(e.id)}" aria-live="polite"><p class="suave">Cargando mensajes...</p></div>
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
  return `<h1>Planes</h1>
    <button class="principal" data-hacer="nuevo">+ Crear</button>
    ${pendientes.map(tarjeta).join('') || '<p class="suave">No hay nada pendiente.</p>'}
    ${hechos.length ? '<h2>Finalizados</h2>' + hechos.map(tarjeta).join('') : ''}`;
}

const area = (etiqueta, nombre, valor, max, ayuda = '', filas = 2) =>
  `<label>${etiqueta}<textarea name="${nombre}" rows="${filas}" maxlength="${max}" placeholder="${esc(ayuda)}">${esc(valor)}</textarea></label>`;
const lista = (etiqueta, nombre, valor, opciones) => `<label>${etiqueta}<select name="${nombre}">${opciones.map(([v, t]) =>
  `<option value="${esc(v)}" ${String(valor || '') === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const casilla = (texto, nombre, marcada) => `<label class="casilla"><input type="checkbox" name="${nombre}" ${marcada ? 'checked' : ''}>${texto}</label>`;

// Lo importante arriba; lo demás, en "Más opciones". Cambia según el tipo
function formularioEvento(e = { tipo: 'quedada' }) {
  const reto = e.tipo === 'reto';
  modal(`<h2>${e.id ? 'Editar plan' : 'Nuevo plan'}</h2>
    <form data-form="evento" data-id="${esc(e.id || '')}" class="${e.tipo}">
      <div class="opciones tipos" role="radiogroup" aria-label="Tipo de plan">
        <label><input type="radio" name="tipo" value="quedada" ${reto ? '' : 'checked'}><span>Quedada</span></label>
        <label><input type="radio" name="tipo" value="reto" ${reto ? 'checked' : ''}><span>Reto</span></label>
      </div>
      ${campo('Nombre (obligatorio)', 'nombre', e.nombre, 'required maxlength="60"')}
      <div class="solo-reto">
        ${campo('Objetivo del reto', 'objetivo', e.objetivo, 'maxlength="200" placeholder="Correr 5 km, leer un libro..."')}
        <div class="par">${campo('Meta (cantidad)', 'meta', e.meta || '', 'type="number" min="0" step="any" inputmode="decimal" placeholder="100"')}
        ${campo('Unidad', 'unidad', e.unidad, 'maxlength="20" placeholder="flexiones"')}</div>
      </div>
      ${campo('Fecha y hora', 'inicio', paraInput(e.inicio), 'type="datetime-local"')}
      ${campo('Hora de finalización', 'fin', paraInput(e.fin), 'type="datetime-local"')}
      ${campo('Localización', 'lugar', e.lugar, 'maxlength="120"')}
      ${area('Descripción', 'descripcion', e.descripcion, 1000, 'Qué se va a hacer', 3)}
      <label>Portada<input type="file" name="portada" accept="image/*"></label>
      <details>
        <summary>Más opciones</summary>
        ${lista('Categoría', 'categoria', e.categoria, [['', 'Sin categoría'], ...CATEGORIAS.map(c => [c, c])])}
        ${campo('Etiquetas (separadas por comas)', 'etiquetas', (e.etiquetas || []).join(', '), 'maxlength="200"')}
        <div class="fila sugerencias">${SUGERENCIAS.map(t => `<button type="button" data-hacer="sugerir" data-id="${esc(t)}">+ ${esc(t)}</button>`).join('')}</div>
        <div class="solo-reto">
          ${campo('Condición para superarlo', 'requisito', e.requisito, 'maxlength="200" placeholder="Sin parar, antes del domingo..."')}
          ${lista('Modalidad', 'modalidad', e.modalidad, Object.entries(MODALIDAD))}
          ${campo('Nombres de los equipos (si es por equipos)', 'equipos', (e.equipos || []).join(', '), 'maxlength="200" placeholder="Equipo A, Equipo B"')}
          ${lista('Dificultad', 'dificultad', e.dificultad, [['', 'Sin indicar'], ['Fácil', 'Fácil'], ['Intermedio', 'Intermedio'], ['Difícil', 'Difícil']])}
          ${area('Material necesario', 'material', e.material, 500)}
          ${casilla('Mostrar clasificación', 'ranking', e.ranking)}
          ${casilla('Se puede apuntar gente cuando ya ha empezado', 'unirseTarde', e.unirseTarde !== false)}
        </div>
        <div class="solo-quedada">
          ${campo('Punto de encuentro exacto', 'punto', e.punto, 'maxlength="150" placeholder="Puerta principal del parque"')}
          <button type="button" data-hacer="marcar">${e.mapa ? 'Cambiar marcador del mapa' : 'Marcar en el mapa'}</button>
          <input type="hidden" name="mapa" value="${e.mapa ? esc(e.mapa.lat + ',' + e.mapa.lng) : ''}">
          <div id="zonaMapa" hidden><div class="mapa" id="mapaForm"></div>
            <div class="fila"><button type="button" data-hacer="miSitio">Usar mi ubicación</button><button type="button" data-hacer="sinMarcador">Quitar marcador</button></div></div>
          ${campo('Precio aproximado', 'precio', e.precio, 'maxlength="60" placeholder="Gratis, o 10 € por persona"')}
          ${area('Qué hay que llevar', 'llevar', e.llevar, 500, 'Ropa, comida, bebida, dinero...')}
          ${area('Actividades o itinerario (una por línea)', 'actividades', e.actividades, 1500, '18:00 Cervezas\n20:00 Cena', 3)}
          ${area('Requisitos para asistir', 'requisitos', e.requisitos, 500, 'Edad mínima, acompañantes, mascotas...')}
          ${campo('Fecha límite para apuntarse', 'limite', paraInput(e.limite), 'type="datetime-local"')}
          ${lista('Se repite', 'repetir', e.repetir, [['', 'No se repite'], ...Object.entries(REPETIR)])}
          ${campo('Tu teléfono de contacto (lo verá el grupo)', 'contacto', e.contacto, 'type="tel" maxlength="30"')}
          ${area('Plan alternativo', 'planB', e.planB, 500, 'Si llueve, nos vamos a...')}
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
  intentar(refrescar);
}
navigator.serviceWorker?.addEventListener('message', ev => irAPlan(ev.data?.plan));

async function pantallaStory() {
  const hechos = datos.eventos.filter(e => e.terminado).sort((a, b) => (b.inicio || '').localeCompare(a.inicio || ''));
  const e = hechos.find(x => x.id === albumAbierto);
  if (!e) {
    return `<h1>Storyline</h1>` + (hechos.length ? `<div class="estanteria">${hechos.map(x => `<button class="polaroid" data-hacer="album" data-id="${esc(x.id)}">
      <div class="foto">${x.portada ? `<img class="portada" src="${esc(x.portada)}" alt="">` : '<div class="portada hueco"></div>'}${sello(x.inicio)}</div>
      <h3>${esc(x.nombre)}</h3></button>`).join('')}</div>`
      : '<p class="suave">Cuando finalice un reto o una quedada, aparecerá aquí.</p>');
  }
  const a = await api('album', { evento: e.id });
  const participe = e.participantes.includes(datos.yo.id);
  const organizo = e.creador === datos.yo.id || soyLider();
  const n = eligiendo ? eligiendo.size : 0;
  return `<button data-hacer="volver">← Volver</button><h1>${esc(e.nombre)}</h1>
    <p class="suave">${rol(e)}: ${esc(persona(e.creador).nombre)}</p>
    ${!a.permitido ? '<p>Este álbum es de los participantes: solo ves lo que subas tú.</p>' : ''}
    <label class="caja">Añadir fotos y vídeos<input type="file" data-subir="${esc(e.id)}" accept="image/*,video/*" multiple></label>
    ${(participe || organizo) && a.archivos.length ? `<div class="fila" style="margin-bottom:10px">
      <button data-hacer="elegir">${eligiendo ? 'Cancelar selección' : 'Seleccionar'}</button>
      ${eligiendo ? `<button data-hacer="todo">Todo</button>
        ${participe ? `<button data-hacer="descargar" ${n ? '' : 'disabled'}>Descargar (${n})</button>` : ''}
        ${organizo ? `<button data-hacer="selPapelera" ${n ? '' : 'disabled'}>A la papelera</button><button class="peligro" data-hacer="selDestruir" ${n ? '' : 'disabled'}>Borrar para siempre</button>` : ''}` : ''}
    </div>` : ''}
    <div class="rejilla">${a.archivos.map(f => `<button class="${eligiendo?.has(f.id) ? 'sel' : ''}" data-hacer="ver" data-id="${esc(f.id)}" data-bytes="${esc(f.bytes)}" data-nombre="${esc(f.autorNombre)}">
      <img loading="lazy" referrerpolicy="no-referrer" src="https://drive.google.com/thumbnail?id=${encodeURIComponent(f.id)}&sz=w400" alt="${f.video ? 'Vídeo' : 'Foto'}">
      ${f.video ? '<span>▶</span>' : ''}</button>`).join('')}</div>
    ${a.permitido && !a.archivos.length ? '<p class="suave">Aún no hay recuerdos.</p>' : ''}
    ${organizo ? `<h2>Borrar el álbum entero</h2>
      <button data-hacer="papelera" data-id="${esc(e.id)}">Mover a la papelera</button>
      <button class="peligro" data-hacer="destruir" data-id="${esc(e.id)}">Borrar para siempre</button>` : ''}`;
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
      $('#cargando').textContent = `Preparando ${i + 1} de ${ids.length}...`;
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
  return `<h1>Lab</h1>
    <form data-form="lab" class="caja">
      ${campo('Nombre', 'nombre', '', 'required maxlength="60"')}
      <label>Archivo HTML<input type="file" name="archivo" accept=".html,.htm,text/html" required></label>
      <button class="principal">Añadir</button>
    </form>
    ${datos.lab.slice().reverse().map(l => `<div class="caja fila">
      <div class="crece"><h3>${esc(l.nombre)}</h3><span class="suave">${esc(persona(l.autor).nombre)}</span></div>
      <button data-hacer="abrirLab" data-id="${esc(l.id)}">Abrir</button>
      ${l.autor === datos.yo.id || gestiono() ? `<button class="peligro" data-hacer="borrarLab" data-id="${esc(l.id)}">Borrar</button>` : ''}
    </div>`).join('') || '<p class="suave">Todavía no hay nada.</p>'}`;
}

let turno = 0;
async function pintar() {
  const mio = ++turno;
  const dentro = !!(token && !datos?.pendiente);
  $('#menu').hidden = !dentro;
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('activa', b.dataset.tab === tab));
  // Color del grupo y pestaña del Controlador según el permiso
  if (datos?.banda) guardado.set('color', datos.banda.color);
  document.documentElement.dataset.color = guardado.get('color');
  $('#menu [data-tab=control]').hidden = !datos?.banda?.controla;
  if (tab === 'control' && datos?.banda && !datos.banda.controla) tab = 'banda';
  const pantallas = { control: pantallaControlador, perfil: pantallaPerfil, banda: pantallaBanda, planes: pantallaPlanes, story: pantallaStory, lab: pantallaLab };
  const html = !token ? pantallaAcceso()
    : datos?.pendiente ? '<h1>Casi está</h1><p>El líder tiene que aceptarte.</p><button data-hacer="reintentar">Comprobar</button> <button data-hacer="cerrarSesion">Cerrar sesión</button>'
    : !datos ? sinConexion() : await pantallas[tab]();
  if (mio !== turno) return; // ya se ha cambiado de pantalla
  // Al repintar la misma ficha no se pierde el mensaje a medias
  const borrador = $('#vista [data-form=mensaje] input')?.value;
  $('#vista').innerHTML = html;
  if ($('#chat')) {
    chatVisto = '';
    if (borrador) $('#vista [data-form=mensaje] input').value = borrador;
    leerChat();
  }
  mapaDeFicha();
  colocarTrofeos();
  cargarEspacio();
}

// ---------- Acciones ----------
const confirmar = t => window.confirm(t);
async function copiar(t) {
  try { await navigator.clipboard.writeText(t); aviso('Copiado'); }
  catch (e) { modal(`<p>Cópialo a mano:</p><p class="texto">${esc(t)}</p>`); }
}
const botones = {
  cerrar: () => $('#modal').close(),
  reintentar: () => intentar(refrescar),
  cambiarServidor: () => modal(`<h2>Cambiar servidor</h2>${formularioServidor()}`),
  copiarInvitacion: () => copiar(`${location.origin}${location.pathname}#servidor=${idScript}`),
  copiarServidor: () => copiar(urlDe(idScript)),
  cambiarModo: () => { modo = modo === 'entrar' ? 'registrar' : 'entrar'; pintar(); },
  cerrarSesion: () => confirmar('¿Cerrar sesión en este móvil?') && intentar(async () => {
    try { if (suscripcion) await pedir('desuscribir', { token, endpoint: suscripcion.endpoint }); } catch (e) {}
    try { await pedir('salir', { token }); } catch (e) {}
    olvidar(); await pintar();
  }),
  instalar: async () => { const aviso = instalar; instalar = null; await aviso.prompt(); intentar(pintar); },
  darControl: id => confirmar('Podrá ver el espacio del Drive y cambiar la imagen del grupo. ¿Seguir?') && accion('controlador', { usuario: id, valor: true }),
  quitarControl: id => accion('controlador', { usuario: id, valor: false }),
  quitarPortada: () => { $('#vista [name=sinPortada]').value = '1'; $('#vista .portadaActual')?.remove(); },
  actualizarEspacio: () => { espacio = null; intentar(pintar); },
  editarBanda: () => modal(`<h2>Ajustes de entrada</h2><form data-form="banda">
    ${campo('Plazas', 'plazas', datos.banda.plazas, 'required type="number" min="2" max="100"')}
    ${campo('Nueva clave del grupo (vacía para no cambiarla)', 'clave', '', 'minlength="4" maxlength="60"')}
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
  verPlan: id => { planAbierto = id; scrollTo(0, 0); intentar(pintar); intentar(refrescar); },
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
  siSuperado: id => accion('superado', { evento: id, valor: true }),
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
        $('#cargando').textContent = `Descargando: ${Math.round(inicio / r.total * 100)}% (solo la primera vez)`;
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
      ? await pedir('registrar', { ...c, clave: f.clave.value, perfil: { nombre: f.nombre.value } })
      : await pedir('entrar', c);
    token = r.token; datos = null; tab = 'planes';
    guardado.set('token3', token);
    await refrescar();
    prepararAvisos();
  }),
  perfil: f => intentar(async () => {
    const foto = f.foto.files[0];
    await api('perfil', { perfil: { nombre: f.nombre.value, apodo: f.apodo.value,
      avatar: foto ? await miniatura(foto, 256, true) : datos.yo.avatar } });
    await refrescar(); aviso('Perfil guardado');
  }),
  banda: f => intentar(async () => {
    await api('editarBanda', { plazas: f.plazas.value, clave: f.clave.value, aprobar: f.aprobar.checked });
    $('#modal').close(); await refrescar();
  }),
  evento: f => intentar(async () => {
    const form = $('#modal [data-form=evento]');
    const viejo = datos.eventos.find(e => e.id === form.dataset.id) || {};
    const d = Object.fromEntries(new FormData(form));
    const foto = f.portada.files[0];
    const iso = v => v ? new Date(v).toISOString() : '';
    const coords = d.mapa ? d.mapa.split(',').map(Number) : null;
    for (const k of ['visibleTodos', 'ranking', 'unirseTarde']) d[k] = k in d;
    Object.assign(d, {
      id: viejo.id, inicio: iso(d.inicio), fin: iso(d.fin), limite: iso(d.limite),
      mapa: coords && { lat: coords[0], lng: coords[1] },
      portada: foto ? await miniatura(foto, 640) : viejo.portada || '' });
    await api('guardarEvento', { datos: d });
    $('#modal').close(); await refrescar();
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
    if (!a.size || a.size > 40 * 1048576) throw new Error('El modelo debe ocupar menos de 40 MB');
    if (await a.slice(0, 4).text() !== 'glTF') throw new Error('Tiene que ser un archivo .glb');
    await subirPrivado('iniciarTrofeo', f.nombre.value, a);
    await refrescar();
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
    await refrescar();
  })
};

document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-tab]');
  if (t) { tab = t.dataset.tab; planAbierto = null; albumAbierto = null; eligiendo = null; guardado.set('tab', tab); intentar(pintar); intentar(refrescar); return; }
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
const deAviso = location.hash.match(/^#plan=(\w+)$/);
if (deAviso) { tab = 'planes'; planAbierto = deAviso[1]; history.replaceState(null, '', location.pathname); }
pintar();
intentar(refrescar);
prepararAvisos();
