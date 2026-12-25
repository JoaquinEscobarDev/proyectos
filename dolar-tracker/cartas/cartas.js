// ===== CONTADOR — juntos desde el 15 de enero de 2026 =====
const INICIO = new Date(2026, 0, 15, 0, 0, 0);

function actualizarContador() {
  const diff = Math.max(0, Date.now() - INICIO.getTime());
  const s = Math.floor(diff / 1000);
  const dias = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const seg = s % 60;
  document.getElementById('contadorDias').textContent = dias.toLocaleString('es-CL');
  document.getElementById('contadorHms').textContent = `${h} h ${m} min ${seg} s`;
}
setInterval(actualizarContador, 1000);
actualizarContador();

// ===== SOBRE =====
const sobre = document.getElementById('sobreOverlay');
sobre.addEventListener('click', () => {
  if (sobre.classList.contains('abriendo')) return;
  sobre.classList.add('abriendo');
  setTimeout(() => {
    sobre.classList.add('desvanecer');
    document.body.classList.add('abierto');
  }, 1500);
  setTimeout(() => sobre.remove(), 2300);
});

// ===== RAMO — 20 tulipanes =====
const COLORES = [
  ['#ff6d9d', '#e34f81'], // rosa
  ['#ff5470', '#d63a57'], // rojo
  ['#ffd166', '#eab545'], // amarillo
  ['#c77dff', '#a65de0'], // lila
  ['#ffb3c6', '#f593ac'], // rosa claro
];

function crearTulipan(i, total) {
  const ang = -38 + (76 / (total - 1)) * i;
  // Los del centro más altos, con leve variación para que se vea natural
  const escala = (0.78 + Math.sin((i / (total - 1)) * Math.PI) * 0.24 + ((i * 7) % 3) * 0.02).toFixed(2);
  const [petalo, petaloOscuro] = COLORES[i % COLORES.length];

  const d = document.createElement('div');
  d.className = 'tulipan';
  d.style.setProperty('--ang', ang.toFixed(1) + 'deg');
  d.style.setProperty('--escala', escala);
  d.style.setProperty('--delay', (0.15 + i * 0.07).toFixed(2) + 's');
  d.style.setProperty('--sway', (2.6 + ((i * 3) % 5) * 0.35).toFixed(2) + 's');
  d.innerHTML = `
    <svg viewBox="0 0 54 210" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M27 62 C 24 105, 30 160, 27 210" stroke="#3f8f4f" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M27 130 C 14 122, 8 104, 12 90 C 22 100, 26 112, 27 130 Z" fill="#4aa25c"/>
      <path d="M27 158 C 40 150, 46 132, 42 118 C 32 128, 28 140, 27 158 Z" fill="#3f8f4f"/>
      <path d="M9 26 C 9 52, 16 66, 27 66 C 38 66, 45 52, 45 26 C 39 36, 33 36, 27 26 C 21 36, 15 36, 9 26 Z" fill="${petalo}"/>
      <path d="M27 26 C 21 36, 15 36, 9 26 C 9 48, 15 62, 24 65 C 20 52, 21 38, 27 26 Z" fill="${petaloOscuro}"/>
    </svg>`;
  return d;
}

function crearRamo() {
  const ramo = document.getElementById('ramo');
  if (!ramo || ramo.childElementCount > 0) return;
  const TOTAL = 20;
  for (let i = 0; i < TOTAL; i++) ramo.appendChild(crearTulipan(i, TOTAL));
}

// ===== ROSA DE NEÓN — se dibuja trazo a trazo =====
const SVG_NS = 'http://www.w3.org/2000/svg';
const ROSA_CX = 150, ROSA_CY = 118;

function el(nombre, attrs) {
  const e = document.createElementNS(SVG_NS, nombre);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
}

