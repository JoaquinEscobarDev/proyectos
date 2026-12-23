const $ = id => document.getElementById(id);
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const TEXTOS = {
  metas: {
    placeholder: 'Escribe una meta…',
    consejo: 'Puedes pegar varias líneas y se agregan todas juntas.',
    vacio: ['🎯', 'Todavía no hay metas', 'Escriban la primera y vayan sumando.']
  },
  pendientes: {
    placeholder: 'Algo que hay que hacer…',
    consejo: 'Puedes pegar varias líneas y poner una fecha si es para un día en particular.',
    vacio: ['✅', 'Nada pendiente por ahora', 'Aquí quedan los recordatorios de lo que hay que hacer.']
  },
  compras: {
    placeholder: 'Algo que hay que comprar…',
    consejo: 'Puedes pegar la lista completa, una cosa por línea.',
    vacio: ['🛒', 'La lista de compras está vacía', 'Anoten aquí lo que falta para la casita.']
  }
};

let datos = { metas: [], pendientes: [], compras: [] };
let cargado = false;
let tab = ['metas', 'pendientes', 'compras'].includes(localStorage.getItem('metas_tab')) ? localStorage.getItem('metas_tab') : 'metas';
let editando = null; // { lista, id }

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
  if (f === hoy) return ['aviso', 'Hoy'];
  if (f === sumarDias(hoy, 1)) return ['aviso', 'Mañana'];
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
  for (let i = 0; i < 12; i++) {
    const c = el('span', { clase: 'corazon-vuelo', textContent: ['💗', '💖', '✨', '💕'][i % 4], ariaHidden: 'true' });
    c.style.left = `${x}px`; c.style.top = `${y}px`;
    c.style.setProperty('--dx', `${Math.round((Math.random() - .5) * 220)}px`);
    c.style.setProperty('--dy', `${-60 - Math.round(Math.random() * 160)}px`);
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
  pintar();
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

// ===== CABECERA Y PESTAÑAS =====
function pintarCabecera() {
  const logradas = datos.metas.filter(m => m.hecho).length;
  const total = datos.metas.length;
  $('resumen').textContent = total
    ? `${logradas} de ${total} ${total === 1 ? 'meta lograda' : 'metas logradas'}`
    : 'Escriban su primera meta';
  $('progreso').style.width = total ? `${Math.round(logradas / total * 100)}%` : '0';
  for (const lista of Object.keys(TEXTOS)) {
    const faltan = datos[lista].filter(x => !x.hecho).length;
    $(`cuenta-${lista}`).textContent = faltan ? `(${faltan})` : '';
  }
}

function elegirTab(nueva) {
  tab = nueva;
  localStorage.setItem('metas_tab', tab);
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  pintarAgregar();
  pintarLista();
}

// ===== AGREGAR =====
function pintarAgregar() {
  const t = TEXTOS[tab];
  const texto = el('textarea', { rows: 1, placeholder: t.placeholder, maxLength: 3000, ariaLabel: t.placeholder, enterKeyHint: 'send' });
  const fecha = tab === 'pendientes' ? el('input', { type: 'date', ariaLabel: 'Fecha (opcional)', min: hoyLocal() }) : null;
  const boton = el('button', { type: 'submit', textContent: '＋', ariaLabel: 'Agregar' });
  const form = el('form', { clase: 'agregar' }, texto, boton,
    fecha && el('label', { clase: 'con-fecha' }, 'Para el día (opcional)', fecha),
    el('p', { clase: 'consejo', textContent: t.consejo }));

  const ajustar = () => { texto.style.height = 'auto'; texto.style.height = `${Math.min(140, texto.scrollHeight)}px`; };
  texto.addEventListener('input', ajustar);
  texto.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const textos = texto.value.split('\n').map(x => x.trim()).filter(Boolean);
    if (!textos.length) return;
    boton.disabled = true;
    const ok = await op({ op: 'agregar', lista: tab, textos, fecha: fecha?.value || null });
    boton.disabled = false;
    if (ok) { texto.value = ''; ajustar(); if (fecha) fecha.value = ''; texto.focus(); }
  });
  $('agregar').replaceChildren(form);
}

