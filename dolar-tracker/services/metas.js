// Metas, pendientes y compras de a dos: almacenamiento y reglas.
// Los datos y las fotos son personales y este repositorio es público, así que
// aquí no va ningún contenido: todo se guarda en archivos del servidor.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

// Hostinger reemplaza la carpeta de la app en cada deploy; el home del usuario no.
const DIR = process.env.METAS_DATA_DIR || path.join(os.homedir(), '.proyectos-fun', 'metas');
const ARCHIVO = path.join(DIR, 'metas.json');
const FOTOS = path.join(DIR, 'fotos');
const ARCHIVO_SECRETO = path.join(DIR, 'secreto');
const ZONA = 'America/Santiago';

const LISTAS = ['metas', 'pendientes', 'compras'];
const MAX_TEXTO = 300;
const MAX_COMENTARIO = 1000;
const MAX_ITEMS = 500;
const MAX_POR_ENVIO = 50;
const MAX_FOTO_BYTES = 2 * 1024 * 1024;

const vacio = () => ({ metas: [], pendientes: [], compras: [] });

class DatosInvalidos extends Error {}
const exigir = (ok, mensaje) => { if (!ok) throw new DatosInvalidos(mensaje); };

function leer() {
  let texto;
  try {
    texto = fs.readFileSync(ARCHIVO, 'utf-8');
  } catch (e) {
    if (e.code === 'ENOENT') return vacio();
    throw e;
  }
  // Si el archivo está dañado, que falle: devolver vacío haría que el próximo
  // guardado borrara todo.
  return { ...vacio(), ...JSON.parse(texto) };
}

function guardar(datos) {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const temporal = `${ARCHIVO}.tmp`;
  fs.writeFileSync(temporal, JSON.stringify(datos), { mode: 0o600 });
  fs.renameSync(temporal, ARCHIVO);
}

// Secreto del servidor para firmar las sesiones: se crea una vez y sobrevive a los reinicios.
function secreto() {
  try {
    return fs.readFileSync(ARCHIVO_SECRETO, 'utf-8').trim();
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const nuevo = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(ARCHIVO_SECRETO, nuevo, { mode: 0o600, flag: 'wx' });
  return nuevo;
}

// ===== VALIDACIÓN =====
const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date());
const esObjeto = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const esFecha = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)
  && new Date(`${x}T00:00:00Z`).toISOString().slice(0, 10) === x;
const esId = x => typeof x === 'string' && /^[a-f0-9]{12}$/.test(x);

// Al pegar una lista de WhatsApp vienen viñetas y guiones: se quitan
const limpiar = t => String(t).trim().replace(/^(?:[-–—•·*]+|\d+[.)])\s*/, '').trim();

function buscar(datos, lista, id) {
  exigir(LISTAS.includes(lista), 'Lista desconocida.');
  exigir(esId(id), 'Identificador inválido.');
  const item = datos[lista].find(x => x.id === id);
  exigir(item, 'Ese elemento ya no existe.');
  return item;
}

const CAMBIOS = {
  texto: x => typeof x === 'string' && limpiar(x).length > 0 && x.length <= MAX_TEXTO,
  hecho: x => typeof x === 'boolean',
  hechoEn: x => x === null || esFecha(x),
  comentario: x => typeof x === 'string' && x.length <= MAX_COMENTARIO,
  fecha: x => x === null || esFecha(x)
};