function crearRosa() {
  const svg = document.getElementById('rosaSvg');
  if (!svg || svg.childElementCount > 0) return;

  let delay = 0;
  const trazo = (e, dur) => {
    e.setAttribute('pathLength', '1');
    e.style.setProperty('--d', delay.toFixed(2) + 's');
    e.style.setProperty('--dur', dur + 's');
    svg.appendChild(e);
  };

  // Tallo y hojas primero
  trazo(el('path', { d: 'M150 172 C 142 240, 160 300, 150 385', class: 'rosa-tallo' }), 1.1);
  delay += 0.7;
  trazo(el('path', { d: 'M148 292 C 118 286, 98 264, 92 240 C 120 246, 140 266, 148 292 Z', class: 'rosa-hoja' }), 0.8);
  delay += 0.35;
  trazo(el('path', { d: 'M152 330 C 182 322, 200 298, 204 274 C 178 282, 160 304, 152 330 Z', class: 'rosa-hoja' }), 0.8);
  delay += 0.55;

  // Espiral central del capullo
  trazo(el('path', {
    d: `M${ROSA_CX} ${ROSA_CY} c 7 -5, 13 2, 5 8 c -10 6, -19 -5, -7 -14 c 15 -10, 28 6, 14 20 c -17 14, -37 -8, -18 -26`,
    class: 'rosa-petalo rosa-p1'
  }), 0.9);
  delay += 0.5;

  // Anillos de pétalos: elipses giradas alrededor del centro
  const anillos = [
    { n: 6,  rx: 16, ry: 10, sep: 4,  cls: 'rosa-p1' },
    { n: 7,  rx: 26, ry: 15, sep: 7,  cls: 'rosa-p2' },
    { n: 8,  rx: 36, ry: 20, sep: 10, cls: 'rosa-p3' },
    { n: 8,  rx: 46, ry: 26, sep: 12, cls: 'rosa-p2' },
  ];
  for (const a of anillos) {
    for (let i = 0; i < a.n; i++) {
      const ang = (360 / a.n) * i + a.rx * 3; // desfase entre anillos
      const rad = ang * Math.PI / 180;
      const cx = ROSA_CX + Math.cos(rad) * a.sep;
      const cy = ROSA_CY + Math.sin(rad) * a.sep * 0.8;
      trazo(el('ellipse', { cx, cy, rx: a.rx, ry: a.ry, transform: `rotate(${ang} ${cx} ${cy})`, class: 'rosa-petalo ' + a.cls }), 0.75);
      delay += 0.14;
    }
  }
}

function crearEstrellas() {
  const canvas = document.getElementById('rosaCanvas');
  if (!canvas || canvas.querySelector('.estrella')) return;
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('span');
    s.className = 'estrella';
    s.style.left = (3 + ((i * 37) % 94)) + '%';
    s.style.top = (3 + ((i * 53) % 92)) + '%';
    s.style.animationDelay = ((i * 0.37) % 3).toFixed(2) + 's';
    canvas.appendChild(s);
  }
}

function florecer() {
  const canvas = document.getElementById('rosaCanvas');
  crearRosa();
  crearEstrellas();
  canvas.classList.remove('florecer');
  void canvas.offsetWidth; // reiniciar animaciones
  canvas.classList.add('florecer');
}

const btnFlorecer = document.getElementById('btnFlorecer');
if (btnFlorecer) btnFlorecer.addEventListener('click', florecer);

// ===== LIBRO — hojas deslizables (carta 2) =====
const libro = document.getElementById('libro2');
const pista = document.getElementById('libroPista');
let hojaActual = 0;
const TOTAL_HOJAS = 2;

// El contenedor se ajusta a la altura real de la hoja visible (si no, al
// estirar flex por la hoja más alta queda un espacio vacío en la más corta)
function ajustarAlturaLibro(animar = true) {
  const hoja = pista.children[hojaActual];
  if (!hoja) return;
  libro.style.transition = animar ? 'height .55s cubic-bezier(.22,.9,.3,1)' : 'none';
  libro.style.height = hoja.scrollHeight + 'px';
}

