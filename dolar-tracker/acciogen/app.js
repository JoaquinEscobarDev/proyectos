/* ============================================================
   Prototipo CLM — Acciogen®
   Reproduce el cableado del prototipo de Figma (archivo AV, 1440 x 1080).
   Los IDs son los de los frames de Figma ("391:3" -> "391-3").
   Zonas: [x, y, ancho, alto, acción] en px del frame original.
     acción  "p:ID"  ir a pantalla      "o:ID"  abrir overlay
             "x"     cerrar overlay     "t"     abrir/cerrar referencias
   ============================================================ */

// Orden lineal de las pantallas (teclado / deslizar)
const FLOW = ['470:699', '391:3', '398:501', '421:98', '436:1108', '448:1547',
              '449:1904', '453:2422', '454:2744', '455:3028', '498:1760', '499:1891'];

// Menú superior + logo (igual en todas las pantallas con menú)
const NAV = [
  [110, 33, 179, 58, 'p:470:699'],    // Logo -> Inicio
  [298, 38, 190, 47, 'p:391:3'],      // Generalidades
  [497, 38, 257, 47, 'p:421:98'],     // Perfiles de pacientes
  [763, 38, 149, 47, 'p:436:1108'],   // Acciogen®
  [921, 38, 122, 47, 'p:448:1547'],   // Eficacia
  [1052, 38, 149, 47, 'p:454:2744'],  // Seguridad
  [1210, 38, 179, 47, 'p:455:3028'],  // Conclusiones
];
const PREV = (to) => [101, 986, 65, 56, 'p:' + to];
const NEXT = (to) => [179, 986, 65, 56, 'p:' + to];

const PAGES = {
  '470:699': { nav: true, hs: [[120, 351, 339, 90, 'p:391:3']] },                          // Inicio ("Iniciar")
  '391:3':   { nav: true, hs: [PREV('470:699'), NEXT('398:501')] },                        // Mecanismo
  '398:501': { nav: true, hs: [PREV('391:3'), NEXT('421:98'),                              // ¿Por qué tratar…?
               [446, 774, 290, 56, 'o:403:638'], [770, 774, 285, 56, 'o:421:2']] },        //   fiebre / dolor
  '421:98':  { nav: true, hs: [PREV('398:501'), NEXT('436:1108'),                          // Perfiles de pacientes
               [1069, 252, 92, 96, 'o:426:451'],                                           //   Rebeca
               [1069, 488, 92, 96, 'o:436:682'],                                           //   Mateo
               [1069, 732, 92, 96, 'o:436:748']] },                                        //   Carlos
  '436:1108': { nav: true, hs: [PREV('421:98'), NEXT('448:1547'),                          // Acciogen®
               [375, 845, 208, 60, 'o:436:1310'],                                          //   Ver dosis (suspensión)
               [982, 853, 208, 60, 'o:440:1477']] },                                       //   Ver dosis (tabletas)
  '448:1547': { nav: true, hs: [PREV('436:1108'), NEXT('449:1904')] },                     // Eficacia: pediatría
  '449:1904': { nav: true, sheet: true, hs: [PREV('448:1547'), NEXT('453:2422'),           // Eficacia: NNT
               [696, 919, 110, 55, 't']] },                                                //   botón NNT
  '453:2422': { nav: true, hs: [PREV('449:1904'), NEXT('454:2744')] },                     // Eficacia: IRA
  '454:2744': { nav: true, hs: [PREV('453:2422'), NEXT('455:3028')] },                     // Seguridad
  '455:3028': { nav: true, hs: [PREV('454:2744'), NEXT('498:1760'),                        // Conclusiones
               [319, 888, 198, 60, 'o:436:1310'],                                          //   Suspensión
               [974, 852, 170, 60, 'o:440:1477']] },                                       //   Tabletas
  '498:1760': { nav: true, hs: [PREV('455:3028'), NEXT('499:1891')] },                     // Referencias
  '499:1891': { nav: true, hs: [PREV('498:1760')] },                                       // Cierre
};

