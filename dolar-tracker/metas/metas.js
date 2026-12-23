const $ = id => document.getElementById(id);
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const LISTAS = ['metas', 'pendientes', 'compras'];

const TEXTOS = {
  metas: { placeholder: 'Escribe una meta…', ayuda: 'Toca una tarjeta para editarla. Mantén presionada y arrástrala a «Logradas» cuando la cumplan.' },
  pendientes: { placeholder: 'Algo que hay que hacer…', ayuda: 'Mantén presionada una tarjeta para reordenarla o arrastrarla a «Hechos».' },
  compras: { placeholder: 'Algo que hay que comprar…', ayuda: 'Mantén presionada una tarjeta para reordenarla o arrastrarla a «Comprado».' }
};

let datos = { metas: [], pendientes: [], compras: [] };
let cargado = false;
let arrastrando = false;
let pendienteDeRepintar = false;
let tab = LISTAS.includes(localStorage.getItem('metas_tab')) ? localStorage.getItem('metas_tab') : 'metas';
let editando = null; // { lista, id }
const vistos = new Set(); // tarjetas que ya se animaron al aparecer

// Crea elementos con textContent: lo escrito nunca se interpreta como HTML
function el(etiqueta, props = {}, ...hijos) {
  const { clase, ...resto } = props;
  const nodo = Object.assign(document.createElement(etiqueta), resto);
  if (clase) nodo.className = clase;
  nodo.append(...hijos.filter(h => h !== null && h !== undefined && h !== false));
  return nodo;
}

