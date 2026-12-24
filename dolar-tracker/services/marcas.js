// Turnos y marcas: almacenamiento y cálculos.
// Los datos son personales y este repositorio es público, así que aquí no va
// ningún horario: todo (incluido el ciclo de turnos) llega por la API y se
// guarda en un archivo del servidor.
const fs = require('fs');
const os = require('os');
const path = require('path');

// Hostinger reemplaza la carpeta de la app en cada deploy; el home del usuario no.
const DIR = process.env.MARCAS_DATA_DIR || path.join(os.homedir(), '.proyectos-fun');
const ARCHIVO = path.join(DIR, 'marcas.json');
const ZONA = 'America/Santiago';

const CONFIG_INICIAL = {
  margenMin: 15,        // atraso máximo por día para no perder el bono
  diaInicioPeriodo: 15, // el período del bono va de este día al anterior del mes siguiente
  ciclo: null           // { desde, ancla, semanaAncla, devolucionDesde?, semanas: [{ libres, devolucion }] }
};

const vacio = () => ({ config: { ...CONFIG_INICIAL }, turnos: {}, marcas: {}, revisadoEn: null });

function leer() {
  let texto;
  try {
    texto = fs.readFileSync(ARCHIVO, 'utf-8');
  } catch (e) {
    if (e.code === 'ENOENT') return vacio();
    throw e;
  }
  // Si el archivo está dañado, que falle: devolver vacío haría que el próximo
  // guardado borrara el historial.
  const datos = JSON.parse(texto);
  return { ...vacio(), ...datos, config: { ...CONFIG_INICIAL, ...datos.config } };
}

function guardar(datos) {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const temporal = `${ARCHIVO}.tmp`;
  fs.writeFileSync(temporal, JSON.stringify(datos), { mode: 0o600 });
  fs.renameSync(temporal, ARCHIVO);
}

// ===== FECHAS (siempre 'YYYY-MM-DD', aritmética en UTC para evitar el horario de verano) =====
const aUTC = f => Date.parse(`${f}T00:00:00Z`);
const sumarDias = (f, n) => new Date(aUTC(f) + n * 86400000).toISOString().slice(0, 10);
const diaSemana = f => (new Date(aUTC(f)).getUTCDay() + 6) % 7; // 0 = lunes
const lunesDe = f => sumarDias(f, -diaSemana(f));
const minutos = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));

function enSantiago(fecha) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(fecha).map(x => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}

function periodoDe(fecha, diaInicio) {
  let [anio, mes, dia] = fecha.split('-').map(Number);
  if (dia < diaInicio) mes -= 1;
  const iso = (a, m, d) => new Date(Date.UTC(a, m - 1, d)).toISOString().slice(0, 10);
  return { desde: iso(anio, mes, diaInicio), hasta: iso(anio, mes + 1, diaInicio - 1) };
}

// ===== CÁLCULOS =====
function semanaDelCiclo(fecha, ciclo) {
  if (!ciclo || fecha < ciclo.desde) return null;
  const pasadas = Math.round((aUTC(lunesDe(fecha)) - aUTC(ciclo.ancla)) / (7 * 86400000));
  const total = ciclo.semanas.length;
  return (((ciclo.semanaAncla - 1 + pasadas) % total) + total) % total + 1;
}