function irAHoja(n, animado = true) {
  hojaActual = Math.max(0, Math.min(TOTAL_HOJAS - 1, n));
  libro.scrollLeft = 0; // el navegador puede auto-scrollear el overflow:hidden
  pista.style.transition = animado ? 'transform .55s cubic-bezier(.22,.9,.3,1)' : 'none';
  pista.style.transform = `translateX(${-hojaActual * 50}%)`;
  ajustarAlturaLibro(animado);
  document.querySelectorAll('.hdot').forEach((d, i) => d.classList.toggle('activo', i === hojaActual));
  const hint = document.getElementById('libroHint');
  if (hint && hojaActual > 0) hint.classList.add('oculto');
}

if (libro) {
  document.getElementById('hojaPrev').addEventListener('click', () => irAHoja(hojaActual - 1));
  document.getElementById('hojaNext').addEventListener('click', () => irAHoja(hojaActual + 1));
  libro.addEventListener('scroll', () => { if (libro.scrollLeft !== 0) libro.scrollLeft = 0; });
  window.addEventListener('resize', () => {
    if (document.getElementById('carta2')?.classList.contains('abierta')) ajustarAlturaLibro(false);
  });

  // Arrastre con el dedo / mouse
  let arrastrando = false, inicioX = 0, deltaX = 0;
  libro.addEventListener('pointerdown', e => {
    arrastrando = true; inicioX = e.clientX; deltaX = 0;
    pista.style.transition = 'none';
  });
  libro.addEventListener('pointermove', e => {
    if (!arrastrando) return;
    deltaX = e.clientX - inicioX;
    // Solo tomar el gesto si es claramente horizontal
    if (Math.abs(deltaX) > 12) {
      const pct = (deltaX / libro.offsetWidth) * 50;
      pista.style.transform = `translateX(${-hojaActual * 50 + pct}%)`;
    }
  });
  const soltar = () => {
    if (!arrastrando) return;
    arrastrando = false;
    if (deltaX < -55) irAHoja(hojaActual + 1);
    else if (deltaX > 55) irAHoja(hojaActual - 1);
    else irAHoja(hojaActual);
  };
  libro.addEventListener('pointerup', soltar);
  libro.addEventListener('pointercancel', soltar);
  libro.addEventListener('pointerleave', soltar);
}

// ===== GALERÍA DE FOTOS — crossfade con zoom suave =====
const FOTOS = [
  { src: '/cartas/fotos/f4.jpg', cap: 'nosotros 💕' },
  { src: '/cartas/fotos/f1.jpg', cap: 'tú y la tortuga 🐢' },
  { src: '/cartas/fotos/f3.jpg', cap: 'mirando los peces 🐟' },
  { src: '/cartas/fotos/f5.jpg', cap: 'comimos rico 🍝' },
  { src: '/cartas/fotos/f2.jpg', cap: 'tú, hermosa como siempre 🤍' },
];
let fotoActual = 0, galeriaTimer = null;

function mostrarFoto(n) {
  fotoActual = (n + FOTOS.length) % FOTOS.length;
  document.querySelectorAll('.galeria-fotos img').forEach((img, i) =>
    img.classList.toggle('activa', i === fotoActual));
  document.querySelectorAll('.gdot').forEach((d, i) =>
    d.classList.toggle('activo', i === fotoActual));
  document.getElementById('galeriaCap').textContent = FOTOS[fotoActual].cap;
  // La leyenda puede cambiar de 1 a 2 líneas — mantener la altura sincronizada
  if (hojaActual === 1) ajustarAlturaLibro();
}

function crearGaleria() {
  const cont = document.getElementById('galeriaFotos');
  if (!cont || cont.childElementCount > 0) return;
  const dots = document.getElementById('galeriaDots');
  FOTOS.forEach((f, i) => {
    const img = document.createElement('img');
    img.src = f.src;
    img.alt = f.cap;
    cont.appendChild(img);
    const d = document.createElement('span');
    d.className = 'gdot';
    d.addEventListener('click', () => { mostrarFoto(i); reiniciarGaleria(); });
    dots.appendChild(d);
  });
  cont.addEventListener('click', () => { mostrarFoto(fotoActual + 1); reiniciarGaleria(); });
  mostrarFoto(0);
  reiniciarGaleria();
}