// ===== LISTAS =====
function vacio(lista) {
  const [emoji, titulo, detalle] = TEXTOS[lista].vacio;
  return el('div', { clase: 'vacio' }, el('b', { textContent: emoji }), titulo, el('br'), detalle);
}

function fila(lista, item) {
  const chips = [];
  if (lista === 'metas' && item.hecho && item.hechoEn) chips.push(el('span', { clase: 'chip ok', textContent: `Lograda el ${completa(item.hechoEn)}` }));
  if (lista === 'pendientes' && item.fecha) {
    const [clase, texto] = item.hecho ? ['neutro', `Era para el ${corta(item.fecha)}`] : chipFecha(item.fecha);
    chips.push(el('span', { clase: `chip ${clase}`, textContent: texto }));
  }
  const cuerpo = el('button', { type: 'button', clase: 'cuerpo' },
    el('span', { clase: 'texto', textContent: item.texto }),
    chips.length ? el('span', { clase: 'chips' }, ...chips) : null,
    item.comentario ? el('span', { clase: 'coment', textContent: item.comentario }) : null);
  cuerpo.addEventListener('click', () => abrirEditor(lista, item.id));

  const check = el('button', {
    type: 'button', clase: 'check', ariaPressed: String(item.hecho),
    ariaLabel: `${item.hecho ? 'Desmarcar' : 'Marcar'}: ${item.texto}`
  }, el('span', { textContent: '✓' }));
  check.addEventListener('click', async () => {
    if (lista === 'metas') return abrirEditor(lista, item.id, { lograr: !item.hecho });
    await op({ op: 'editar', lista, id: item.id, cambios: { hecho: !item.hecho } });
  });

  const miniatura = item.foto
    ? el('img', { clase: 'miniatura', src: `/metas/foto/${item.id}?v=${item.foto}`, alt: '', loading: 'lazy' })
    : null;
  return el('li', { clase: `item${item.hecho ? ' hecho' : ''}${lista === 'compras' ? ' es-compra' : ''}` }, check, cuerpo, miniatura);
}

function pintarLista() {
  const items = datos[tab];
  const pend = items.filter(x => !x.hecho);
  const hechos = items.filter(x => x.hecho);
  if (tab === 'pendientes') pend.sort((a, b) => (a.fecha || '9999').localeCompare(b.fecha || '9999'));
  if (tab === 'metas') hechos.sort((a, b) => (b.hechoEn || '').localeCompare(a.hechoEn || ''));

  const nodos = [];
  if (!items.length) nodos.push(vacio(tab));
  if (pend.length) nodos.push(el('ul', { clase: 'lista' }, ...pend.map(i => fila(tab, i))));
  if (hechos.length) {
    const titulo = { metas: 'Logradas ✨', pendientes: 'Hechos', compras: 'Comprado' }[tab];
    nodos.push(el('div', { clase: 'titulo-seccion' }, titulo,
      tab === 'compras' ? el('button', { type: 'button', textContent: 'Limpiar comprados', onclick: () => op({ op: 'limpiar', lista: 'compras' }) }) : null));
    nodos.push(el('ul', { clase: 'lista' }, ...hechos.map(i => fila(tab, i))));
  }
  if (items.length && !pend.length && tab !== 'compras') nodos.unshift(el('div', { clase: 'vacio' }, el('b', { textContent: '🎉' }), tab === 'metas' ? '¡Lograron todas las metas!' : '¡Todo hecho!'));
  $('lista').replaceChildren(...nodos);
}

function pintar() {
  pintarCabecera();
  pintarLista();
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

function abrirEditor(lista, id, { lograr = false } = {}) {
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
    if (await op({ op: 'editar', lista, id, cambios })) {
      cerrarEditor();
      if (lista === 'metas' && eraPendiente && cambios.hecho) celebrar($('resumen'));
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
dialogo.addEventListener('close', () => { editando = null; $('editorCuerpo').replaceChildren(); });

// ===== ARRANQUE =====
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => elegirTab(b.dataset.tab)));
document.addEventListener('visibilitychange', () => { if (!document.hidden && !editando) cargar(); });
// Los dos pueden estar usándola a la vez: se refresca sola de a ratos
setInterval(() => { if (!document.hidden && !editando) cargar(); }, 30000);
elegirTab(tab);
cargar();
