// Animación de entrada: la campana y "WAYTilin" se forman a partir de partículas.
// Va en un archivo aparte: si faltara, la app abre igual.
(function () {
  if (location.hash.startsWith('#plan=') || location.hash === '#tilin' || location.hash.startsWith('#awards=')) return;   // al tocar un aviso se va directo al plan
  const DURA = 1.65, TOQUE = 0.72, FONDO = '#100c33';
  const campana = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="380" viewBox="96 90 340 360">
<defs><linearGradient id="o" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1a8"/><stop offset=".45" stop-color="#ffd23f"/><stop offset="1" stop-color="#d98a0b"/></linearGradient></defs>
<g transform="rotate(-12 256 256)"><circle cx="256" cy="377" r="34" fill="#e79c14"/><circle cx="256" cy="125" r="25" fill="url(#o)"/>
<path d="M256 128C187 128 156 182 154 250C152 303 140 325 118 345C104 358 112 376 132 376H380C400 376 408 358 394 345C372 325 360 303 358 250C356 182 325 128 256 128Z" fill="url(#o)"/>
<path d="M196 232L224 312L256 252L288 312L316 232" fill="none" stroke="#3b2fd9" stroke-width="27" stroke-linecap="round" stroke-linejoin="round"/></g>
<path d="M383 148Q410 176 415 214" fill="none" stroke="#fff" stroke-width="17" stroke-linecap="round"/></svg>`;
  const url = 'data:image/svg+xml,' + encodeURIComponent(campana);
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const capa = document.createElement('div');
  capa.id = 'intro';
  capa.setAttribute('role', 'img');
  capa.setAttribute('aria-label', 'WAYTilin');
  capa.innerHTML = `<style>
  #intro { position:fixed; inset:0; z-index:50; background:${FONDO}; display:grid; place-items:center; touch-action:none; user-select:none; -webkit-user-select:none; transition:opacity .35s; }
  #intro.fuera { opacity:0; pointer-events:none; }
  #intro canvas { position:absolute; inset:0; width:100%; height:100%; }
  #intro .marca { display:flex; flex-direction:column; align-items:center; }
  #intro img { width:min(46vw,190px); height:auto; margin-bottom:18px; }
  #intro b { display:block; font:800 min(17vw,72px)/1 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif; letter-spacing:-.02em; color:#fff; }
  #intro b + b { color:#ffd23f; }
  #intro.viva .marca { visibility:hidden; }
  html:has(#intro) #cargando { visibility:hidden; }
  </style><div class="marca"><img alt="" width="360" height="380"><b>WAY</b><b>Tilin</b></div><canvas aria-hidden="true"></canvas>`;
  document.body.appendChild(capa);
  const img = capa.querySelector('img'), lienzo = capa.querySelector('canvas');
  img.src = url;

  let gl, n = 0, inicio = 0, cuadro = 0, dedo = false, reloj, prog, uT, uTiempo;
  const toques = new Float32Array(32).fill(-9);
  let sig = 0;
  const nacio = performance.now();

  function cerrar() {
    clearTimeout(reloj);
    capa.classList.add('fuera');
    removeEventListener('resize', medir);
    removeEventListener('keydown', tecla);
    setTimeout(() => { cancelAnimationFrame(cuadro); gl?.getExtension('WEBGL_lose_context')?.loseContext(); capa.remove(); }, 380);
  }
  // Se va sola; si se está jugando con el dedo, espera (como mucho 8 s)
  function programar(ms) {
    clearTimeout(reloj);
    reloj = setTimeout(() => dedo && performance.now() - nacio < 8000 ? programar(400) : cerrar(), ms);
  }
  const tecla = e => { if (e.key === 'Escape' || e.key === 'Enter') cerrar(); };
  addEventListener('keydown', tecla);
  const fija = () => { capa.classList.remove('viva'); lienzo.hidden = true; };

  const ahora = () => (performance.now() - inicio) / 1000;
  function pintar() {
    cuadro = 0;
    const t = ahora();
    gl.uniform1f(uTiempo, t);
    gl.uniform4fv(uT, toques);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, n);
    // Cuando todo está quieto no se piden más cuadros
    let vivo = t < DURA;
    for (let i = 0; i < 8; i++) if (t - toques[i * 4 + 2] < TOQUE) vivo = true;
    if (vivo) cuadro = requestAnimationFrame(pintar);
  }

  // Dibuja el logo y el texto reales fuera de pantalla y guarda los píxeles visibles
  function medir() {
    const W = capa.clientWidth, H = capa.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    const caja = el => el.getBoundingClientRect();
    const r = caja(img);
    x.drawImage(img, r.left, r.top, r.width, r.height);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const b of capa.querySelectorAll('b')) {
      const e = getComputedStyle(b), q = caja(b);
      x.font = `800 ${e.fontSize} ${e.fontFamily}`;
      if ('letterSpacing' in x) x.letterSpacing = e.letterSpacing;
      x.fillStyle = e.color;
      x.fillText(b.textContent, q.left + q.width / 2, q.top + q.height / 2);
    }
    const d = x.getImageData(0, 0, W, H).data, p = [], paso = 2;
    for (let j = 0; j < H; j += paso) for (let i = 0; i < W; i += paso) {
      const k = (j * W + i) * 4;
      if (d[k + 3] < 56) continue;
      const s = Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1;  // semilla estable
      p.push(i, j, d[k] / 255, d[k + 1] / 255, d[k + 2] / 255, s);
    }
    n = p.length / 6;
    lienzo.width = W * dpr; lienzo.height = H * dpr;
    gl.viewport(0, 0, lienzo.width, lienzo.height);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(p), gl.STATIC_DRAW);
    gl.uniform2f(gl.getUniformLocation(prog, 'uTam'), W, H);
    gl.uniform1f(gl.getUniformLocation(prog, 'uPunto'), paso * 1.6 * dpr);
    if (!cuadro) cuadro = requestAnimationFrame(pintar);
  }

  function preparar() {
    gl = lienzo.getContext('webgl', { alpha: true, antialias: false });
    if (!gl) return false;
    const sombra = (tipo, codigo) => {
      const s = gl.createShader(tipo); gl.shaderSource(s, codigo); gl.compileShader(s);
      gl.attachShader(prog, s);
    };
    prog = gl.createProgram();
    sombra(gl.VERTEX_SHADER, `
      attribute vec2 aPos; attribute vec3 aColor; attribute float aSemilla;
      uniform vec2 uTam; uniform float uTiempo, uPunto; uniform vec4 uT[8];
      varying vec3 vColor; varying float vS;
      void main() {
        float k = max(0.0, 1.0 - uTiempo / ${DURA}); k *= k;
        float ang = aSemilla * 6.2832 * 7.0;
        vec2 p = aPos + vec2(cos(ang), sin(ang)) * (6.0 + 155.0 * fract(aSemilla * 13.7)) * k;
        float radio = 23.0 + 35.0 * fract(aSemilla * 5.3);
        for (int i = 0; i < 8; i++) {
          float edad = uTiempo - uT[i].z;
          vec2 v = p - uT[i].xy; float d = length(v);
          if (edad >= 0.0 && edad < ${TOQUE} && d < radio && d > 0.01) {
            float f = 1.0 - d / radio; f *= f * (1.0 - edad / ${TOQUE});
            vec2 dir = v / d;
            p += dir * f * 28.0 + vec2(-dir.y, dir.x) * f * 9.0;
          }
        }
        vColor = aColor * (1.0 - 0.6 * k); vS = aSemilla;
        gl_Position = vec4(p.x / uTam.x * 2.0 - 1.0, 1.0 - p.y / uTam.y * 2.0, 0.0, 1.0);
        gl_PointSize = uPunto * (0.85 + 0.3 * fract(aSemilla * 3.1));
      }`);
    sombra(gl.FRAGMENT_SHADER, `
      precision mediump float; varying vec3 vColor; varying float vS;
      void main() {
        vec2 q = abs(gl_PointCoord - 0.5) * 2.0;
        if (q.x * (0.75 + 0.3 * fract(vS * 9.1)) + q.y * (0.75 + 0.3 * fract(vS * 4.7)) > 1.0) discard;
        gl_FragColor = vec4(vColor, 1.0);
      }`);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    for (const [nombre, tam, desde] of [['aPos', 2, 0], ['aColor', 3, 8], ['aSemilla', 1, 20]]) {
      const a = gl.getAttribLocation(prog, nombre);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, tam, gl.FLOAT, false, 24, desde);
    }
    uT = gl.getUniformLocation(prog, 'uT');
    uTiempo = gl.getUniformLocation(prog, 'uTiempo');
    return true;
  }

  function empujar(e) {
    if (!inicio) return;
    toques.set([e.clientX, e.clientY, ahora(), 0], sig * 4);
    sig = (sig + 1) % 8;                       // se guardan los 8 últimos
    if (!cuadro) cuadro = requestAnimationFrame(pintar);
  }
  capa.addEventListener('pointerdown', e => { dedo = true; empujar(e); });
  capa.addEventListener('pointermove', empujar);
  for (const fin of ['pointerup', 'pointercancel'])
    capa.addEventListener(fin, () => { dedo = false; programar(Math.max(900, 2500 - (performance.now() - nacio))); });

  if (quieto) { fija(); programar(1100); return; }
  capa.classList.add('viva');
  programar(4000);                              // por si algo no llegara a cargar
  img.decode().then(() => {
    if (!preparar()) { fija(); programar(1100); return; }
    inicio = performance.now();
    medir();
    addEventListener('resize', medir);
    lienzo.addEventListener('webglcontextlost', fija);
    programar(2600);
  }).catch(() => { fija(); programar(1100); });
})();