function reiniciarGaleria() {
  clearInterval(galeriaTimer);
  galeriaTimer = setInterval(() => mostrarFoto(fotoActual + 1), 4200);
}

// ===== GALERÍA DE LA CARTA 3 =====
const FOTOS3 = [
  { src: '/cartas/fotos/c3_g1.jpg', cap: 'hasta en el ascensor, contigo 💕' },
  { src: '/cartas/fotos/c3_g2.jpg', cap: 'un café con corazón ☕💗' },
  { src: '/cartas/fotos/c3_g3.jpg', cap: 'mi lugar favorito: tus brazos 🫂' },
  { src: '/cartas/fotos/c3_g4.jpg', cap: 'esa sonrisa 🤍' },
];
let foto3 = 0, timer3 = null;

function mostrarFoto3(n) {
  foto3 = (n + FOTOS3.length) % FOTOS3.length;
  document.querySelectorAll('#galeria3Fotos img').forEach((img, i) =>
    img.classList.toggle('activa', i === foto3));
  document.querySelectorAll('#galeria3Dots .gdot').forEach((d, i) =>
    d.classList.toggle('activo', i === foto3));
  document.getElementById('galeria3Cap').textContent = FOTOS3[foto3].cap;
}

function reiniciarGaleria3() {
  clearInterval(timer3);
  timer3 = setInterval(() => mostrarFoto3(foto3 + 1), 4200);
}

function crearGaleria3() {
  const cont = document.getElementById('galeria3Fotos');
  if (!cont || cont.childElementCount > 0) return;
  const dots = document.getElementById('galeria3Dots');
  FOTOS3.forEach((f, i) => {
    const img = document.createElement('img');
    img.src = f.src;
    img.alt = f.cap;
    cont.appendChild(img);
    const d = document.createElement('span');
    d.className = 'gdot';
    d.addEventListener('click', () => { mostrarFoto3(i); reiniciarGaleria3(); });
    dots.appendChild(d);
  });
  cont.addEventListener('click', () => { mostrarFoto3(foto3 + 1); reiniciarGaleria3(); });
  mostrarFoto3(0);
  reiniciarGaleria3();
}

