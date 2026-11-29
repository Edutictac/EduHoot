// Content Security Policy (issue #20). Segona barrera contra XSS: encara que
// algun text d'usuari (noms, quizzes importats) arribara a pintar-se com a
// HTML, el navegador no executaria scripts en línia ni de llocs no permesos.
//
// - 'unsafe-eval': Vue compila en el navegador les plantilles <template> de
//   les pàgines (no hi ha pas de build). Les plantilles són fixes; el text
//   d'usuari hi entra com a dades.
// - Estils en línia permesos (`style="…"` i els que posa Vue): risc baix.
// - Imatges i vídeos de qualsevol lloc https: els qüestionaris en porten.
// - Paquet SCORM (W4): només /solo/ amb ?scorm=1 es pot mostrar en un iframe d'un LMS
//   (Moodle, AULES…): per defecte des de qualsevol origen https:; SCORM_FRAME_ANCESTORS
//   (orígens separats per comes o espais) ho limita als orígens indicats. La resta
//   d'EduHoot continua només amb el mateix origen.
// - CSP_REPORT_ONLY=true la deixa en mode informe (no bloqueja, només avisa
//   en la consola), per si cal provar un origen nou sense trencar res.

function originOf(url) {
  try {
    return new URL(url).origin;
  } catch (e) {
    return '';
  }
}

// Socket.IO: alguns navegadors antics (Safari < 15.4) no inclouen ws/wss
// del mateix host dins de 'self'.
function sameHostWebSocket(req) {
  const proto = req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' ? 'wss:' : 'ws:';
  return proto + '//' + (req.headers.host || 'localhost');
}

// Orígens vàlids d'una llista «https://a.es, https://b.es» (la resta s'ignora).
function parseOrigins(list) {
  return String(list || '')
    .split(/[\s,]+/)
    .map(originOf)
    .filter((origin, i, all) => origin && all.indexOf(origin) === i);
}

// Només /solo/ amb ?scorm=1 (el que carrega l'embolcall del paquet SCORM).
function isScormSolo(req) {
  return (req.path === '/solo/' || req.path === '/solo/index.html' || req.path === '/solo') &&
    req.query && req.query.scorm === '1';
}

function buildCspDirectives(commonsUrl, scormAncestors = []) {
  const commons = originOf(commonsUrl);
  const withCommons = (list) => (commons ? list.concat(commons) : list);
  return {
    defaultSrc: ["'self'"],
    scriptSrc: withCommons(["'self'", "'unsafe-eval'", 'https://cdn.jsdelivr.net']),
    connectSrc: withCommons(["'self'", (req) => sameHostWebSocket(req)]),
    imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
    mediaSrc: ["'self'", 'data:', 'blob:', 'https:'],
    frameSrc: ["'self'", 'https://www.youtube-nocookie.com'],
    styleSrc: withCommons(["'self'", "'unsafe-inline'"]),
    fontSrc: withCommons(["'self'", 'data:']),
    workerSrc: ["'self'"],
    manifestSrc: ["'self'"],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: [
      (req) => (isScormSolo(req) ? ["'self'"].concat(scormAncestors.length ? scormAncestors : ['https:']).join(' ') : "'self'")
    ]
  };
}

// Opcions per a helmet({ contentSecurityPolicy: ... }). Sense els valors per
// defecte de Helmet: el seu upgrade-insecure-requests trencaria una
// instal·lació local servida per http.
function cspOptions(commonsUrl, reportOnly, scormAncestors = []) {
  return {
    useDefaults: false,
    reportOnly: !!reportOnly,
    directives: buildCspDirectives(commonsUrl, scormAncestors)
  };
}

module.exports = { buildCspDirectives, cspOptions, originOf, parseOrigins, isScormSolo };
