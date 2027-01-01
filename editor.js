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
