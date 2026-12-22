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
const DIR = path.join(__dirname, '../marcas');
const CLAVE = process.env.MARCAS_CLAVE || '';
const TOKEN = process.env.MARCAS_TOKEN || '';
const COOKIE = 'marcas_sesion';
const DURACION_S = 60 * 60 * 24 * 180;

const CONFIGURADO = CLAVE.length >= 6 && TOKEN.length >= 32;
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

router.get('/api/datos', (req, res) => {
  if (!tieneSesion(req) && !tieneToken(req)) return res.status(401).json({ error: 'No autorizado.' });
  res.json(marcas.vista(marcas.leer()));
});

router.post('/api/datos', (req, res) => {
  if (!tieneToken(req)) return res.status(401).json({ error: 'No autorizado.' });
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