// ===== ABRIR / CERRAR CARTAS =====
document.querySelectorAll('.carta-toggle').forEach(btn => {
  btn.addEventListener('click', () => {
    const carta = btn.closest('.carta');
    if (carta.id === 'carta4') return clicCarta4(carta);
    const abierta = carta.classList.toggle('abierta');
    if (abierta) {
      if (carta.id === 'carta1') crearRamo();
      if (carta.id === 'carta3') crearGaleria3();
      if (carta.id === 'carta2') { florecer(); crearGaleria(); ajustarAlturaLibro(false); }
      setTimeout(() => carta.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
    }
  });
});

// ===== CARTA 4 — CUMPLEAÑOS =====
const MOVIMIENTO = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function crearGaleria4(cont) {
  const datos = JSON.parse(cont.dataset.fotos);
  const caja = cont.querySelector('.g4-fotos'), cap = cont.querySelector('.g4-cap'), dots = cont.querySelector('.g4-dots');
  let actual = 0, timer = null;
  const imgs = datos.map(([n, texto], i) => {
    const img = document.createElement('img');
    img.alt = texto; img.decoding = 'async';
    img.dataset.src = `/cartas/fotos/c4_${String(n).padStart(2, '0')}.jpg`;
    caja.appendChild(img);
    const d = document.createElement('span');
    d.addEventListener('click', () => { ir(i); reiniciar(); });
    dots.appendChild(d);
    return img;
  });
  const cargar = i => { const im = imgs[i % imgs.length]; if (im.dataset.src) { im.src = im.dataset.src; delete im.dataset.src; } };
  function ir(n) {
    actual = (n + datos.length) % datos.length;
    cargar(actual); cargar(actual + 1);
    imgs.forEach((im, i) => im.classList.toggle('activa', i === actual));
    [...dots.children].forEach((d, i) => d.classList.toggle('activo', i === actual));
    cap.textContent = datos[actual][1];
  }
  const reiniciar = () => { clearInterval(timer); timer = setInterval(() => ir(actual + 1), 5200); };
  caja.addEventListener('click', () => { ir(actual + 1); reiniciar(); });
  ir(0);
  // Solo avanza mientras se ve en pantalla
  new IntersectionObserver(([e]) => { clearInterval(timer); if (e.isIntersecting) reiniciar(); }, { threshold: .25 }).observe(cont);
}

// --- Confeti y fuegos artificiales ---
const lienzo = document.getElementById('confeti');
const cx = lienzo.getContext('2d');
let parts = [], animando = false;
const PALETA = ['#ff6d9d', '#ffd166', '#c77dff', '#ff5470', '#7bdff2', '#ffd9a0', '#ffffff'];

function ajustarLienzo() {
  const r = Math.min(window.devicePixelRatio || 1, 2);
  lienzo.width = innerWidth * r; lienzo.height = innerHeight * r;
  cx.setTransform(r, 0, 0, r, 0, 0);
}
addEventListener('resize', ajustarLienzo); ajustarLienzo();

function confeti(x, y, n, fuerza = 1) {
  if (!MOVIMIENTO) return;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - .5) * 2.4;
    const v = (4 + Math.random() * 9) * fuerza;
    parts.push({ t: 'c', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - .5) * .4,
      w: 5 + Math.random() * 6, h: 3 + Math.random() * 4, col: PALETA[(Math.random() * PALETA.length) | 0], vida: 1 });
  }
  animar();
}
function lluvia(ms) {
  if (!MOVIMIENTO) return;
  const fin = Date.now() + ms;
  const paso = () => {
    for (let i = 0; i < 3; i++) parts.push({ t: 'c', x: Math.random() * innerWidth, y: -10, vx: (Math.random() - .5) * 2, vy: 1.5 + Math.random() * 2.5,
      r: Math.random() * 6, vr: (Math.random() - .5) * .3, w: 5 + Math.random() * 5, h: 3 + Math.random() * 4, col: PALETA[(Math.random() * PALETA.length) | 0], vida: 1, flota: true });
    animar();
    if (Date.now() < fin) setTimeout(paso, 60);
  };
  paso();
}
function fuego(x, y) {
  if (!MOVIMIENTO) return;
  const col = PALETA[(Math.random() * 6) | 0];
  for (let i = 0; i < 46; i++) {
    const a = (Math.PI * 2 * i) / 46, v = 2 + Math.random() * 4.5;
    parts.push({ t: 'f', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, col, vida: 1 });
  }
  animar();
}
function animar() {
  if (animando) return;
  animando = true;
  const cuadro = () => {
    cx.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter(p => p.vida > 0 && p.y < innerHeight + 30);
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy;
      if (p.t === 'c') {
        p.vy += p.flota ? .02 : .22; p.vx *= .985; p.r += p.vr;
        if (!p.flota) p.vida -= .0035;
        cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.col; cx.globalAlpha = Math.min(1, p.vida * 2);
        cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); cx.restore();
      } else {
        p.vy += .05; p.vx *= .985; p.vy *= .985; p.vida -= .016;
        cx.globalAlpha = Math.max(0, p.vida); cx.fillStyle = p.col; cx.shadowColor = p.col; cx.shadowBlur = 8;
        cx.beginPath(); cx.arc(p.x, p.y, 2.2, 0, 7); cx.fill(); cx.shadowBlur = 0;
      }
    }
    cx.globalAlpha = 1;
    if (parts.length) requestAnimationFrame(cuadro);
    else { animando = false; cx.clearRect(0, 0, innerWidth, innerHeight); }
  };
  requestAnimationFrame(cuadro);
}

