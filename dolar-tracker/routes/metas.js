// /metas — metas, pendientes y compras de a dos, con clave.
// La clave se valida en el servidor y ningún dato ni foto sale sin sesión iniciada.
//   METAS_CLAVE  clave para entrar a la página (mínimo 6 caracteres)
const express = require('express');
const rateLimit = require('express-rate-limit');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const metas = require('../services/metas');

const router = express.Router();
const DIR = path.join(__dirname, '../metas');
const CLAVE = process.env.METAS_CLAVE || '';
const COOKIE = 'metas_sesion';
const DURACION_S = 60 * 60 * 24 * 180;

// Huella del archivo que está corriendo, para distinguir versiones o instancias desde afuera.
const HUELLA = crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex').slice(0, 8);

let CONFIGURADO = CLAVE.length >= 6;
let SECRETO = '';
if (!CONFIGURADO) {
  console.warn('[Metas] Desactivado: falta METAS_CLAVE (mín. 6 caracteres).');
} else {
  try {
    SECRETO = metas.secreto();
  } catch (e) {
    CONFIGURADO = false;
    console.error('[Metas] Desactivado: no se pudo preparar la carpeta de datos.', e.message);
  }
}

const sha256 = x => crypto.createHash('sha256').update(String(x)).digest();
const iguales = (a, b) => crypto.timingSafeEqual(sha256(a), sha256(b));

// La sesión va firmada con un secreto del servidor y la clave: cambiar la clave cierra todas.
const firmar = vence => crypto.createHmac('sha256', `${SECRETO}:${CLAVE}`).update(String(vence)).digest('hex');

function tieneSesion(req) {
  const cookie = (req.headers.cookie || '').split(';').map(c => c.trim())
    .find(c => c.startsWith(`${COOKIE}=`));
  if (!cookie) return false;
  const [vence, firma] = cookie.slice(COOKIE.length + 1).split('.');
  return Number(vence) > Date.now() && iguales(firma || '', firmar(vence));
}

// Primera barrera, independiente de las comparaciones: sin la cookie no se entrega nada.
const traeCredenciales = req => new RegExp(`(?:^|;\\s*)${COOKIE}=`).test(req.headers.cookie || '');
const autorizado = req => traeCredenciales(req) && tieneSesion(req);

// Autoprueba: la verificación debe rechazar lo falso y aceptar lo verdadero.
// Si algo no cuadra, la sección se apaga (503) en vez de arriesgar los datos.
function autoprueba() {
  const vence = Date.now() + 60000;
  const casos = [
    [autorizado({ headers: {} }), false, 'sin cookie'],
    [autorizado({ headers: { cookie: `${COOKIE}=1.abc` } }), false, 'cookie falsa'],
    [autorizado({ headers: { cookie: `${COOKIE}=${vence}.${firmar(vence)}x` } }), false, 'firma alterada'],
    [autorizado({ headers: { cookie: `${COOKIE}=${vence}.${firmar(vence)}` } }), true, 'sesión correcta']
  ];
  const fallos = casos.filter(([real, esperado]) => real !== esperado).map(c => c[2]);
  if (fallos.length) {
    CONFIGURADO = false;
    console.error(`[Metas] AUTOPRUEBA FALLIDA (${fallos.join(', ')}). Sección desactivada. huella=${HUELLA} pid=${process.pid}`);
  }
  return !fallos.length;
}
if (CONFIGURADO) {
  const ok = autoprueba();
  console.log(`[Metas] arranque huella=${HUELLA} pid=${process.pid} autoprueba=${ok ? 'ok' : 'FALLIDA'}`);
  setInterval(() => { if (CONFIGURADO) autoprueba(); }, 60 * 1000).unref();
}

function ponerCookie(res, valor, maxAge) {
  res.setHeader('Set-Cookie',
    `${COOKIE}=${valor}; Path=/metas; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`);
}

const MENSAJES = {
  clave: 'Esa no es la clave. Inténtalo de nuevo.',
  limite: 'Demasiados intentos. Espera un rato y vuelve a probar.'
};
function servirAcceso(res, estado, mensaje = '') {
  const html = fs.readFileSync(path.join(DIR, 'acceso.html'), 'utf-8')
    .replace('<!--ERROR-->', mensaje && `<p class="error" role="alert">${mensaje}</p>`);
  res.status(estado).type('html').send(html);
}

