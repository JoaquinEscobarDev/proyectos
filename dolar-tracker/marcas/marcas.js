const $ = id => document.getElementById(id);
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Eje de las barras: de 8:00 a 23:00
const EJE_INICIO = 8 * 60;
const EJE_FIN = 23 * 60;

let datos = null;
let periodoVista = null; // índice del período dentro de datos.periodos
let diaSel = null;       // fecha del día abierto en el detalle

const aUTC = f => Date.parse(`${f}T00:00:00Z`);
const diaSemana = f => (new Date(aUTC(f)).getUTCDay() + 6) % 7;
const corta = f => `${Number(f.slice(8))} ${MESES[Number(f.slice(5, 7)) - 1]}`;
const larga = f => `${DIAS[diaSemana(f)]} ${corta(f)}`;
const mayuscula = s => s[0].toUpperCase() + s.slice(1);
const minutos = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Crea elementos con textContent: las notas nunca se interpretan como HTML
function el(etiqueta, props = {}, ...hijos) {
  const { clase, ...resto } = props;
  const nodo = Object.assign(document.createElement(etiqueta), resto);
  if (clase) nodo.className = clase;
  nodo.append(...hijos.filter(h => h !== null && h !== undefined));
  return nodo;
}

function horario(turno) {
  if (!turno?.entrada) return null;
  return turno.salida ? `${turno.entrada} a ${turno.salida}` : `Desde las ${turno.entrada}`;
}

// Un día sin horario anotado muestra su motivo (vacaciones, permiso, falta…)
function tituloDia(d, sinDatos) {
  return horario(d.turno) || (d.libre ? d.turno?.nota || 'Libre' : sinDatos);
}

// Cada estado es [clase, texto], o null si no hay nada que decir
function estadoEntrada(d) {
  if (d.faltaEntrada) return ['mal', 'Falta la entrada'];
  if (!d.marca?.entrada) return null;
  if (d.atraso === null) return ['neutro', 'Sin horario'];
  if (d.atraso === 0) return ['ok', 'A tiempo'];
  return [d.supera ? 'mal' : 'aviso', `${d.atraso} min tarde`];
}

function estadoSalida(d) {
  if (d.faltaSalida) return ['mal', 'Falta la salida'];
  if (!d.marca?.salida) return null;
  if (d.difSalida === null) return ['neutro', 'Sin horario'];
  // Salir a la hora o antes está bien: solo se avisa la salida tardía
  return d.difSalida > 0 ? ['aviso', `${d.difSalida} min después`] : ['ok', 'A tiempo'];
}

const etiqueta = e => e && el('span', { clase: `estado ${e[0]}`, textContent: e[1] });

// ===== CABECERA =====
function pintarRevision() {
  const p = $('revisado');
  if (!datos.revisado) {
    p.textContent = 'Todavía no se han revisado tus correos.';
    return;
  }
  const { fecha, hora } = datos.revisado;
  const atrasoDias = (aUTC(datos.hoy) - aUTC(fecha)) / 86400000;
  const cuando = atrasoDias === 0 ? 'hoy' : atrasoDias === 1 ? 'ayer' : `el ${corta(fecha)}`;
  // Hay dos revisiones al día: si pasó más de uno sin ninguna, algo falló
  const viejo = atrasoDias > 1 || (atrasoDias === 1 && datos.hora > '14:00');
  p.classList.toggle('viejo', viejo);
  p.textContent = `Correos revisados ${cuando} a las ${hora}${viejo ? '. Puede faltar información.' : ''}`;
}

// ===== HOY =====
// Recuadros de entrada y salida (los usa "Hoy" y el pop-up de cada día)
function bloqueEntradaSalida(d) {
  const dato = (nombre, hora, e) => el('div', {},
    el('dt', { textContent: nombre }),
    el('dd', { clase: hora ? '' : 'vacio', textContent: hora || 'Sin registro' }),
    e && el('dd', { clase: 'detalle' }, etiqueta(e)));
  return el('dl', { clase: 'datos' },
    dato('Entrada', d.marca?.entrada, estadoEntrada(d)),
    dato('Salida', d.marca?.salida, estadoSalida(d)));
}

function pintarHoy() {
  const d = datos.dias.find(x => x.fecha === datos.hoy);
  const titulo = tituloDia(d, 'Falta tu horario');
  const hijos = [
    el('h2', { id: 'hoyTitulo', textContent: `Hoy, ${larga(d.fecha)}` }),
    el('p', { clase: 'turno', textContent: titulo })
  ];
  if (!d.libre || d.marca) {
    hijos.push(bloqueEntradaSalida(d));
  }
  if (d.turno?.nota && d.turno.nota !== titulo) hijos.push(el('p', { clase: 'nota', textContent: d.turno.nota }));
  if (datos.proximaDevolucion) {
    const f = datos.proximaDevolucion;
    const falta = (aUTC(f) - aUTC(datos.hoy)) / 86400000;
    const cuando = falta === 0 ? 'hoy' : falta === 1 ? `mañana, ${larga(f)}` : `el ${larga(f)}`;
    hijos.push(el('p', { clase: 'devolucion' }, 'Próxima devolución: ', el('b', { textContent: cuando }), '. Sales 3 horas antes.'));
  }
  $('hoy').replaceChildren(...hijos);
}