// --- Velas ---
function configurarVelas() {
  const btn = document.getElementById('btnDeseo'), pastel = document.querySelector('.pastel'), msg = document.getElementById('deseoMsg');
  btn.addEventListener('click', () => {
    const apagadas = pastel.classList.toggle('apagadas');
    if (!apagadas) { btn.textContent = '🎂 pide un deseo y sopla las velas'; msg.innerHTML = '&nbsp;'; return; }
    btn.textContent = '🕯️ volver a encenderlas';
    msg.textContent = 'Que todos tus deseos se cumplan, mi amor 💫';
    const r = pastel.getBoundingClientRect();
    confeti(r.left + r.width / 2, r.top + r.height * .3, 140, 1.15);
    [0, 350, 700, 1050, 1400].forEach((ms, i) =>
      setTimeout(() => fuego(innerWidth * (.15 + Math.random() * .7), innerHeight * (.12 + Math.random() * .3)), ms));
    setTimeout(() => confeti(innerWidth * .1, innerHeight, 70), 500);
    setTimeout(() => confeti(innerWidth * .9, innerHeight, 70), 700);
  });
}

// --- Entrada de la carta ---
let carta4Lista = false;
function crearCarta4() {
  const carta = document.getElementById('carta4');
  if (!carta4Lista) {
    carta4Lista = true;
    carta.querySelectorAll('.g4').forEach(crearGaleria4);
    configurarVelas();
    const aparecer = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('vis'); aparecer.unobserve(e.target); }
    }), { threshold: .2 });
    carta.querySelectorAll('.carta-texto > *, .c4-corazon').forEach(n => aparecer.observe(n));
  }
  setTimeout(() => { lluvia(3500); confeti(innerWidth / 2, innerHeight * .7, 90); }, 500);
}

// ===== CARTA 4 — CADENA Y CANDADO DE CORAZÓN (la hora la decide el servidor) =====
const NS = 'http://www.w3.org/2000/svg';
const c4 = { abre: 0, desfase: 0, timer: null, bloqueada: false, cargando: false };

