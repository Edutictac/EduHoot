const path = require('path');
const { errFields, logEvent, requestIdMiddleware } = require('./logging/events');
const fs = require('fs');
const http = require('http');
const express = require('express');
const socketIO = require('socket.io');
const helmet = require('helmet');
const { cspOptions, parseOrigins, isScormSolo } = require('./csp');
const { stageGate, stageNoIndex } = require('./stageGate');

const { LiveGames } = require('./utils/liveGames');
const { Players } = require('./utils/players');
const { isSubmissionCorrect } = require('./questionUtils');
const { mongoClient } = require('./data/db');
const { calculateQuestionScore, getSubmissionScoreRatio } = require('./services/scoring');
const { quizToMoodleXml } = require('./services/moodleExport');
const {
  normalizeSoloName,
  normalizePlayerName,
  cleanImportedText,
  cleanMetaText,
  normalizeQuestions,
  normalizeTags,
  parseTagQuery,
  matchesTags,
  toFiniteNumber,
  normalizeVisibility,
  currentVisibility,
  normalizeAllowClone,
  isMultiplayerFreeTypeQuestion,
  coerceDate,
  normalizeQuizId
} = require('./services/quizNormalize');
const { getEphemeralCollection } = require('./data/repositories');

const publicPath = path.join(__dirname, '../public');
const BODY_LIMIT = '1mb';
const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '127.0.0.1';
const app = express();
const server = http.createServer(app);
const io = socketIO(server, {
  pingInterval: 10000,
  pingTimeout: 15000,
  transports: ['websocket', 'polling']
});
const games = new LiveGames();
const players = new Players();
// Se rellena en sockets/index.js: acciones sobre partidas en curso desde las rutas HTTP.
const liveControl = {};
const gameHistoryService = require('./services/gameHistory')({ getGameHistoryCollection: require('./data/repositories').getGameHistoryCollection, getUsersCollection: require('./data/repositories').getUsersCollection });
const {
  quizToCsv,
  liveSessionToCsv,
  cacheFinishedSessionReport,
  finishedSessionReports,
  FINISHED_SESSION_REPORT_DIR,
  buildReportFileName,
  buildQuizCsvFileName,
  slugifyForFilename
} = require('./services/sessionReport')({ players, onFinished: (info) => gameHistoryService.recordFinishedGame(info) });
const { sessions, parseCookies } = require('./services/sessions');
const createCommonsService = require('./services/commons');
const createPlayerAuthRouter = require('./routes/playerAuth');
const createGamesRouter = require('./routes/games');
const createAdminRouter = require('./routes/admin');
const createAdminSyncRouter = require('./routes/adminSync');
const createQuizzesRouter = require('./routes/quizzes');
const createAuthRouter = require('./routes/auth');
const registerSocketHandlers = require('./sockets');
const createKahootImportService = require('./services/kahootImport');
const createEphemeralQuizzesService = require('./services/ephemeralQuizzes');
const { getTopSoloScores, enqueueSoloScore, variantFromInput } = require('./services/soloScores');
const commons = createCommonsService({ normalizePlayerName });
// Imatges dels quizzes: QUIZ_IMAGES_DIR si es defineix (dev: volum fora del projecte); si no, la ruta de sempre (stage i producció no canvien).
const QUIZ_IMAGES_DIR = process.env.QUIZ_IMAGES_DIR || path.join(publicPath, 'uploads', 'quiz-images');
const kahootImport = createKahootImportService({ imagesDir: QUIZ_IMAGES_DIR, normalizeQuestions, cleanImportedText });
const { extractKahootId, mirrorExternalImage, mirrorKahootImage, mapKahootQuestions } = kahootImport;
const ephemeralQuizzes = createEphemeralQuizzesService({
  getEphemeralCollection,
  coerceDate,
  cleanImportedText,
  cleanMetaText,
  normalizeQuestions,
  normalizeTags,
  normalizeVisibility,
  normalizeAllowClone
});
const {
  isEphemeralExpired,
  normalizeEphemeralQuiz,
  persistEphemeralQuiz,
  deleteEphemeralQuiz,
  saveEphemeralQuiz,
  getEphemeralQuiz,
  isLocalQuizId
} = ephemeralQuizzes;
const {
  GLOBAL_OWNER_ID,
  GLOBAL_OWNER_EMAIL,
  ownerTokenFromReq,
  findGameById,
  nextGameId,
  canManageQuiz,
  canUseQuiz,
  canCloneQuiz,
  requireResourcesIntegration,
  selectQuizzesForUser,
  incrementQuizStats,
  sanitizeImportedQuiz,
  buildQuizDoc
} = require('./services/quizzes')({ getEphemeralQuiz });
const { hashPassword, hashResetToken, verifyPassword, setPasswordFields } = require('./services/passwords');
const {
  oauthStates,
  authentikOauthStates,
  GOOGLE_OAUTH_SCOPE,
  GOOGLE_OAUTH_AUTH_URL,
  GOOGLE_OAUTH_STATE_TTL_MS,
  AUTHENTIK_OAUTH_STATE_TTL_MS,
  AUTHENTIK_CLIENT_ID,
  AUTHENTIK_CLIENT_SECRET,
  AUTHENTIK_SCOPE,
  googleOAuthConfig,
  authentikCallbackUrl,
  authentikConfigured,
  authentikOnly,
  base64Url,
  sanitizeRedirectTarget,
  cleanupOauthStates,
  exchangeGoogleCode,
  fetchGoogleProfile,
  authentikEndpoints,
  exchangeAuthentikCode,
  fetchAuthentikProfile,
  findOrCreateAuthentikUser,
  findOrCreateGoogleUser
} = require('./services/oauth')({ PORT });
const { authRateLimiter, sessionMiddleware, requireRole } = require('./services/authMiddleware')({ authentikOnly });
const { logger, mailAlerts } = require('./logger');
const { getLogsCollection } = require('./data/repositories');