// Aplica una operación y devuelve los datos nuevos y los elementos que dejaron fotos huérfanas.
function aplicar(datos, op) {
  exigir(esObjeto(op), 'Se esperaba un objeto JSON.');
  const nuevo = structuredClone(datos);
  const huerfanas = [];

  if (op.op === 'agregar') {
    exigir(LISTAS.includes(op.lista), 'Lista desconocida.');
    exigir(Array.isArray(op.textos) && op.textos.length >= 1 && op.textos.length <= MAX_POR_ENVIO, 'Faltan los textos.');
    const textos = op.textos.map(t => (typeof t === 'string' ? limpiar(t) : '')).filter(Boolean);
    exigir(textos.length, 'No hay nada que agregar.');
    exigir(textos.every(t => t.length <= MAX_TEXTO), `Cada elemento admite hasta ${MAX_TEXTO} caracteres.`);
    exigir(op.fecha === undefined || op.fecha === null || esFecha(op.fecha), 'Fecha inválida.');
    exigir(nuevo[op.lista].length + textos.length <= MAX_ITEMS, 'La lista está llena.');
    for (const texto of textos) {
      nuevo[op.lista].push({
        id: crypto.randomBytes(6).toString('hex'), texto, hecho: false, hechoEn: null,
        comentario: '', foto: 0, fecha: op.lista === 'pendientes' ? op.fecha || null : null,
        creada: new Date().toISOString()
      });
    }
  } else if (op.op === 'editar') {
    const item = buscar(nuevo, op.lista, op.id);
    exigir(esObjeto(op.cambios), 'Faltan los cambios.');
    for (const [campo, valor] of Object.entries(op.cambios)) {
      exigir(Object.hasOwn(CAMBIOS, campo) && CAMBIOS[campo](valor), `Cambio inválido: ${campo}`);
      item[campo] = campo === 'texto' ? limpiar(valor) : valor;
    }
    // Al lograrla sin fecha se usa la de hoy, y al desmarcarla se borra
    if (item.hecho && !item.hechoEn) item.hechoEn = hoy();
    if (!item.hecho) item.hechoEn = null;
  } else if (op.op === 'borrar') {
    const item = buscar(nuevo, op.lista, op.id);
    if (item.foto) huerfanas.push(item.id);
    nuevo[op.lista] = nuevo[op.lista].filter(x => x.id !== item.id);
  } else if (op.op === 'orden') {
    // Reordena un grupo de elementos entre los mismos huecos que ya ocupaban
    exigir(LISTAS.includes(op.lista), 'Lista desconocida.');
    exigir(Array.isArray(op.ids) && op.ids.length >= 1 && op.ids.length <= MAX_ITEMS && op.ids.every(esId), 'Orden inválido.');
    exigir(new Set(op.ids).size === op.ids.length, 'Orden inválido.');
    const lista = nuevo[op.lista];
    const porId = new Map(lista.map(x => [x.id, x]));
    exigir(op.ids.every(id => porId.has(id)), 'Ese elemento ya no existe.');
    const huecos = lista.map((x, i) => (op.ids.includes(x.id) ? i : -1)).filter(i => i >= 0);
    huecos.forEach((hueco, k) => { lista[hueco] = porId.get(op.ids[k]); });
  } else if (op.op === 'limpiar') {
    exigir(op.lista === 'compras', 'Solo se limpia la lista de compras.');
    nuevo.compras = nuevo.compras.filter(x => !x.hecho);
  } else {
    exigir(false, 'Operación desconocida.');
  }
  return { datos: nuevo, huerfanas };
}

// ===== FOTOS =====
const archivoFoto = id => { exigir(esId(id), 'Identificador inválido.'); return path.join(FOTOS, `${id}.jpg`); };
const esJpeg = b => Buffer.isBuffer(b) && b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

function guardarFoto(id, buffer) {
  exigir(esJpeg(buffer), 'La foto debe ser una imagen JPEG.');
  exigir(buffer.length <= MAX_FOTO_BYTES, 'La foto es demasiado grande.');
  fs.mkdirSync(FOTOS, { recursive: true, mode: 0o700 });
  const destino = archivoFoto(id);
  fs.writeFileSync(`${destino}.tmp`, buffer, { mode: 0o600 });
  fs.renameSync(`${destino}.tmp`, destino);
}

function borrarFoto(id) {
  try { fs.unlinkSync(archivoFoto(id)); } catch (e) { if (e.code !== 'ENOENT') throw e; }
}

module.exports = {
  leer, guardar, aplicar, secreto, guardarFoto, borrarFoto, archivoFoto, buscar,
  DatosInvalidos, MAX_FOTO_BYTES
};