function calcularDia(fecha, datos, revisado) {
  const { config } = datos;
  const turno = datos.turnos[fecha] || null;
  const marca = datos.marcas[fecha] || null;
  const semana = semanaDelCiclo(fecha, config.ciclo);
  const reglas = semana ? config.ciclo.semanas[semana - 1] : null;

  const atraso = turno?.entrada && marca?.entrada
    ? Math.max(0, minutos(marca.entrada) - minutos(turno.entrada))
    : null;

  // Negativo si salió antes de la hora. El turno anotado ya trae descontada la devolución.
  const difSalida = turno?.salida && marca?.salida
    ? minutos(marca.salida) - minutos(turno.salida)
    : null;

  // Solo se da por faltante una marca si hubo una revisión después de ese día:
  // antes de eso el comprobante puede simplemente no haberse leído todavía.
  const cerrado = Boolean(revisado) && fecha < revisado.fecha;
  const faltaEntrada = cerrado && !marca?.entrada && Boolean(turno?.entrada || marca?.salida);
  const faltaSalida = cerrado && !marca?.salida && Boolean(turno?.entrada || marca?.entrada);

  const libre = turno ? !turno.entrada : Boolean(reglas?.libres.includes(diaSemana(fecha)));

  // Lo anotado para el día manda sobre el ciclo. Un feriado o día libre no tiene
  // devolución, y las reglas nuevas no se aplican a semanas ya pasadas.
  const devolucionCiclo = !libre && reglas?.devolucion === diaSemana(fecha)
    && fecha >= (config.ciclo.devolucionDesde || config.ciclo.desde);
  const devolucion = turno?.devolucion ?? devolucionCiclo;

  return {
    fecha, semana, turno, marca, atraso, difSalida, libre, devolucion,
    supera: atraso !== null && atraso > config.margenMin,
    faltaEntrada, faltaSalida
  };
}

function resumirPeriodo(periodo, dias) {
  const conMarca = dias.filter(d => d.marca);
  const conAtraso = dias.filter(d => d.atraso !== null);
  const conSalida = dias.filter(d => d.difSalida !== null);
  const salidasTarde = conSalida.filter(d => d.difSalida > 0);
  return {
    ...periodo,
    diasMarcados: conMarca.length,
    sinTurno: conMarca.filter(d => d.atraso === null && !d.turno?.entrada).length,
    diasCalculados: conAtraso.length,
    atrasoMayor: conAtraso.reduce((m, d) => Math.max(m, d.atraso), 0),
    diasSobreMargen: conAtraso.filter(d => d.supera).map(d => d.fecha),
    salidasCalculadas: conSalida.length,
    salidasTarde: salidasTarde.length,
    salidaMasTardia: salidasTarde.reduce((m, d) => Math.max(m, d.difSalida), 0),
    minSobreHora: salidasTarde.reduce((t, d) => t + d.difSalida, 0),
    diasSobreHora: salidasTarde.map(d => d.fecha),
    salidasFaltantes: dias.filter(d => d.faltaSalida).length
  };
}

function vista(datos, ahora = new Date()) {
  const { fecha: hoy, hora } = enSantiago(ahora);
  const revisado = datos.revisadoEn ? enSantiago(new Date(datos.revisadoEn)) : null;
  const inicioPeriodo = datos.config.diaInicioPeriodo;

  // Desde el primer registro hasta la semana subsiguiente (o el último turno anotado).
  const fechas = [...Object.keys(datos.turnos), ...Object.keys(datos.marcas), hoy].sort();
  const desde = lunesDe(fechas[0]);
  const finMinimo = sumarDias(lunesDe(hoy), 20);
  const ultima = sumarDias(lunesDe(fechas[fechas.length - 1]), 6);
  const hasta = ultima > finMinimo ? ultima : finMinimo;

  const dias = [];
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) dias.push(calcularDia(f, datos, revisado));

  const periodos = new Map();
  for (const d of dias) {
    const p = periodoDe(d.fecha, inicioPeriodo);
    if (!periodos.has(p.desde)) periodos.set(p.desde, { p, dias: [] });
    periodos.get(p.desde).dias.push(d);
  }

  return {
    hoy, hora, revisado,
    margenMin: datos.config.margenMin,
    proximaDevolucion: dias.find(d => d.fecha >= hoy && d.devolucion)?.fecha || null,
    dias,
    periodos: [...periodos.values()].map(x => resumirPeriodo(x.p, x.dias))
  };
}

// ===== ACTUALIZACIÓN =====
class DatosInvalidos extends Error {}
const exigir = (ok, mensaje) => { if (!ok) throw new DatosInvalidos(mensaje); };