// Log y absorbe errores no controlados para evitar que el proceso caiga
process.on('unhandledRejection', (reason, promise) => {
  // La pila (recortada) permite localizar el origen: solo el mensaje no basta para depurar en producción.
  const stack = reason && reason.stack ? String(reason.stack).split('\n').slice(0, 8).join('\n') : '';
  logger.error('unhandledRejection', { tag: 'unhandledRejection', error: reason && reason.message ? reason.message : String(reason), stack });
});
process.on('uncaughtException', (err) => {
  // El transport de Mongo del logger és "fire and forget" (no bloqueja el
  // bucle d'events en l'ús normal), però ací el procés mor just després:
  // sense esperar explícitament, este és justament el log més probable de
  // perdre's. S'intenta persistir amb un marge curt abans de eixir.
  const message = err && err.message ? err.message : String(err);
  console.error('[uncaughtException]', err);
  const persist = getLogsCollection()
    .then((collection) => collection.insertOne({
      level: 'error',
      message: 'uncaughtException',
      tag: 'uncaughtException',
      pin: null,
      hostId: null,
      playerId: null,
      meta: { error: message, stack: err && err.stack },
      createdAt: new Date()
    }))
    .catch(() => {});
  // Correu d'alerta (si n'hi ha de configurades), dins del mateix marge abans d'eixir.
  const alert = mailAlerts.handleError({ level: 'error', tag: 'uncaughtException', message: 'uncaughtException', error: message, stack: err && err.stack, timestamp: new Date().toISOString() });
  Promise.race([Promise.all([persist, alert]), new Promise((resolve) => setTimeout(resolve, 3000))]).finally(() => {
    process.exit(1);
  });
});
io.on('error', (err) => {
  logger.error('socket-io-error', { tag: 'socket-io-error', ...errFields(err) });
});
io.engine.on('connection_error', (err) => {
  const url = err && err.req && err.req.url ? String(err.req.url) : '';
  const transportMatch = /[?&]transport=(\w+)/.exec(url);
  // Sin IP ni cabeceras completas: solo el código de error, el transporte y la familia del navegador.
  const ua = err && err.req && err.req.headers ? String(err.req.headers['user-agent'] || '') : '';
  const browser = /(Edg|OPR|Firefox|Chrome|CriOS|FxiOS|Safari)\//.exec(ua);
  logger.error('socket-connection-error', {
    tag: 'socket-connection-error', ...errFields(err), code: err && err.code,
    transport: transportMatch ? transportMatch[1] : undefined, browser: browser ? browser[1] : undefined
  });
});
const PUBLIC_IMPORT_SOURCE_URL = (process.env.PUBLIC_IMPORT_SOURCE_URL || '').trim().replace(/\/+$/, '');
const APP_VERSION = require('../package.json').version;
const { readAppTag } = require('./appTag');
const APP_TAG = readAppTag();
// Commons al qual apunta el xip de compte. Per defecte el d'EduTicTac; un Commons
// local (LliureX) passa la seua adreça pública, p. ex. http://edutictac.local:8082.
const DEFAULT_COMMONS_URL = 'https://commons.edutictac.es';
const EDUTICTAC_COMMONS_URL = (() => {
  const raw = (process.env.EDUTICTAC_COMMONS_URL || '').trim();
  if (!raw) return DEFAULT_COMMONS_URL;
  try {
    const url = new URL(raw);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.origin + url.pathname.replace(/\/+$/, '');
  } catch (e) {}
  logEvent('config', { variable: 'EDUTICTAC_COMMONS_URL', problem: 'no és una URL http(s) vàlida', fallback: DEFAULT_COMMONS_URL }, 'warn');
  return DEFAULT_COMMONS_URL;
})();
// Pàgines amb el xip; la resta es servixen tal qual.
const CHIP_PAGES = {
  '/': 'index.html',
  '/index.html': 'index.html',
  '/inicio/': 'inicio/index.html',
  '/inicio/index.html': 'inicio/index.html',
  '/join.html': 'join.html',
  '/solo/': 'solo/index.html',
  '/solo/index.html': 'solo/index.html',
  '/multiplayer/': 'multiplayer/index.html',
  '/multiplayer/index.html': 'multiplayer/index.html',
  '/host/': 'host/index.html',
  '/host/index.html': 'host/index.html',
  '/player/': 'player/index.html',
  '/player/index.html': 'player/index.html',
  '/admin/stats': 'admin-stats.html',
  '/admin/logs': 'admin-logs.html',
  '/admin/sync': 'admin-sync.html'
};