// ===== FECHAS =====
const hoyLocal = () => new Date().toLocaleDateString('en-CA');
const sumarDias = (f, n) => new Date(Date.parse(`${f}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const corta = f => `${Number(f.slice(8))} ${MESES[Number(f.slice(5, 7)) - 1]}`;
const completa = f => `${corta(f)} ${f.slice(0, 4)}`;

function chipFecha(f) {
  const hoy = hoyLocal();
  if (f < hoy) return ['mal', `Venció el ${corta(f)}`];
  if (f === hoy) return ['', 'Hoy'];
  if (f === sumarDias(hoy, 1)) return ['', 'Mañana'];
  return ['neutro', `Para el ${corta(f)}`];
}

// ===== AVISOS =====
let temporizadorAviso;
function aviso(texto) {
  const a = $('aviso');
  a.textContent = texto;
  a.hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { a.hidden = true; }, 4000);
}

function celebrar(desde) {
  const caja = desde.getBoundingClientRect();
  const x = caja.left + caja.width / 2, y = caja.top + caja.height / 2;
  for (let i = 0; i < 14; i++) {
    const c = el('span', { clase: 'chispa', textContent: ['💗', '✨', '💠', '💫'][i % 4], ariaHidden: 'true' });
    c.style.left = `${x}px`; c.style.top = `${y}px`;
    c.style.setProperty('--dx', `${Math.round((Math.random() - .5) * 260)}px`);
    c.style.setProperty('--dy', `${-60 - Math.round(Math.random() * 180)}px`);
    document.body.append(c);
    setTimeout(() => c.remove(), 1400);
  }
}

// ===== RED =====
async function llamar(url, opciones) {
  try {
    const res = await fetch(url, opciones);
    if (res.status === 401) { location.reload(); return null; } // sesión vencida: vuelve a pedir la clave
    const cuerpo = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(cuerpo.error || 'No se pudo guardar. Inténtalo de nuevo.');
    return cuerpo;
  } catch (e) {
    aviso(e instanceof TypeError ? 'Sin conexión. Inténtalo de nuevo.' : e.message);
    return null;
  }
}

function recibir(nuevo) {
  if (!nuevo) return false;
  datos = nuevo;
  cargado = true;
  if (arrastrando) pendienteDeRepintar = true; // no tocar la pantalla en medio de un arrastre
  else pintar();
  if (editando) pintarFoto();
  return true;
}

const op = cuerpo => llamar('/metas/api/op', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo)
}).then(recibir);

async function cargar() {
  const nuevo = await llamar('/metas/api/datos');
  if (nuevo) recibir(nuevo);
  else if (!cargado) $('resumen').textContent = 'No se pudo cargar. Revisa la conexión y vuelve a abrir la página.';
}

// ===== CABECERA =====
function pintarCabecera() {
  const logradas = datos.metas.filter(m => m.hecho).length;
  const total = datos.metas.length;
  const pct = total ? Math.round(logradas / total * 100) : 0;
  $('resumen').textContent = total
    ? `${logradas} de ${total} ${total === 1 ? 'meta lograda' : 'metas logradas'}`
    : 'Escriban su primera meta';
  $('anilloBarra').style.strokeDashoffset = String(100 - pct);
  $('anilloNumero').textContent = `${pct}%`;
  for (const lista of LISTAS) {
    const faltan = datos[lista].filter(x => !x.hecho).length;
    $(`cuenta-${lista}`).textContent = faltan ? `(${faltan})` : '';
    $(`n-${lista}-0`).textContent = faltan || '';
    $(`n-${lista}-1`).textContent = datos[lista].length - faltan || '';
  }
}

// ===== PESTAÑAS (celular) =====
function moverIndicador() {
  const activo = document.querySelector('.tabs button[aria-selected="true"]');
  const ind = document.querySelector('.tab-indicador');
  if (!activo || !ind || !activo.offsetWidth) return;
  ind.style.width = `${activo.offsetWidth}px`;
  ind.style.transform = `translateX(${activo.offsetLeft}px)`;
}

function elegirTab(nueva) {
  tab = nueva;
  localStorage.setItem('metas_tab', tab);
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  $('tablero').dataset.tab = tab;
  $('ayuda').textContent = TEXTOS[tab].ayuda;
  moverIndicador();
}

// ===== AGREGAR =====
function crearAgregar(lista) {
  const t = TEXTOS[lista];
  const texto = el('textarea', { rows: 1, placeholder: t.placeholder, maxLength: 3000, ariaLabel: t.placeholder, enterKeyHint: 'send' });
  const fecha = lista === 'pendientes' ? el('input', { type: 'date', ariaLabel: 'Fecha (opcional)', min: hoyLocal() }) : null;
  const boton = el('button', { type: 'submit', textContent: '＋', ariaLabel: 'Agregar' });
  const form = el('form', { clase: 'agregar' }, texto, boton, fecha && el('label', { clase: 'con-fecha' }, 'Para el día (opcional)', fecha));

  const ajustar = () => { texto.style.height = 'auto'; texto.style.height = `${Math.min(130, texto.scrollHeight)}px`; };
  texto.addEventListener('input', ajustar);
  // Enter envía; Shift+Enter hace salto de línea. Pegar varias líneas agrega varios elementos.
  texto.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const textos = texto.value.split('\n').map(x => x.trim()).filter(Boolean);
    if (!textos.length) return;
    boton.disabled = true;
    const ok = await op({ op: 'agregar', lista, textos, fecha: fecha?.value || null });
    boton.disabled = false;
    if (ok) { texto.value = ''; ajustar(); if (fecha) fecha.value = ''; texto.focus(); }
  });
  return form;
}

// ===== TARJETAS =====
function tarjeta(lista, item, indice) {
  const chips = [];
  if (lista === 'metas' && item.hecho && item.hechoEn) chips.push(el('span', { clase: 'chip ok', textContent: `Lograda el ${completa(item.hechoEn)}` }));
  if (lista === 'pendientes' && item.fecha) {
    const [clase, texto] = item.hecho ? ['neutro', `Era para el ${corta(item.fecha)}`] : chipFecha(item.fecha);
    chips.push(el('span', { clase: `chip ${clase}`, textContent: texto }));
  }

  const check = el('button', {
    type: 'button', clase: 'check', ariaPressed: String(item.hecho),
    ariaLabel: `${item.hecho ? 'Desmarcar' : 'Marcar'}: ${item.texto}`
  }, el('span', { textContent: '✓' }));
  check.addEventListener('click', async e => {
    e.stopPropagation();
    if (lista === 'metas' && !item.hecho) return abrirEditor(lista, item.id, { lograr: true });
    await op({ op: 'editar', lista, id: item.id, cambios: { hecho: !item.hecho } });
  });

  const cuerpo = el('button', { type: 'button', clase: 't-cuerpo' },
    el('span', { clase: 't-texto', textContent: item.texto }),
    chips.length ? el('span', { clase: 'chips' }, ...chips) : null,
    item.comentario ? el('span', { clase: 't-coment', textContent: item.comentario }) : null);
  cuerpo.addEventListener('click', () => abrirEditor(lista, item.id));

  const foto = item.foto ? el('img', { clase: 't-foto', src: `/metas/foto/${item.id}?v=${item.foto}`, alt: '', loading: 'lazy', draggable: false }) : null;
  const nueva = !vistos.has(item.id);
  vistos.add(item.id);
  const li = el('div', { clase: `tarjeta${item.hecho ? ' hecho' : ''}${lista === 'compras' ? ' es-compra' : ''}${nueva ? ' nueva' : ''}` },
    el('div', { clase: 't-fila' }, check, el('span', { clase: 'agarre', ariaHidden: 'true', textContent: '⋮⋮' })),
    cuerpo, foto);
  li.dataset.id = item.id;
  li.style.setProperty('--i', String(Math.min(indice, 8)));
  return li;
}

function pintarZonas() {
  for (const zona of document.querySelectorAll('.zona')) {
    const { lista, hecho } = zona.dataset;
    const items = datos[lista].filter(x => x.hecho === (hecho === '1'));
    zona.replaceChildren(...items.map((it, i) => tarjeta(lista, it, i)));
  }
}

function pintar() {
  pendienteDeRepintar = false;
  pintarCabecera();
  pintarZonas();
}

// ===== ARRASTRAR Y SOLTAR =====
async function alSoltar(evt) {
  arrastrando = false;
  document.body.classList.remove('arrastrando');
  const id = evt.item.dataset.id;
  const lista = evt.to.dataset.lista;
  const haciaHecho = evt.to.dataset.hecho === '1';
  const ids = [...evt.to.children].map(c => c.dataset.id).filter(Boolean);
  const cambioZona = evt.from !== evt.to;
  if (!cambioZona && evt.oldIndex === evt.newIndex) { if (pendienteDeRepintar) pintar(); return; }

  if (cambioZona) {
    // Una meta que pasa a «Logradas» necesita su fecha: se abre el panel y recién ahí se guarda
    if (lista === 'metas' && haciaHecho) return abrirEditor(lista, id, { lograr: true, orden: ids });
    if (!(await op({ op: 'editar', lista, id, cambios: { hecho: haciaHecho } }))) return pintar();
  }
  if (!(await op({ op: 'orden', lista, ids }))) pintar();
}

function activarArrastre() {
  if (typeof Sortable === 'undefined') return; // sin la librería sigue funcionando todo, menos arrastrar
  for (const zona of document.querySelectorAll('.zona')) {
    Sortable.create(zona, {
      group: zona.dataset.lista,
      animation: 220,
      easing: 'cubic-bezier(.22, .9, .3, 1)',
      ghostClass: 'fantasma',
      chosenClass: 'elegida',
      dragClass: 'arrastrada',
      draggable: '.tarjeta',
      filter: '.check',
      preventOnFilter: false,
      delay: 170, delayOnTouchOnly: true, touchStartThreshold: 8, // en el celular, mantener presionado: así se puede seguir haciendo scroll
      emptyInsertThreshold: 24,
      onStart: () => { arrastrando = true; document.body.classList.add('arrastrando'); if (navigator.vibrate) navigator.vibrate(12); },
      onEnd: alSoltar
    });
  }
}

// ===== EDITOR =====
const dialogo = $('editor');
const buscar = (lista, id) => datos[lista].find(x => x.id === id);

// Reduce la foto en el navegador: así sube rápido y no llena el servidor
async function reducir(archivo) {
  let imagen;
  try { imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' }); }
  catch { imagen = await createImageBitmap(archivo); }
  const escala = Math.min(1, 1280 / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close?.();
  return new Promise((ok, mal) => lienzo.toBlob(b => (b ? ok(b) : mal(new Error('x'))), 'image/jpeg', 0.82));
}

function pintarFoto() {
  const caja = $('fotoCaja');
  if (!caja || !editando) return;
  const item = buscar(editando.lista, editando.id);
  if (!item) return;
  const entrada = el('input', { type: 'file', accept: 'image/*', hidden: true });
  const elegir = () => entrada.click();
  entrada.addEventListener('change', async () => {
    const archivo = entrada.files[0];
    if (!archivo) return;
    caja.querySelectorAll('button').forEach(b => { b.disabled = true; });
    aviso('Subiendo la foto…');
    try {
      const jpeg = await reducir(archivo);
      const ok = await llamar(`/metas/api/foto/${item.id}`, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: jpeg }).then(recibir);
      if (ok) $('aviso').hidden = true;
    } catch {
      aviso('No se pudo leer esa foto. Prueba con otra.');
    }
    pintarFoto();
  });
  const quitar = async () => { await llamar(`/metas/api/foto/${item.id}`, { method: 'DELETE' }).then(recibir); pintarFoto(); };
  caja.replaceChildren(
    el('span', { textContent: 'Foto' }),
    item.foto ? el('img', { clase: 'foto-vista', src: `/metas/foto/${item.id}?v=${item.foto}`, alt: 'Foto de la meta' }) : null,
    item.foto
      ? el('div', { clase: 'foto-botones' },
        el('button', { type: 'button', clase: 'boton', textContent: 'Cambiar foto', onclick: elegir }),
        el('button', { type: 'button', clase: 'boton peligro', textContent: 'Quitar', onclick: quitar }))
      : el('button', { type: 'button', clase: 'boton punteado', textContent: '📷 Agregar una foto', onclick: elegir }),
    entrada);
}

function abrirEditor(lista, id, { lograr = false, orden = null } = {}) {
  const item = buscar(lista, id);
  if (!item) return;
  editando = { lista, id };
  $('editorTitulo').textContent = { metas: 'Meta', pendientes: 'Por hacer', compras: 'Compra' }[lista];

  const texto = el('input', { type: 'text', value: item.texto, maxLength: 300, ariaLabel: 'Texto' });
  const campo = (nombre, control) => el('label', { clase: 'campo' }, el('span', { textContent: nombre }), control);
  const partes = [campo('Texto', texto)];
  let lograda, fechaLogro, fechaLimite, comentario;

  if (lista === 'metas') {
    lograda = el('input', { type: 'checkbox', checked: lograr ? true : item.hecho });
    fechaLogro = el('input', { type: 'date', value: item.hechoEn || hoyLocal(), max: hoyLocal() });
    const cajaFecha = campo('¿Cuándo la lograron?', fechaLogro);
    cajaFecha.hidden = !lograda.checked;
    lograda.addEventListener('change', () => { cajaFecha.hidden = !lograda.checked; });
    comentario = el('textarea', { value: item.comentario, maxLength: 1000, placeholder: 'Cómo fue, qué sintieron…' });
    partes.push(el('label', { clase: 'interruptor' }, '¡Meta lograda! 🎉', lograda), cajaFecha, campo('Comentario', comentario), el('div', { clase: 'foto-caja', id: 'fotoCaja' }));
  } else if (lista === 'pendientes') {
    fechaLimite = el('input', { type: 'date', value: item.fecha || '' });
    comentario = el('textarea', { value: item.comentario, maxLength: 1000, placeholder: 'Detalles, dirección, a qué hora…' });
    lograda = el('input', { type: 'checkbox', checked: item.hecho });
    partes.push(campo('Para el día (opcional)', fechaLimite), campo('Nota', comentario), el('label', { clase: 'interruptor' }, 'Ya está hecho', lograda), el('div', { clase: 'foto-caja', id: 'fotoCaja' }));
  }

  const eliminar = el('button', { type: 'button', clase: 'boton peligro', textContent: 'Eliminar' });
  let confirmando = false;
  eliminar.addEventListener('click', async () => {
    if (!confirmando) { confirmando = true; eliminar.textContent = '¿Seguro? Tócalo otra vez'; return; }
    if (await op({ op: 'borrar', lista, id })) cerrarEditor();
  });
  const guardar = el('button', { type: 'submit', clase: 'boton principal', textContent: 'Guardar' });
  partes.push(el('div', { clase: 'acciones' }, eliminar, guardar));

  const form = el('form', {}, ...partes);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!texto.value.trim()) return aviso('El texto no puede quedar vacío.');
    const cambios = { texto: texto.value };
    if (lista === 'metas') {
      cambios.hecho = lograda.checked;
      cambios.hechoEn = lograda.checked ? (fechaLogro.value || hoyLocal()) : null;
      cambios.comentario = comentario.value;
    } else if (lista === 'pendientes') {
      cambios.fecha = fechaLimite.value || null;
      cambios.comentario = comentario.value;
      cambios.hecho = lograda.checked;
    }
    guardar.disabled = true;
    const eraPendiente = !item.hecho;
    let ok = await op({ op: 'editar', lista, id, cambios });
    if (ok && orden && cambios.hecho) ok = await op({ op: 'orden', lista, ids: orden.filter(x => buscar(lista, x)) });
    if (ok) {
      cerrarEditor();
      if (lista === 'metas' && eraPendiente && cambios.hecho) celebrar(document.querySelector('.anillo'));
    } else {
      guardar.disabled = false;
    }
  });

  $('editorCuerpo').replaceChildren(form);
  if (lista !== 'compras') pintarFoto();
  if (!dialogo.open) dialogo.showModal();
  texto.blur(); // sin esto el teléfono abre el teclado al abrir el panel
}

function cerrarEditor() {
  if (dialogo.open) dialogo.close();
}

$('editorCerrar').addEventListener('click', cerrarEditor);
// El fondo oscuro cuenta como clic sobre el propio <dialog>
dialogo.addEventListener('click', e => { if (e.target === dialogo) cerrarEditor(); });
// Al cerrar sin guardar (por ejemplo tras arrastrar una meta a «Logradas») la tarjeta vuelve a su sitio
dialogo.addEventListener('close', () => { editando = null; $('editorCuerpo').replaceChildren(); pintar(); });

// ===== ARRANQUE =====
document.querySelectorAll('[data-agregar]').forEach(c => c.replaceChildren(crearAgregar(c.dataset.agregar)));
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => elegirTab(b.dataset.tab)));
$('limpiar').addEventListener('click', () => op({ op: 'limpiar', lista: 'compras' }));
window.addEventListener('resize', moverIndicador);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !editando && !arrastrando) cargar(); });
// Los dos pueden estar usándola a la vez: se refresca sola de a ratos
setInterval(() => { if (!document.hidden && !editando && !arrastrando) cargar(); }, 30000);
elegirTab(tab);
activarArrastre();
cargar();