// ===== SEMANA =====
const posicion = min => Math.min(100, Math.max(0, (min - EJE_INICIO) / (EJE_FIN - EJE_INICIO) * 100));
function tramo(clase, desde, hasta) {
  const i = el('i', { clase });
  i.style.left = `${posicion(desde)}%`;
  i.style.width = `${Math.max(0, posicion(hasta) - posicion(desde))}%`;
  return i;
}

function barra(d) {
  const b = el('div', { clase: 'barra', ariaHidden: 'true' });
  const { turno, marca } = d;
  if (turno?.entrada && turno.salida) b.append(tramo('b-turno', minutos(turno.entrada), minutos(turno.salida)));
  if (d.atraso > 0) {
    b.append(tramo(`b-atraso${d.supera ? ' supera' : ''}`, minutos(turno.entrada), minutos(marca.entrada)));
  }
  if (marca?.entrada || marca?.salida) {
    // Con una sola marca se dibuja un punto en esa hora
    const desde = minutos(marca.entrada || marca.salida);
    b.append(tramo('b-trabajo', desde, minutos(marca.salida || marca.entrada)));
  }
  return b;
}

// Contenido del pop-up de un día
function detalleDia(d) {
  const titulo = tituloDia(d, 'Horario sin anotar');
  const hijos = [
    el('p', { clase: `turno-dia${horario(d.turno) ? '' : ' suave'}` },
      titulo, d.turno?.porConfirmar ? etiqueta(['aviso', 'Por confirmar']) : null)
  ];
  if (!d.libre || d.marca) hijos.push(bloqueEntradaSalida(d));
  if (d.turno?.entrada || d.marca) {
    hijos.push(barra(d), el('p', { clase: 'leyenda', ariaHidden: 'true' },
      el('span', {}, el('i', { clase: 'm-turno' }), 'Turno'),
      el('span', {}, el('i', { clase: 'm-trabajo' }), 'Marcado'),
      el('span', {}, el('i', { clase: 'm-atraso' }), 'Atraso')));
  }
  if (d.devolucion) hijos.push(el('p', { clase: 'nota', textContent: 'Día de devolución: sales 3 horas antes' }));
  for (const nota of [d.turno?.nota, d.marca?.nota]) {
    if (nota && nota !== titulo) hijos.push(el('p', { clase: 'nota', textContent: nota }));
  }
  return hijos;
}

// Estado de un día para el calendario: [clase del punto, texto para lectores de pantalla]
function estadoDia(d) {
  if (d.faltaEntrada || d.faltaSalida) return ['mal', 'falta una marca'];
  if (d.supera) return ['mal', `${d.atraso} min tarde, sobre el margen`];
  if (d.atraso > 0) return ['aviso', `${d.atraso} min tarde`];
  if (d.marca?.entrada || d.marca?.salida) return d.atraso === 0 ? ['ok', 'a tiempo'] : ['neutro', 'con marca'];
  if (d.turno?.entrada) return ['turno', 'turno pendiente'];
  return [null, d.libre ? 'libre' : 'sin horario'];
}

function pintarCalendario() {
  const p = datos.periodos[periodoVista];
  const porFecha = new Map(datos.dias.map(d => [d.fecha, d]));
  const lunes = f => new Date(aUTC(f) - diaSemana(f) * 86400000).toISOString().slice(0, 10);
  const sumar = (f, n) => new Date(aUTC(f) + n * 86400000).toISOString().slice(0, 10);

  const celdas = DIAS.map(n => el('span', { clase: 'cal-dia-nombre', textContent: n.slice(0, 3) }));
  for (let f = lunes(p.desde); f <= sumar(lunes(p.hasta), 6); f = sumar(f, 1)) {
    const d = porFecha.get(f);
    const dentro = f >= p.desde && f <= p.hasta;
    if (!d || !dentro) {
      celdas.push(el('span', { clase: `cal-celda fuera${dentro ? ' sin-datos' : ''}`, textContent: Number(f.slice(8)) }));
      continue;
    }
    const [punto, texto] = estadoDia(d);
    const celda = el('button', {
      type: 'button',
      clase: ['cal-celda', d.libre && !d.marca ? 'libre' : '', f === datos.hoy ? 'es-hoy' : '', f === diaSel ? 'sel' : ''].join(' ').replace(/\s+/g, ' ').trim(),
      ariaLabel: `${larga(f)}, ${texto}`,
      ariaPressed: String(f === diaSel)
    }, el('b', { textContent: Number(f.slice(8)) }), el('i', { clase: punto ? `punto p-${punto}` : 'punto' }));
    celda.addEventListener('click', () => abrirDia(f));
    celdas.push(celda);
  }
  $('calendario').replaceChildren(...celdas);
}