// Stage: no s'indexa i, amb STAGE_DEV_KEY, només hi entren els desenvolupadors (la resta va a producció).
app.use(requestIdMiddleware);
app.use(stageNoIndex());
app.use(stageGate(process.env, async () => {
  const doc = await require('./data/repositories').getSettingsCollection().then(c => c.findOne({ _id: 'ui' }));
  return doc ? { enabled: doc.stageRedirectEnabled } : {};
}, req => new Promise(resolve => sessionMiddleware(req, null, () => resolve(req.user || null)))));

// Body parsers (bump limit to allow quizzes con recursos más pesados)
// Paquet SCORM: /solo/?scorm=1 es pot incrustar en un LMS (CSP frame-ancestors, veure csp.js);
// SCORM_FRAME_ANCESTORS opcional limita els orígens. El remat, X-Frame-Options, només cau en eixa ruta.
const SCORM_FRAME_ANCESTORS = parseOrigins(process.env.SCORM_FRAME_ANCESTORS);
app.use(helmet({
  contentSecurityPolicy: cspOptions(EDUTICTAC_COMMONS_URL, process.env.CSP_REPORT_ONLY === 'true', SCORM_FRAME_ANCESTORS),
  crossOriginEmbedderPolicy: false
}));
app.use((req, res, next) => {
  if (isScormSolo(req)) res.removeHeader('X-Frame-Options');
  next();
});
app.use(express.json({ limit: BODY_LIMIT }));
app.use(express.urlencoded({ extended: true, limit: BODY_LIMIT }));
// stageNoticeVisible: «Prova les novetats d'EduHoot» a la biblioteca. Per defecte es veu (true);
// l'admin ho canvia amb POST /api/admin/settings/stage-notice i val per a tots els usuaris.
app.get('/api/env', async (req, res) => {
  let stageNoticeVisible = true;
  try {
    const settings = await require('./data/repositories').getSettingsCollection();
    const doc = await settings.findOne({ _id: 'ui' });
    if (doc && doc.stageNoticeVisible === false) stageNoticeVisible = false;
  } catch (err) {
    // Sense base de dades, l'avís es veu: mai bloquejar la pàgina.
  }
  res.set('Cache-Control', 'no-cache');
  res.json({ env: process.env.NODE_ENV || '', stageNoticeVisible });
});
// Versió de la imatge desplegada (package.json) i, si en té, la tag amb
// la qual es va publicar (p. ex. stage-2026.11.04-1), per al peu de pàgina.
app.get('/api/version', (req, res) => {
  res.set('Cache-Control', 'no-cache');
  // En dev el commit canvia sense reiniciar el servidor: es torna a llegir a cada petició.
  res.json({ version: APP_VERSION, tag: process.env.NODE_ENV === 'development' ? readAppTag() : APP_TAG });
});
app.get('/manifest.webmanifest', (req, res) => {
  res.type('application/manifest+json');
  res.set('Cache-Control', 'no-cache, must-revalidate, max-age=0');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  res.sendFile(path.join(publicPath, 'manifest.webmanifest'));
});
function withCommonsUrl(html) {
  return EDUTICTAC_COMMONS_URL === DEFAULT_COMMONS_URL ? html : html.split(DEFAULT_COMMONS_URL).join(EDUTICTAC_COMMONS_URL);
}
app.get(Object.keys(CHIP_PAGES), (req, res, next) => {
  if (EDUTICTAC_COMMONS_URL === DEFAULT_COMMONS_URL) return next();
  fs.readFile(path.join(publicPath, CHIP_PAGES[req.path]), 'utf8', (err, html) => {
    if (err) return next();
    res.set('Cache-Control', 'no-store');
    res.type('html').send(withCommonsUrl(html));
  });
});
app.get(['/create', '/create/', '/create/index.html'], (req, res) => {
  const config = googleOAuthConfig(req);
  const googleEnabled = !!(config.clientId && config.clientSecret);
  fs.readFile(path.join(publicPath, 'create', 'index.html'), 'utf8', (err, html) => {
    if (err) return res.status(500).send('Internal error');
    const page = withCommonsUrl(html);
    const out = googleEnabled
      ? page.replace('id="new-user-signin" class="signin-callout hidden"', 'id="new-user-signin" class="signin-callout"')
      : page;
    res.set('Cache-Control', 'no-cache, must-revalidate, max-age=0');
    res.type('html').send(out);
  });
});
// Páginas de desarrollo y maquetas (/dev):
// - desarrollo: se sirven sin sesión;
// - stage (NODE_ENV=staging): solo con sesión de rol admin;
// - producción: 404.
// Va antes de los ficheros estáticos.
if (process.env.NODE_ENV === 'staging') {
  const requireAdminPage = (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (!req.user) return res.status(401).type('text').send('Cal una sessió d\'administració. Entra amb el xip d\'EduTicTac.');
    if (req.user.role !== 'admin') return res.status(403).type('text').send('Cal el rol d\'administració.');
    return next();
  };
  // La entrada rápida de desarrollo no existe en stage, ni siquiera para admin.
  app.use('/dev/login', (req, res) => res.status(404).type('text').send('Not found'));
  app.use('/dev', sessionMiddleware, requireAdminPage, express.static(path.join(publicPath, 'dev')));
} else if (process.env.NODE_ENV !== 'development') {
  app.use('/dev', (req, res) => res.status(404).type('text').send('Not found'));
}
// /promo: descàrrega de materials (PNG/PDF de public/promo/, llistats en calent).
app.use(require('./routes/promoPage')({ publicPath }));
// «Deures» i «Partides»: només amb sessió d'editor o admin (abans dels estàtics).
app.use(['/create/homework', '/create/partidas'], sessionMiddleware, require('./services/teacherPages')({ authentikConfigured }));
// Imágenes de los quizzes: públicas y con nombre de hash. Otros entornos (p. ej. dev o stage con un quiz sincronizado
// sin incluir las imágenes) y los paquetes exportados las enlazan con su URL completa, así que se pueden incrustar
// desde otro origen (sin esto, la cabecera same-origin por defecto las bloquea y salen rotas).
app.use('/uploads/quiz-images', express.static(QUIZ_IMAGES_DIR, {
  fallthrough: true,
  maxAge: '1h',
  setHeaders: (res) => res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
}));
app.use(express.static(publicPath, {
  etag: true,
  lastModified: true,
  setHeaders: (res, filePath) => {
    const lower = (filePath || '').toLowerCase();
    const isHtml = lower.endsWith('.html');

    // Permitir carga de recursos desde el mismo origen y contextos embebidos
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    // HTML: evitar caché para que los cambios se reflejen al recargar.
    if (isHtml) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      return;
    }

    // Assets: permitir caché pero forzar revalidación (evita quedarse con JS/CSS antiguos).
    res.setHeader('Cache-Control', 'no-cache, must-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
}));
app.use(sessionMiddleware);

if (require.main === module) {
  server.listen(PORT, HOST, () => {
    console.log('Server started on ' + HOST + ':' + PORT);
    logEvent('server-start', { version: APP_VERSION, imageTag: APP_TAG, node: process.version, nodeEnv: process.env.NODE_ENV || '', port: PORT });
    mailAlerts.setContext({ version: APP_VERSION, imageTag: APP_TAG });
    mailAlerts.start();
    // Contadores de la biblioteca atrasados respecto al registro de partidas: se suben hasta él (nunca se bajan).
    require('./services/quizStatsRepair')(require('./data/repositories')).reconcile()
      .then((n) => { if (n) logger.info('Contadores de la biblioteca corregidos', { tag: 'quiz-stats-repair', quizzes: n }); })
      .catch((err) => logger.error('No se pudieron revisar los contadores de la biblioteca', { tag: 'quiz-stats-repair', error: err && err.message }));
  });
  // Parada ordenada (docker stop / despliegue): deja constancia de cuántas partidas se interrumpen y sale.
  let shuttingDown = false;
  ['SIGTERM', 'SIGINT'].forEach((signal) => process.on(signal, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    logEvent('server-shutdown', { signal, activeGames: games.games.length, connectedPlayers: players.players.length }, 'warn');
    // Antes de salir: las partidas «A su ritmo» en curso se guardan al momento (sin esperar a su debounce de 2 s),
    // con un tope para no retrasar la parada, y un margen corto para el log de Mongo, que es asíncrono.
    const flush = typeof liveControl.flushLiveStore === 'function' ? liveControl.flushLiveStore() : Promise.resolve();
    Promise.race([flush.catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3000))])
      .then(() => setTimeout(() => process.exit(0), 800));
  }));
}