function dibujarCandado() {
  const svg = document.getElementById('c4CandadoSvg');
  if (svg.childElementCount) return;
  const e = (tag, attrs, padre = svg) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); padre.appendChild(n); return n; };
  const defs = e('defs', {});
  const g1 = e('linearGradient', { id: 'gOro', x1: 0, y1: 0, x2: 1, y2: 1 }, defs);
  [['0', '#fff1c9'], ['.5', '#c9a35a'], ['1', '#8a6a2c']].forEach(([o, c]) => e('stop', { offset: o, 'stop-color': c }, g1));
  const g2 = e('linearGradient', { id: 'gCor', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  [['0', '#ff8fb1'], ['1', '#b8365f']].forEach(([o, c]) => e('stop', { offset: o, 'stop-color': c }, g2));
  // dos cadenas cruzadas
  [[-30, 10, 330, 125, 'cad-a'], [630, 20, 270, 125, 'cad-b'], [-30, 215, 330, 118, 'cad-c'], [630, 212, 270, 118, 'cad-d']].forEach(([x1, y1, x2, y2, cls]) => {
    const cad = e('g', { class: 'cadena ' + cls });
    const largo = Math.hypot(x2 - x1, y2 - y1), n = Math.round(largo / 17);
    const ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
    for (let i = 0; i <= n; i++) {
      const x = x1 + (x2 - x1) * i / n, y = y1 + (y2 - y1) * i / n;
      const l = e('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${ang.toFixed(1)})` }, cad);
      if (i % 2) e('rect', { x: -7, y: -5, width: 14, height: 10, rx: 5, fill: '#6b4f1e', stroke: '#c9a35a', 'stroke-width': 1.5 }, l);
      else e('rect', { x: -11, y: -7, width: 22, height: 14, rx: 7, fill: 'none', stroke: 'url(#gOro)', 'stroke-width': 4 }, l);
    }
  });
  // candado: grillete + corazón
  const cand = e('g', { class: 'candado', transform: 'translate(300 120)' });
  const gr = e('g', { class: 'grillete' }, cand);
  e('path', { d: 'M-20 -10 V-34 a20 20 0 0 1 40 0 V-10', fill: 'none', stroke: 'url(#gOro)', 'stroke-width': 8, 'stroke-linecap': 'round' }, gr);
  const cuerpo = e('g', { class: 'cuerpo-candado' }, cand);
  e('path', { d: 'M0 46 C-40 18, -58 -6, -42 -24 C-28 -38, -6 -32, 0 -14 C6 -32, 28 -38, 42 -24 C58 -6, 40 18, 0 46 Z', fill: 'url(#gCor)', stroke: 'url(#gOro)', 'stroke-width': 4 }, cuerpo);
  e('path', { d: 'M-30 -20 C-22 -28, -12 -26, -10 -18', fill: 'none', stroke: 'rgba(255,255,255,.55)', 'stroke-width': 3, 'stroke-linecap': 'round' }, cuerpo);
  e('circle', { cx: 0, cy: 4, r: 6, fill: '#3a0a1b' }, cuerpo);
  e('rect', { x: -2.5, y: 6, width: 5, height: 13, rx: 2, fill: '#3a0a1b' }, cuerpo);
}

function formatoCuenta(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  const dos = n => String(n).padStart(2, '0');
  return (d ? d + ' d ' : '') + dos(h) + ':' + dos(m) + ':' + dos(x);
}

function ponerCandado() {
  const carta = document.getElementById('carta4');
  dibujarCandado();
  c4.bloqueada = true;
  carta.classList.add('bloqueada');
  carta.classList.remove('desbloqueada');
  document.getElementById('c4Candado').hidden = false;
  const cuenta = document.getElementById('c4Cuenta'), abrir = carta.querySelector('.carta-abrir');
  cuenta.hidden = false; abrir.textContent = 'cerrada con candado 💗';
  clearInterval(c4.timer);
  const pulso = () => {
    const falta = c4.abre - (Date.now() + c4.desfase);
    if (falta <= 0) { clearInterval(c4.timer); return desbloquear(); }
    cuenta.textContent = '🔒 se abre en ' + formatoCuenta(falta);
  };
  pulso(); c4.timer = setInterval(pulso, 1000);
}

function desbloquear() {
  const carta = document.getElementById('carta4');
  c4.bloqueada = false;
  document.getElementById('c4Cuenta').textContent = '💖 ¡ya es la hora!';
  carta.classList.add('desbloqueada');
  confeti(innerWidth / 2, innerHeight * .6, 80);
  setTimeout(() => {
    carta.classList.remove('bloqueada', 'desbloqueada');
    document.getElementById('c4Candado').hidden = true;
    document.getElementById('c4Cuenta').hidden = true;
    carta.querySelector('.carta-abrir').textContent = 'tocar para abrir';
  }, 2600);
}

async function estadoCarta4() {
  try {
    const r = await fetch('/cartas/carta4/estado', { cache: 'no-store', credentials: 'same-origin' });
    if (!r.ok) return null;
    const d = await r.json();
    c4.abre = d.abre; c4.desfase = d.ahora - Date.now();
    return d;
  } catch { return null; }
}

async function clicCarta4(carta) {
  if (carta.classList.contains('abierta')) { carta.classList.remove('abierta'); return; }
  if (c4.cargando) return;
  c4.cargando = true;
  try {
    const d = await estadoCarta4();
    if (d && !d.abierta) {
      if (!c4.bloqueada) ponerCandado();
      carta.classList.remove('sacudir'); void carta.offsetWidth; carta.classList.add('sacudir');
      if (navigator.vibrate) navigator.vibrate(60);
      return;
    }
    const cont = document.getElementById('c4Contenido');
    if (!cont.childElementCount) {
      const r = await fetch('/cartas/carta4/contenido', { cache: 'no-store', credentials: 'same-origin' });
      if (!r.ok) return;
      cont.innerHTML = await r.text();
    }
    carta.classList.add('abierta');
    crearCarta4();
    setTimeout(() => carta.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
  } finally { c4.cargando = false; }
}

// Al cargar la página: si todavía no es la hora, la carta ya aparece encadenada
document.getElementById('sobreOverlay').addEventListener('click', () => {
  estadoCarta4().then(d => { if (d && !d.abierta) ponerCandado(); });
}, { once: true });