const esObjeto = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const esFecha = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)
  && !Number.isNaN(aUTC(x)) && new Date(aUTC(x)).toISOString().slice(0, 10) === x;
const esHora = x => typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
const esDia = x => Number.isInteger(x) && x >= 0 && x <= 6;

const CAMPOS = {
  turnos: { entrada: esHora, salida: esHora, nota: x => typeof x === 'string' && x.length <= 200, porConfirmar: x => typeof x === 'boolean', devolucion: x => typeof x === 'boolean' },
  marcas: { entrada: esHora, salida: esHora, nota: x => typeof x === 'string' && x.length <= 200 }
};

const CONFIG_VALIDA = {
  margenMin: x => Number.isInteger(x) && x >= 0 && x <= 240,
  diaInicioPeriodo: x => Number.isInteger(x) && x >= 1 && x <= 28,
  ciclo: x => x === null || (esObjeto(x)
    && esFecha(x.desde) && esFecha(x.ancla) && diaSemana(x.ancla) === 0
    && (x.devolucionDesde === undefined || esFecha(x.devolucionDesde))
    && Array.isArray(x.semanas) && x.semanas.length >= 1 && x.semanas.length <= 52
    && Number.isInteger(x.semanaAncla) && x.semanaAncla >= 1 && x.semanaAncla <= x.semanas.length
    && x.semanas.every(s => esObjeto(s) && Array.isArray(s.libres) && s.libres.every(esDia)
      && (s.devolucion === null || esDia(s.devolucion))))
};

// Mezcla por fecha: un campo ausente se conserva, uno en null se borra, y un
// día completo en null elimina ese día.
function aplicar(datos, cambios) {
  exigir(esObjeto(cambios), 'Se esperaba un objeto JSON.');
  const extra = Object.keys(cambios).filter(k => !['turnos', 'marcas', 'config', 'revisado'].includes(k));
  exigir(!extra.length, `Campos desconocidos: ${extra.join(', ')}`);

  const nuevo = structuredClone(datos);

  for (const tipo of ['turnos', 'marcas']) {
    if (cambios[tipo] === undefined) continue;
    exigir(esObjeto(cambios[tipo]), `"${tipo}" debe ser un objeto por fecha.`);
    for (const [fecha, valores] of Object.entries(cambios[tipo])) {
      exigir(esFecha(fecha), `Fecha inválida en ${tipo}: ${fecha}`);
      if (valores === null) { delete nuevo[tipo][fecha]; continue; }
      exigir(esObjeto(valores), `Valor inválido en ${tipo} ${fecha}`);
      const dia = { ...nuevo[tipo][fecha] };
      for (const [campo, valor] of Object.entries(valores)) {
        const valida = Object.hasOwn(CAMPOS[tipo], campo) && CAMPOS[tipo][campo];
        exigir(valida, `Campo desconocido en ${tipo} ${fecha}: ${campo}`);
        if (valor === null) { delete dia[campo]; continue; }
        exigir(valida(valor), `Valor inválido en ${tipo} ${fecha}: ${campo}`);
        dia[campo] = valor;
      }
      nuevo[tipo][fecha] = dia;
    }
  }

  if (cambios.config !== undefined) {
    exigir(esObjeto(cambios.config), '"config" debe ser un objeto.');
    for (const [campo, valor] of Object.entries(cambios.config)) {
      exigir(Object.hasOwn(CONFIG_VALIDA, campo) && CONFIG_VALIDA[campo](valor), `Configuración inválida: ${campo}`);
      nuevo.config[campo] = valor;
    }
  }

  // "revisado": true indica que se terminó de revisar el correo, haya o no marcas nuevas.
  if (cambios.revisado === true) nuevo.revisadoEn = new Date().toISOString();
  return nuevo;
}

module.exports = { leer, guardar, vista, aplicar, DatosInvalidos };