app.use(createGamesRouter({ games, players, finishedSessionReports, liveSessionToCsv, FINISHED_SESSION_REPORT_DIR, buildReportFileName }));

app.use('/api/player-auth', createPlayerAuthRouter({ commons, authRateLimiter }));

// Deures asíncrons (feature 1). `buildQuestions` es el mismo que usa la partida en directo
// (la factoría no abre sockets: io no se usa al construir las preguntas).
const homeworkService = require('./services/homework')({
  getHomeworksCollection: require('./data/repositories').getHomeworksCollection,
  getHomeworkAttemptsCollection: require('./data/repositories').getHomeworkAttemptsCollection,
  buildQuestions: require('./sockets/gameHelpers')({ io: null, games, players, cleanImportedText }).buildQuestions
});
app.use(require('./routes/homework')({ homework: homeworkService, requireRole, findGameById, canUseQuiz, liveSessionToCsv, buildReportFileName }));
app.use(require('./routes/gameHistory')({ gameHistory: gameHistoryService, liveControl, findGameById, canUseQuiz }));

app.use(createAdminRouter({
  requireRole,
  sanitizeImportedQuiz,
  buildQuizDoc,
  currentVisibility,
  games,
  players,
  mirrorKahootImage,
  mirrorExternalImage,
  PUBLIC_IMPORT_SOURCE_URL,
  publicPath
}));

