// /marcas — turnos y marcas, con clave.
// La clave se valida en el servidor y ningún dato sale sin sesión iniciada.
//   MARCAS_CLAVE  clave para entrar a la página
//   MARCAS_TOKEN  token largo con el que la tarea programada envía los datos
const express = require('express');
const rateLimit = require('express-rate-limit');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const marcas = require('../services/marcas');

const router = express.Router();
// Huella del archivo que está corriendo: si dos respuestas traen huellas distintas,
// hay dos versiones o dos procesos sirviendo el sitio.
const HUELLA = crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex').slice(0, 8);
const DIR = path.join(__dirname, '../marcas');
const CLAVE = process.env.MARCAS_CLAVE || '';
const TOKEN = process.env.MARCAS_TOKEN || '';
const COOKIE = 'marcas_sesion';
const DURACION_S = 60 * 60 * 24 * 180;

let CONFIGURADO = CLAVE.length >= 6 && TOKEN.length >= 32;
if (!CONFIGURADO) {
  console.warn('[Marcas] Desactivado: faltan MARCAS_CLAVE (mín. 6) y/o MARCAS_TOKEN (mín. 32).');
}

const sha256 = x => crypto.createHash('sha256').update(String(x)).digest();
const iguales = (a, b) => crypto.timingSafeEqual(sha256(a), sha256(b));

// La sesión va firmada con el token y la clave: cambiar cualquiera de los dos cierra todas.
const firmar = vence => crypto.createHmac('sha256', `${TOKEN}:${CLAVE}`).update(String(vence)).digest('hex');

function tieneSesion(req) {
  const cookie = (req.headers.cookie || '').split(';').map(c => c.trim())
    .find(c => c.startsWith(`${COOKIE}=`));
  if (!cookie) return false;
  const [vence, firma] = cookie.slice(COOKIE.length + 1).split('.');
  return Number(vence) > Date.now() && iguales(firma || '', firmar(vence));
}

function ponerCookie(res, valor, maxAge) {
  res.setHeader('Set-Cookie',
    `${COOKIE}=${valor}; Path=/marcas; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`);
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
  res.setHeader('X-Marcas-Huella', `${HUELLA}-${process.pid}`);
  res.setHeader('Cache-Control', 'no-store');
  if (!CONFIGURADO) return res.status(503).type('text').send('Marcas todavía no está configurado.');
  next();
});

// Una clave numérica corta solo resiste si se limitan los intentos. El límite
// es para todo el sitio y no por IP, porque una IP se cambia o se falsifica.
// Solo cuentan los intentos fallidos, y los dispositivos con sesión no se ven afectados.
const limitador = (windowMs, limit) => rateLimit({
  windowMs, limit,
  keyGenerator: () => 'global',
  skipSuccessfulRequests: true,
  standardHeaders: false,
  legacyHeaders: false,
  handler: (req, res) => servirAcceso(res, 429, MENSAJES.limite)
});

router.post('/acceso', limitador(24 * 60 * 60 * 1000, 30), limitador(15 * 60 * 1000, 8), (req, res) => {
  if (!iguales(req.body?.clave || '', CLAVE)) return servirAcceso(res, 401, MENSAJES.clave);
  const vence = Date.now() + DURACION_S * 1000;
  ponerCookie(res, `${vence}.${firmar(vence)}`, DURACION_S);
  res.redirect(303, '/marcas/');
});

router.post('/salir', (req, res) => {
  ponerCookie(res, '', 0);
  res.redirect(303, '/marcas/');
});

const tieneToken = req => iguales(req.headers.authorization || '', `Bearer ${TOKEN}`);

// Primera barrera, independiente de las comparaciones: sin ninguna credencial en la
// petición no se entrega nada, sea cual sea el resultado de lo que viene después.
const traeCredenciales = req =>
  Boolean(req.headers.authorization) || new RegExp(`(?:^|;\\s*)${COOKIE}=`).test(req.headers.cookie || '');
const autorizado = req => traeCredenciales(req) && (tieneSesion(req) || tieneToken(req));
const conToken = req => traeCredenciales(req) && tieneToken(req);

// Autoprueba: comprueba que la verificación rechaza lo que debe y acepta lo que debe.
// Si algo no cuadra, la sección se apaga (responde 503) en vez de arriesgar los datos.
function autoprueba() {
  const vence = Date.now() + 60000;
  const casos = [
    [autorizado({ headers: {} }), false, 'sin credenciales'],
    [autorizado({ headers: { authorization: `Bearer ${TOKEN}x` } }), false, 'token incorrecto'],
    [autorizado({ headers: { authorization: '' , cookie: `${COOKIE}=1.abc` } }), false, 'cookie falsa'],
    [conToken({ headers: {} }), false, 'escritura sin token'],
    [autorizado({ headers: { authorization: `Bearer ${TOKEN}` } }), true, 'token correcto'],
    [autorizado({ headers: { cookie: `${COOKIE}=${vence}.${firmar(vence)}` } }), true, 'sesión correcta']
  ];
  const fallos = casos.filter(([real, esperado]) => real !== esperado).map(c => c[2]);
  if (fallos.length) {
    CONFIGURADO = false;
    console.error(`[Marcas] AUTOPRUEBA FALLIDA (${fallos.join(', ')}). Sección desactivada. huella=${HUELLA} pid=${process.pid}`);
  }
  return !fallos.length;
}
if (CONFIGURADO) {
  const ok = autoprueba();
  console.log(`[Marcas] arranque huella=${HUELLA} pid=${process.pid} node=${process.version} NODE_ENV=${process.env.NODE_ENV || '-'} autoprueba=${ok ? 'ok' : 'FALLIDA'}`);
  setInterval(() => { if (CONFIGURADO) autoprueba(); }, 60 * 1000).unref();
}

// Toda la API exige credenciales aquí, antes de llegar a cada ruta
router.use('/api', (req, res, next) => {
  if (!autorizado(req)) return res.status(401).json({ error: 'No autorizado.' });
  next();
});

router.get('/api/datos', (req, res) => {
  if (!autorizado(req)) return res.status(401).json({ error: 'No autorizado.' });
  res.json(marcas.vista(marcas.leer()));
});

router.post('/api/datos', (req, res) => {
  if (!conToken(req)) return res.status(401).json({ error: 'No autorizado.' });
  try {
    const datos = marcas.aplicar(marcas.leer(), req.body);
    marcas.guardar(datos);
    res.json({ ok: true, turnos: Object.keys(datos.turnos).length, marcas: Object.keys(datos.marcas).length });
  } catch (e) {
    if (e instanceof marcas.DatosInvalidos) return res.status(400).json({ error: e.message });
    console.error('[POST /marcas/api/datos]', e);
    res.status(500).json({ error: 'No se pudo guardar.' });
  }
});

router.use((req, res, next) => (tieneSesion(req) ? next() : servirAcceso(res, 200)),
  express.static(DIR, { index: 'index.html', cacheControl: false }));

module.exports = router;