function pintarSemana() {
  const p = datos.periodos[periodoVista];
  const esActual = p.desde <= datos.hoy && datos.hoy <= p.hasta;
  if (!diaSel || diaSel < p.desde || diaSel > p.hasta) diaSel = esActual ? datos.hoy : p.desde;

  $('semanaTitulo').textContent = `${mayuscula(corta(p.desde))} al ${corta(p.hasta)}`;
  $('semanaRango').textContent = esActual ? 'Período del bono (el actual)' : 'Período del bono';
  pintarCalendario();

  $('anterior').disabled = periodoVista === 0;
  $('siguiente').disabled = periodoVista >= datos.periodos.length - 1;
}

// ===== POP-UP DEL DÍA =====
const dialogo = $('diaDialogo');

function pintarDialogo() {
  const d = datos.dias.find(x => x.fecha === diaSel);
  if (!d) return;
  $('dialogoTitulo').textContent = mayuscula(larga(d.fecha));
  $('dialogoSub').textContent = d.semana ? `Semana ${d.semana} del ciclo` : '';
  $('dialogoCuerpo').replaceChildren(...detalleDia(d));
}

function abrirDia(fecha) {
  diaSel = fecha;
  pintarSemana();
  pintarDialogo();
  if (!dialogo.open) dialogo.showModal();
}

$('dialogoCerrar').addEventListener('click', () => dialogo.close());
// El fondo oscuro cuenta como clic sobre el propio <dialog>
dialogo.addEventListener('click', e => { if (e.target === dialogo) dialogo.close(); });
dialogo.addEventListener('close', () => document.querySelector('.cal-celda.sel')?.focus());

// ===== BONO =====
function pintarBono() {
  const p = datos.periodos.find(x => x.desde <= datos.hoy && datos.hoy <= x.hasta);
  const limite = datos.margenMin;
  const pasados = p.diasSobreMargen;
  const [clase, veredicto] =
    pasados.length ? ['mal', `Superaste los ${limite} min`]
    : !p.diasCalculados ? ['neutro', 'Sin datos para calcular']
    : p.sinTurno ? ['aviso', 'Limpio en lo que se pudo calcular']
    : ['ok', 'Vas limpio'];

  const relleno = el('i', { clase: p.atrasoMayor > limite ? 'supera' : '' });
  relleno.style.width = `${Math.min(100, p.atrasoMayor / limite * 100)}%`;

  const hijos = [
    el('h2', { id: 'bonoTitulo', textContent: 'Bono de puntualidad' }),
    el('p', { clase: 'suave', textContent: `Período del ${corta(p.desde)} al ${corta(p.hasta)}, máximo ${limite} min por día` }),
    el('p', { clase: `veredicto estado ${clase}`, textContent: veredicto })
  ];
  if (p.diasCalculados) {
    hijos.push(el('div', { clase: 'medida' },
      el('div', { clase: 'linea' }, el('span', { textContent: 'Tu mayor atraso en un día' }),
        el('span', {}, el('b', { textContent: `${p.atrasoMayor} min` }), ` de ${limite}`)),
      el('div', { clase: 'pista', ariaHidden: 'true' }, relleno)));
  }
  for (const f of pasados) {
    const d = datos.dias.find(x => x.fecha === f);
    hijos.push(el('p', { clase: 'linea pasado' },
      el('span', { textContent: mayuscula(larga(f)) }), el('span', { clase: 'estado mal', textContent: `${d.atraso} min tarde` })));
  }
  if (p.sinTurno) {
    hijos.push(el('p', { clase: 'nota', textContent:
      `${plural(p.diasCalculados, 'día calculado', 'días calculados')}. ${plural(p.sinTurno, 'día marcado no cuenta', 'días marcados no cuentan')} porque falta la hora de entrada de tu turno.` }));
  }
  $('bono').replaceChildren(...hijos);
}

// ===== TIEMPO SOBRE TU HORA =====
const duracion = m => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);