app.use(createAdminSyncRouter({ requireRole, appVersion: APP_VERSION, imagesDir: QUIZ_IMAGES_DIR }));

app.use(createQuizzesRouter({
  findGameById,
  canUseQuiz,
  canManageQuiz,
  canCloneQuiz,
  isMultiplayerFreeTypeQuestion,
  cleanImportedText,
  cleanMetaText,
  normalizeTags,
  normalizeQuestions,
  normalizeVisibility,
  currentVisibility,
  normalizeAllowClone,
  normalizeSoloName,
  ownerTokenFromReq,
  parseTagQuery,
  matchesTags,
  selectQuizzesForUser,
  getEphemeralQuiz,
  isEphemeralExpired,
  isLocalQuizId,
  saveEphemeralQuiz,
  persistEphemeralQuiz,
  deleteEphemeralQuiz,
  buildQuizDoc,
  nextGameId,
  toFiniteNumber,
  requireResourcesIntegration,
  getTopSoloScores,
  enqueueSoloScore,
  variantFromInput,
  incrementQuizStats,
  extractKahootId,
  mapKahootQuestions,
  mirrorKahootImage,
  commons,
  quizToCsv,
  quizToMoodleXml,
  slugifyForFilename,
  buildQuizCsvFileName,
  GLOBAL_OWNER_ID,
  GLOBAL_OWNER_EMAIL,
  PUBLIC_IMPORT_SOURCE_URL
}));