const OVERLAYS = {
  '403:638':  { hs: [[1128, 226, 65, 56, 'x']] },                                          // ¿Por qué tratar la fiebre?
  '421:2':    { hs: [[1128, 226, 65, 56, 'x']] },                                          // ¿Por qué tratar el dolor?
  '426:451':  { hs: [[1296, 129, 65, 56, 'x'], [1170, 823, 92, 96, 'o:436:814']] },        // Paciente: Rebeca (-> ficha suspensión)
  '436:682':  { hs: [[1296, 85, 65, 56, 'x']] },                                           // Paciente: Mateo
  '436:748':  { hs: [[1296, 129, 65, 56, 'x']] },                                          // Paciente: Carlos
  '436:814':  { hs: [[1296, 129, 65, 56, 'x'],                                             // Ficha Acciogen® suspensión
               [406, 807, 646, 97, 'o:436:1310'], [744, 746, 292, 69, 'o:436:1310']] },    //   sabor -> dosis niños
  '436:1310': { hs: [[1223, 226, 65, 56, 'x']] },                                          // Dosis: niños > 2 años
  '440:1477': { hs: [[1118, 269, 65, 56, 'x']] },                                          // Dosis: adultos y niños > 12 años
};

const stage = document.getElementById('stage');
const file = id => id.replace(':', '-');
const px = (v, total) => (v / total * 100).toFixed(3) + '%';

function addHs(parent, [x, y, w, h, act]) {
  const el = document.createElement('div');
  el.className = 'hs';
  el.style.left = px(x, 1440); el.style.top = px(y, 1080);
  el.style.width = px(w, 1440); el.style.height = px(h, 1080);
  el.dataset.to = act;
  el.addEventListener('click', e => { e.stopPropagation(); run(act); });
  parent.appendChild(el);
}

// Pantallas
Object.entries(PAGES).forEach(([id, cfg]) => {
  const s = document.createElement('section');
  s.className = 'layer page'; s.id = 'p' + file(id);
  s.innerHTML = `<img src="assets/${file(id)}.jpg" alt="" draggable="false" />`;
  if (cfg.nav) NAV.forEach(h => addHs(s, h));
  cfg.hs.forEach(h => addHs(s, h));
  if (cfg.sheet) {
    const sh = document.createElement('div');
    sh.className = 'sheet'; sh.id = 'sheet';
    sh.innerHTML = '<img src="assets/refs.webp" alt="Referencias y abreviaturas" />';
    sh.addEventListener('click', () => sh.classList.remove('open'));
    s.appendChild(sh);
  }
  stage.appendChild(s);
});

// Overlays (se crean al abrirlos; se apilan como en Figma)
const stack = [];
let currentPage = null;

function openOverlay(id) {
  if (!OVERLAYS[id] || stack.some(o => o.id === id)) return;
  const el = document.createElement('div');
  el.className = 'layer overlay';
  el.innerHTML = `<div class="dim"></div><img src="assets/${file(id)}.webp" alt="" draggable="false" />`;
  OVERLAYS[id].hs.forEach(h => addHs(el, h));
  stage.appendChild(el);
  stack.push({ id, el });
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
}
function closeOverlay() {
  const top = stack.pop();
  if (!top) return;
  top.el.classList.remove('in');
  setTimeout(() => top.el.remove(), 230);
}
function clearOverlays() { while (stack.length) closeOverlay(); }

function showPage(id) {
  if (!PAGES[id]) return;
  clearOverlays();
  document.querySelectorAll('.page.active').forEach(el => {
    el.classList.remove('active');
    el.querySelectorAll('.sheet.open').forEach(x => x.classList.remove('open'));
  });
  document.getElementById('p' + file(id)).classList.add('active');
  currentPage = id;
  if (location.hash !== '#' + file(id)) history.replaceState(null, '', '#' + file(id));
}

function run(act) {
  if (act === 'x') closeOverlay();
  else if (act === 't') document.getElementById('sheet').classList.toggle('open');
  else if (act.startsWith('p:')) showPage(act.slice(2));
  else if (act.startsWith('o:')) openOverlay(act.slice(2));
}
function step(d) {
  if (stack.length) return;
  const i = FLOW.indexOf(currentPage);
  if (i >= 0 && FLOW[i + d]) showPage(FLOW[i + d]);
}

addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'Escape') closeOverlay();
  else if (e.key.toLowerCase() === 'h') document.body.classList.toggle('debug');
});
let x0 = null;
stage.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
stage.addEventListener('touchend', e => {
  if (x0 === null) return;
  const dx = e.changedTouches[0].clientX - x0;
  if (Math.abs(dx) > 70) step(dx < 0 ? 1 : -1);
  x0 = null;
});

const start = location.hash.slice(1).replace('-', ':');
showPage(PAGES[start] ? start : '470:699');