function pintarSalidas() {
  const p = datos.periodos.find(x => x.desde <= datos.hoy && datos.hoy <= x.hasta);
  const total = datos.periodos.reduce((t, x) => t + x.minSobreHora, 0);
  const hijos = [
    el('h2', { id: 'salidasTitulo', textContent: 'Tiempo sobre tu hora' }),
    el('p', { clase: 'suave', textContent: `Lo que marcaste después de la hora de salida de tu turno. Período del ${corta(p.desde)} al ${corta(p.hasta)}` }),
    el('div', { clase: 'extra-cifra' },
      el('b', { textContent: p.minSobreHora ? duracion(p.minSobreHora) : '0 min' }),
      el('span', { textContent: !p.salidasCalculadas ? 'Todavía no hay salidas para comparar con tu turno'
        : p.salidasTarde ? `en ${plural(p.salidasTarde, 'día', 'días')} de ${p.salidasCalculadas} con salida marcada`
        : 'Todas tus salidas fueron a tiempo' }))
  ];
  for (const f of p.diasSobreHora) {
    const d = datos.dias.find(x => x.fecha === f);
    hijos.push(el('p', { clase: 'linea pasado' },
      el('span', { textContent: mayuscula(larga(f)) }),
      el('span', { clase: 'estado aviso', textContent: `+${duracion(d.difSalida)}` })));
  }
  if (p.salidasFaltantes > 0) hijos.push(el('p', { clase: 'salidas', textContent: `Te falta la marca de salida en ${plural(p.salidasFaltantes, 'día', 'días')}; esos días no se suman.` }));
  if (total > p.minSobreHora) hijos.push(el('p', { clase: 'nota', textContent: `Acumulado de todos los períodos: ${duracion(total)}.` }));
  $('salidas').replaceChildren(...hijos);
}

// ===== HISTORIAL =====
function tablaPeriodo(p) {
  const cuerpo = el('tbody');
  const dias = datos.dias.filter(d => d.fecha >= p.desde && d.fecha <= p.hasta && (d.marca || d.faltaEntrada)).reverse();
  for (const d of dias) {
    const nombre = `${mayuscula(DIAS[diaSemana(d.fecha)].slice(0, 3))} ${corta(d.fecha)}`;
    const celda = (hora, e) => el('td', {}, hora || (e ? 'Sin marca' : 'Pendiente'), e && el('div', {}, etiqueta(e)));
    cuerpo.append(el('tr', {},
      el('td', { textContent: nombre }),
      celda(d.marca?.entrada, estadoEntrada(d)),
      celda(d.marca?.salida, estadoSalida(d))));
    if (d.marca?.nota) cuerpo.append(el('tr', {}, el('td', { clase: 'nota', colSpan: 3, textContent: d.marca.nota })));
  }
  return el('table', {},
    el('thead', {}, el('tr', {}, ...['Día', 'Entrada', 'Salida'].map(t => el('th', { scope: 'col', textContent: t })))),
    cuerpo);
}

function pintarHistorial() {
  const abiertos = new Set([...document.querySelectorAll('details[open]')].map(d => d.dataset.desde));
  const bloques = datos.periodos.filter(p => p.diasMarcados).reverse().map(p => {
    const d = el('details', {},
      el('summary', {}, `${corta(p.desde)} al ${corta(p.hasta)}`,
        el('span', { clase: 'suave', textContent: plural(p.diasMarcados, 'día', 'días') })));
    d.dataset.desde = p.desde;
    // La tabla se arma recién al abrir: son meses de filas que casi nunca se miran
    d.addEventListener('toggle', () => {
      if (d.open && !d.querySelector('table')) d.append(tablaPeriodo(p));
    });
    d.open = abiertos.has(p.desde);
    return d;
  });
  $('historial').replaceChildren(...bloques);
}

// ===== CARGA =====
async function cargar() {
  try {
    const res = await fetch('/marcas/api/datos');
    if (res.status === 401) return location.reload(); // sesión vencida: vuelve a pedir la clave
    if (!res.ok) throw new Error(res.status);
    const nuevos = await res.json();
    if (!datos || datos.hoy !== nuevos.hoy) {
      periodoVista = nuevos.periodos.findIndex(p => p.desde <= nuevos.hoy && nuevos.hoy <= p.hasta);
      diaSel = nuevos.hoy;
    }
    datos = nuevos;
    pintarRevision();
    pintarHoy();
    pintarSemana();
    if (dialogo.open) pintarDialogo();
    pintarBono();
    pintarSalidas();
    pintarHistorial();
    $('contenido').hidden = false;
  } catch {
    $('revisado').classList.add('viejo');
    $('revisado').textContent = datos
      ? 'No se pudo actualizar. Ves la última información cargada.'
      : 'No se pudieron cargar tus marcas. Revisa tu conexión y vuelve a abrir la página.';
  }
}

$('anterior').addEventListener('click', () => { periodoVista--; pintarSemana(); });
$('siguiente').addEventListener('click', () => { periodoVista++; pintarSemana(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) cargar(); });
cargar();