registerSocketHandlers(io, {
  liveControl,
  gameHistory: gameHistoryService,
  getLiveGamesCollection: require('./data/repositories').getLiveGamesCollection,
  games,
  players,
  sessions,
  parseCookies,
  authentikOnly,
  cleanImportedText,
  findGameById,
  canUseQuiz,
  cacheFinishedSessionReport,
  incrementQuizStats,
  commons,
  nextGameId,
  normalizeQuestions,
  normalizeTags,
  normalizeVisibility,
  normalizeAllowClone,
  GLOBAL_OWNER_ID,
  GLOBAL_OWNER_EMAIL,
  normalizeSoloName,
  normalizePlayerName,
  getSubmissionScoreRatio,
  calculateQuestionScore,
  selectQuizzesForUser
});

app.use(createAuthRouter({
  requireRole,
  authRateLimiter,
  authentikOnly,
  hashPassword,
  verifyPassword,
  setPasswordFields,
  hashResetToken,
  googleOAuthConfig,
  authentikConfigured,
  authentikEndpoints,
  cleanupOauthStates,
  base64Url,
  sanitizeRedirectTarget,
  authentikCallbackUrl,
  exchangeAuthentikCode,
  fetchAuthentikProfile,
  findOrCreateAuthentikUser,
  exchangeGoogleCode,
  fetchGoogleProfile,
  findOrCreateGoogleUser,
  oauthStates,
  authentikOauthStates,
  AUTHENTIK_CLIENT_ID,
  AUTHENTIK_CLIENT_SECRET,
  AUTHENTIK_SCOPE,
  AUTHENTIK_OAUTH_STATE_TTL_MS,
  GOOGLE_OAUTH_STATE_TTL_MS,
  GOOGLE_OAUTH_SCOPE,
  GOOGLE_OAUTH_AUTH_URL
}));

// Accés ràpid amb els usuaris de prova; només existix en desenvolupament.
if (process.env.NODE_ENV === 'development') {
  app.use(require('./routes/devLogin')({ authentikConfigured }));
}

// 404: a las páginas (GET que acepta HTML) se les sirve public/404.html con estado 404;
// la API, los sockets y lo demás siguen respondiendo con el 404 por defecto.
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io')) return next();
  if (!req.accepts('html')) return next();
  res.set('Cache-Control', 'no-cache');
  return res.status(404).sendFile(path.join(publicPath, '404.html'));
});

// Fallback para errores de rutas no capturados
app.use((err, req, res, next) => {
  logger.error('express-error', { tag: 'express-error', ...errFields(err), path: req && req.path, reqId: res && res.getHeader ? res.getHeader('X-Request-Id') : undefined });
  if (res.headersSent) return next(err);
  return res.status(500).json({ error: 'Error interno. Inténtalo de nuevo.' });
});

// Exportaciones para tests (no alteran el arranque en producción).
module.exports = {
  app,
  server,
  io,
  mongoClient,
  extractKahootId,
  isEphemeralExpired,
  normalizeEphemeralQuiz,
  calculateQuestionScore,
  isSubmissionCorrect,
  getSubmissionScoreRatio,
  normalizeSoloName,
  normalizePlayerName,
  cleanMetaText,
  sanitizeRedirectTarget,
  hashPassword,
  hashResetToken,
  setPasswordFields,
  normalizeQuizId,
  buildQuizDoc,
  sessions,
  oauthStates,
  games,
  players,
  finishedSessionReports,
  liveSessionToCsv,
  cacheFinishedSessionReport,
  buildReportFileName
};
