// Animación de entrada: la campana y "WAYTilin" se dibujan, se rellenan y se desvanecen.
// Va en un archivo aparte: si faltara, la app abre igual.
// Letras: contornos de la fuente Manrope (© The Manrope Project Authors, licencia SIL OFL 1.1)
(function () {
  if (location.hash.startsWith('#plan=') || location.hash === '#tilin' || location.hash.startsWith('#awards=')) return;
  const LETRAS = [["M42.134 10.625L41.357 10.625L39.173 3.065L39.977 3.065L41.746 9.307L43.505 3.070L44.313 3.065L46.082 9.307L47.841 3.065L48.650 3.065L46.471 10.625L45.694 10.625L43.909 4.425L42.134 10.625Z",120],["M49.101 10.625L48.298 10.625L50.902 3.065L51.925 3.065L54.529 10.625L53.726 10.625L51.254 3.495L51.558 3.495L49.101 10.625ZM53.364 8.793L49.458 8.793L49.458 8.068L53.364 8.068L53.364 8.793Z",230],["M57.422 10.625L56.645 10.625L56.645 7.459L54.109 3.065L55.002 3.065L57.034 6.577L59.055 3.065L59.947 3.065L57.422 7.459L57.422 10.625Z",340],["M44.816 26.647L42.888 26.647L42.888 16.935L39.160 16.935L39.160 15.127L48.544 15.127L48.544 16.935L44.816 16.935L44.816 26.647Z",120],["M51.612 16.695L49.684 16.695L49.684 14.927L51.612 14.927L51.612 16.695ZM51.612 26.647L49.684 26.647L49.684 18.007L51.612 18.007L51.612 26.647Z",153],["M55.800 26.647L53.872 26.647L53.872 14.887L55.800 14.887L55.800 26.647Z",186],["M59.988 16.695L58.060 16.695L58.060 14.927L59.988 14.927L59.988 16.695ZM59.988 26.647L58.060 26.647L58.060 18.007L59.988 18.007L59.988 26.647Z",219],["M70.016 26.647L68.064 26.647L68.064 22.487Q68.064 22.079 68.008 21.583Q67.952 21.087 67.748 20.627Q67.544 20.167 67.140 19.871Q66.736 19.575 66.048 19.575L66.048 19.575Q65.680 19.575 65.320 19.695Q64.960 19.815 64.668 20.107Q64.376 20.399 64.200 20.907Q64.024 21.415 64.024 22.207L64.024 22.207L62.880 21.719Q62.880 20.615 63.308 19.719Q63.736 18.823 64.568 18.291Q65.400 17.759 66.616 17.759L66.616 17.759Q67.576 17.759 68.200 18.079Q68.824 18.399 69.192 18.895Q69.560 19.391 69.736 19.951Q69.912 20.511 69.964 21.011Q70.016 21.511 70.016 21.823L70.016 21.823L70.016 26.647ZM64.024 26.647L62.072 26.647L62.072 18.007L63.792 18.007L63.792 20.687L64.024 20.687L64.024 26.647Z",252]];
  // Campana: borde, asa, badajo, W y onda. Empiezan a dibujarse con 90 ms de diferencia
  const BORDE = 'M256 128C187 128 156 182 154 250C152 303 140 325 118 345C104 358 112 376 132 376H380C400 376 408 358 394 345C372 325 360 303 358 250C356 182 325 128 256 128Z';
  const ASA = 'M233 134A25 25 0 1 1 279 134', BADAJO = 'M222 376A34 34 0 0 0 290 376';
  const UVE = 'M196 232L224 312L256 252L288 312L316 232', ONDA = 'M383 148Q410 176 415 214';
  const sitio = 'translate(3.6 1) scale(.0868) translate(-104 -92)', giro = 'rotate(-12 256 256)';
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const trazoCampana = [BORDE, ASA, BADAJO, UVE, ONDA].map((d, i) =>
    `<path class="t" data-delay="${i * 90}" d="${d}" ${i < 4 ? `transform="${giro}"` : ''} stroke-width="1.7"/>`).join('');
  const trazoLetras = LETRAS.map(([d, r]) => `<path class="t" data-delay="${r}" d="${d}" stroke-width=".14"/>`).join('');

  const capa = document.createElement('div');
  capa.id = 'intro';
  capa.innerHTML = `<style>
  #intro { position:fixed; inset:0; z-index:50; background:#000; display:grid; place-items:center; touch-action:none; transition:opacity .25s; }
  #intro.fuera { opacity:0; pointer-events:none; }
  #intro svg { width:84vw; max-height:80vh; height:auto; overflow:visible; }
  @media (min-width:501px) { #intro svg { width:clamp(280px,58vw,620px); max-width:84vw; } }
  #intro .t { fill:none; stroke:#fff; stroke-linecap:round; stroke-linejoin:round; }
  html:has(#intro) #cargando { visibility:hidden; }
  </style><svg viewBox="3 0 68.68 31" role="img" aria-label="WAYTilin"><g class="todo">
    <g class="contornos" ${quieto ? 'opacity="0"' : ''}><g transform="${sitio}">${trazoCampana}</g>${trazoLetras}</g>
    <g class="relleno" ${quieto ? '' : 'opacity="0"'}><g transform="${sitio}">
      <g transform="${giro}" fill="#fff"><path d="${BADAJO}"/><path d="${ASA}"/><path d="${BORDE}"/>
        <path d="${UVE}" fill="none" stroke="#000" stroke-width="27" stroke-linecap="round" stroke-linejoin="round"/></g>
      <path d="${ONDA}" fill="none" stroke="#fff" stroke-width="17" stroke-linecap="round"/></g>
      <g fill="#fff">${LETRAS.map(([d]) => `<path d="${d}"/>`).join('')}</g></g>
  </g></svg>`;
  document.body.appendChild(capa);

  const todo = capa.querySelector('.todo'), contornos = capa.querySelector('.contornos'), relleno = capa.querySelector('.relleno');
  let cuadro = 0, fin = false;
  function cerrar() {
    if (fin) return;
    fin = true;
    cancelAnimationFrame(cuadro);
    removeEventListener('keydown', tecla);
    capa.classList.add('fuera');
    setTimeout(() => capa.remove(), 280);
  }
  const tecla = e => { if (e.key === 'Escape' || e.key === 'Enter') cerrar(); };
  addEventListener('keydown', tecla);
  capa.addEventListener('click', cerrar);   // un toque la salta
  if (quieto) { setTimeout(cerrar, 1200); return; }

  const trazos = [...capa.querySelectorAll('.t')].map(el => {
    const largo = el.getTotalLength();
    el.style.strokeDasharray = largo;
    el.style.strokeDashoffset = largo;
    el.style.visibility = 'hidden';
    return { el, largo, espera: Number(el.dataset.delay) };
  });
  const suave = v => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, v)));
  let t = 0, antes = null;
  // Reloj propio: si la app pasa a segundo plano, la animación espera
  function pintar(ahora) {
    if (antes !== null && !document.hidden) t += Math.min(ahora - antes, 100);
    antes = ahora;
    for (const x of trazos) {
      const p = suave((t - x.espera) / 2650);
      x.el.style.visibility = p > 0 ? 'visible' : 'hidden';
      x.el.style.strokeDashoffset = x.largo * (1 - p);
    }
    const lleno = suave((t - 3100) / 700);        // 3,1 a 3,8 s: se rellena
    relleno.setAttribute('opacity', lleno);
    contornos.setAttribute('opacity', 1 - lleno);
    todo.setAttribute('opacity', 1 - suave((t - 5000) / 600));   // 5 a 5,6 s: se va
    if (t >= 5600) cerrar(); else cuadro = requestAnimationFrame(pintar);
  }
  cuadro = requestAnimationFrame(pintar);
})();