router.use((req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Metas-Huella', `${HUELLA}-${process.pid}`);
  res.setHeader('Cache-Control', 'no-store');
  if (!CONFIGURADO) return res.status(503).type('text').send('Metas todavía no está configurado.');
  next();
});

// Solo cuentan los intentos fallidos, y los dispositivos con sesión no se ven afectados.
// El límite es para todo el sitio y no por IP, porque una IP se cambia o se falsifica.
const limitador = (windowMs, limit) => rateLimit({
  windowMs, limit,
  keyGenerator: () => 'global',
  skipSuccessfulRequests: true,
  standardHeaders: false,
  legacyHeaders: false,
  handler: (req, res) => servirAcceso(res, 429, MENSAJES.limite)
});

router.post('/acceso', limitador(24 * 60 * 60 * 1000, 30), limitador(15 * 60 * 1000, 10), (req, res) => {
  if (!iguales(req.body?.clave || '', CLAVE)) return servirAcceso(res, 401, MENSAJES.clave);
  const vence = Date.now() + DURACION_S * 1000;
  ponerCookie(res, `${vence}.${firmar(vence)}`, DURACION_S);
  res.redirect(303, '/metas/');
});

router.post('/salir', (req, res) => {
  ponerCookie(res, '', 0);
  res.redirect(303, '/metas/');
});

// Toda la API y las fotos exigen sesión aquí, antes de llegar a cada ruta
const exigirSesion = (req, res, next) => (autorizado(req) ? next() : res.status(401).json({ error: 'No autorizado.' }));
router.use('/api', exigirSesion);
router.use('/foto', exigirSesion);

function responderError(res, e) {
  if (e instanceof metas.DatosInvalidos) return res.status(400).json({ error: e.message });
  console.error('[Metas]', e);
  res.status(500).json({ error: 'No se pudo guardar.' });
}

router.get('/api/datos', (req, res) => {
  if (!autorizado(req)) return res.status(401).json({ error: 'No autorizado.' });
  try { res.json(metas.leer()); } catch (e) { responderError(res, e); }
});

router.post('/api/op', (req, res) => {
  if (!autorizado(req)) return res.status(401).json({ error: 'No autorizado.' });
  try {
    const { datos, huerfanas } = metas.aplicar(metas.leer(), req.body);
    metas.guardar(datos);
    huerfanas.forEach(metas.borrarFoto);
    res.json(datos);
  } catch (e) { responderError(res, e); }
});

// La foto llega ya reducida por el navegador, como JPEG en el cuerpo de la petición
const cuerpoFoto = express.raw({ type: 'image/jpeg', limit: metas.MAX_FOTO_BYTES });

router.put('/api/foto/:id', cuerpoFoto, (req, res) => {
  if (!autorizado(req)) return res.status(401).json({ error: 'No autorizado.' });
  try {
    const datos = metas.leer();
    const item = ['metas', 'pendientes', 'compras'].map(l => datos[l].find(x => x.id === req.params.id)).find(Boolean);
    if (!item) throw new metas.DatosInvalidos('Ese elemento ya no existe.');
    metas.guardarFoto(item.id, req.body);
    item.foto = Date.now();
    metas.guardar(datos);
    res.json(datos);
  } catch (e) { responderError(res, e); }
});

router.delete('/api/foto/:id', (req, res) => {
  if (!autorizado(req)) return res.status(401).json({ error: 'No autorizado.' });
  try {
    const datos = metas.leer();
    const item = ['metas', 'pendientes', 'compras'].map(l => datos[l].find(x => x.id === req.params.id)).find(Boolean);
    if (!item) throw new metas.DatosInvalidos('Ese elemento ya no existe.');
    metas.borrarFoto(item.id);
    item.foto = 0;
    metas.guardar(datos);
    res.json(datos);
  } catch (e) { responderError(res, e); }
});

router.get('/foto/:id', (req, res) => {
  if (!autorizado(req)) return res.status(401).json({ error: 'No autorizado.' });
  let archivo;
  try { archivo = metas.archivoFoto(req.params.id.replace(/\.jpg$/, '')); } catch { return res.sendStatus(404); }
  // La URL lleva la versión de la foto, así que el navegador puede guardarla bien (solo él, no un CDN)
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.type('jpeg').sendFile(archivo, e => { if (e && !res.headersSent) res.sendStatus(404); });
});

router.use((req, res, next) => (autorizado(req) ? next() : servirAcceso(res, 200)),
  express.static(DIR, { index: 'index.html', cacheControl: false }));

module.exports = router;
