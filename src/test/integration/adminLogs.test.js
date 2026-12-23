const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;
let httpServer;
let baseUrl;
let app;
let mongoClient;
let logger;

before(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_URL = mongod.getUri();
  ({ app, mongoClient } = require('../../server/server.js'));
  ({ logger } = require('../../server/logger'));
  httpServer = app.listen(0);
  await new Promise((resolve) => httpServer.on('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

after(async () => {
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  if (mongoClient) await mongoClient.close().catch(() => {});
  if (mongod) await mongod.stop();
});

function request(path, options = {}) {
  return fetch(`${baseUrl}${path}`, options);
}

function cookieHeader(res) {
  const cookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return cookies
    .map((c) => c.split(';')[0])
    .filter((c) => c.startsWith('sessionId='))
    .join('; ');
}

const ADMIN = { email: 'admin-logs@test.local', password: 'secret123', nickname: 'Admin Logs Test' };

async function loginAsAdmin() {
  await request('/api/auth/bootstrap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ADMIN)
  });
  const login = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN.email, password: ADMIN.password })
  });
  assert.equal(login.status, 200);
  return cookieHeader(login);
}

test('GET /api/admin/logs y /api/admin/settings/logging exigen rol admin', async () => {
  assert.equal((await request('/api/admin/logs')).status, 401);
  assert.equal((await request('/api/admin/settings/logging')).status, 401);
});

test('GET/POST /api/admin/settings/logging: valores por defecto, validación y actualización', async () => {
  const cookie = await loginAsAdmin();
  const headers = { Cookie: cookie };

  const initial = await request('/api/admin/settings/logging', { headers });
  assert.equal(initial.status, 200);
  const initialJson = await initial.json();
  assert.equal(initialJson.data.level, 'info');
  assert.equal(initialJson.data.cappedSizeBytes, 10 * 1024 * 1024);

  const invalidLevel = await request('/api/admin/settings/logging', {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, headers),
    body: JSON.stringify({ level: 'verbose' })
  });
  assert.equal(invalidLevel.status, 400);

  const tooSmall = await request('/api/admin/settings/logging', {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, headers),
    body: JSON.stringify({ cappedSizeBytes: 100 })
  });
  assert.equal(tooSmall.status, 400);

  const update = await request('/api/admin/settings/logging', {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, headers),
    body: JSON.stringify({ level: 'debug', cappedSizeBytes: 5 * 1024 * 1024 })
  });
  assert.equal(update.status, 200);

  const after1 = await request('/api/admin/settings/logging', { headers });
  const after1Json = await after1.json();
  assert.equal(after1Json.data.level, 'debug');
  assert.equal(after1Json.data.cappedSizeBytes, 5 * 1024 * 1024);

  const stats = await mongoClient.db('kahootDB').command({ collStats: 'appLogs' });
  assert.equal(stats.capped, true);
  assert.equal(stats.maxSize, 5 * 1024 * 1024);
});

test('appLogs: sigue siendo capped y la consulta por defecto del visor usa el índice de fecha, sin ordenar en memoria', async () => {
  await loginAsAdmin();
  const logs = mongoClient.db('kahootDB').collection('appLogs');
  const stats = await mongoClient.db('kahootDB').command({ collStats: 'appLogs' });
  assert.equal(stats.capped, true);
  const indexes = await logs.indexes();
  const byDate = indexes.find((i) => i.name === 'createdAt_desc');
  assert.ok(byDate, 'falta el índice createdAt_desc');
  assert.deepEqual(byDate.key, { createdAt: -1, _id: -1 });
  const plan = JSON.stringify((await logs.find({}).sort({ createdAt: -1, _id: -1 }).limit(101).explain('queryPlanner')).queryPlanner.winningPlan);
  assert.match(plan, /IXSCAN/);
  assert.doesNotMatch(plan, /"stage":"SORT"/);
});

test('Alertas por correo: sin ALERT_MAIL_TO constan como no configuradas, se validan y la prueba se rechaza', async () => {
  const cookie = await loginAsAdmin();
  const headers = { Cookie: cookie };
  const json = Object.assign({ 'Content-Type': 'application/json' }, headers);

  const initial = await (await request('/api/admin/settings/logging', { headers })).json();
  assert.deepEqual(initial.data.alerts, { configured: false, recipients: [], enabled: true, level: 'warn' });

  const badLevel = await request('/api/admin/settings/logging', { method: 'POST', headers: json, body: JSON.stringify({ alertsLevel: 'info' }) });
  assert.equal(badLevel.status, 400);
  const badEnabled = await request('/api/admin/settings/logging', { method: 'POST', headers: json, body: JSON.stringify({ alertsEnabled: 'sí' }) });
  assert.equal(badEnabled.status, 400);

  const update = await request('/api/admin/settings/logging', { method: 'POST', headers: json, body: JSON.stringify({ alertsEnabled: false, alertsLevel: 'error' }) });
  assert.equal(update.status, 200);
  const after = await (await request('/api/admin/settings/logging', { headers })).json();
  assert.equal(after.data.alerts.enabled, false);
  assert.equal(after.data.alerts.level, 'error');
  const doc = await mongoClient.db('kahootDB').collection('appSettings').findOne({ _id: 'logging' });
  assert.equal(doc.alertsEnabled, false);
  assert.equal(doc.alertsLevel, 'error');

  assert.equal((await request('/api/admin/settings/logging/test-alert', { method: 'POST', headers })).status, 409);
  assert.equal((await request('/api/admin/settings/logging/test-alert', { method: 'POST' })).status, 401);

  await request('/api/admin/settings/logging', { method: 'POST', headers: json, body: JSON.stringify({ alertsEnabled: true, alertsLevel: 'warn' }) });
});

test('GET /api/admin/logs filtra por nivel, pin y texto libre', async () => {
  const cookie = await loginAsAdmin();
  const headers = { Cookie: cookie };

  logger.info('Partida iniciada en pin A', { tag: 'game-start', pin: 'AAAAAA', hostId: 'hostA' });
  logger.error('Fallo crítico en pin B', { tag: 'playerAnswer', pin: 'BBBBBB', hostId: 'hostB' });
  logger.warn('Jugador reconectado sin token resolt, fila reutilitzada pel nom', { tag: 'player-rejoin-stale', pin: 'CCCCCC', hostId: 'hostC', name: 'Oscar' });
  await new Promise((resolve) => setTimeout(resolve, 200)); // el transport escribe de forma asíncrona

  const byLevel = await request('/api/admin/logs?level=error', { headers });
  const byLevelJson = await byLevel.json();
  assert.ok(byLevelJson.data.every((row) => row.level === 'error'));
  assert.ok(byLevelJson.data.some((row) => row.pin === 'BBBBBB'));

  const byPin = await request('/api/admin/logs?pin=AAAAAA', { headers });
  const byPinJson = await byPin.json();
  assert.ok(byPinJson.data.length >= 1);
  assert.ok(byPinJson.data.every((row) => row.pin === 'AAAAAA'));

  // El PIN real del juego se guarda como número (Math.floor(...) en
  // hostEvents.js), no como texto: el filtro debe encontrarlo igual aunque
  // llegue como string desde la query string de la URL.
  logger.info('Partida iniciada en pin numérico', { tag: 'game-start', pin: 424242, hostId: 'hostNum' });
  await new Promise((resolve) => setTimeout(resolve, 150));
  const byNumericPin = await request('/api/admin/logs?pin=424242', { headers });
  const byNumericPinJson = await byNumericPin.json();
  assert.ok(byNumericPinJson.data.some((row) => row.pin === 424242));

  const byText = await request('/api/admin/logs?q=cr%C3%ADtico', { headers });
  const byTextJson = await byText.json();
  assert.ok(byTextJson.data.some((row) => row.pin === 'BBBBBB'));
  assert.ok(byTextJson.data.every((row) => row.pin !== 'AAAAAA'));

  // El texto libre también debe encontrar datos guardados solo en `meta`
  // (p. ej. el nombre del alumnado), no solo en message/tag.
  const byName = await request('/api/admin/logs?q=Oscar', { headers });
  const byNameJson = await byName.json();
  assert.ok(byNameJson.data.some((row) => row.pin === 'CCCCCC'));
  assert.ok(byNameJson.data.every((row) => row.pin !== 'AAAAAA' && row.pin !== 'BBBBBB'));

  const byTag = await request('/api/admin/logs?tag=player-rejoin-stale', { headers });
  const byTagJson = await byTag.json();
  assert.ok(byTagJson.data.length >= 1);
  assert.ok(byTagJson.data.every((row) => row.tag === 'player-rejoin-stale'));
});

test('GET /api/admin/logs: «Carregar més» amb before/beforeId, sense repetir ni saltar files', async () => {
  const cookie = await loginAsAdmin();
  const headers = { Cookie: cookie };
  for (let i = 0; i < 7; i++) logger.info('Paginació ' + i, { tag: 'pagina-test', pin: 'PAG' });
  await new Promise((resolve) => setTimeout(resolve, 300));

  const seen = [];
  let url = '/api/admin/logs?tag=pagina-test&limit=3';
  let pages = 0;
  for (;;) {
    const res = await request(url, { headers });
    const json = await res.json();
    seen.push(...json.data.map((row) => row.message));
    pages++;
    if (!json.hasMore) break;
    const last = json.data[json.data.length - 1];
    url = `/api/admin/logs?tag=pagina-test&limit=3&before=${encodeURIComponent(last.createdAt)}&beforeId=${last._id}`;
  }
  assert.equal(pages, 3);
  assert.equal(seen.length, 7);
  assert.equal(new Set(seen).size, 7);
  assert.deepEqual(seen, [6, 5, 4, 3, 2, 1, 0].map((i) => 'Paginació ' + i));
});

test('GET /api/admin/logs?q= encuentra por hostId y playerId', async () => {
  const cookie = await loginAsAdmin();
  const headers = { Cookie: cookie };

  logger.info('Expulsió de prova', { tag: 'player-kick', pin: 'DDDDDD', hostId: 'host-Zq81', playerId: 'player-Xw42' });
  logger.info('Altra entrada sense relació', { tag: 'game-start', pin: 'EEEEEE', hostId: 'host-Other' });
  await new Promise((resolve) => setTimeout(resolve, 200));

  const byHost = await (await request('/api/admin/logs?q=host-Zq81', { headers })).json();
  assert.ok(byHost.data.some((row) => row.pin === 'DDDDDD'));
  assert.ok(byHost.data.every((row) => row.pin !== 'EEEEEE'));

  const byPlayer = await (await request('/api/admin/logs?q=player-Xw42', { headers })).json();
  assert.ok(byPlayer.data.some((row) => row.pin === 'DDDDDD'));
  assert.ok(byPlayer.data.every((row) => row.pin !== 'EEEEEE'));
});

test('GET /api/admin/logs: guarda el nombre del quiz y resuelve el de los logs antiguos por su id', async () => {
  const cookie = await loginAsAdmin();
  const headers = { Cookie: cookie };

  // Cuestionario existente: lo busca por id para los logs que solo traen el identificador.
  await mongoClient.db('kahootDB').collection('kahootGames').insertOne({ id: 4242, name: 'Quiz de prueba logs', questions: [] });

  // Log nuevo: el nombre se guarda en el propio log (válido aunque el quiz se renombre o borre).
  logger.info('Partida iniciada', { tag: 'game-start', pin: 'QQQQQ1', hostId: 'host-q1', quizId: 4242, quizName: 'Nombre del momento' });
  // Log antiguo: solo el id dentro de meta (como las subidas de ficheros) o sin nombre.
  logger.info('upload-csv:success', { tag: 'upload-csv:success', newId: 4242, count: 3 });
  logger.info('Partida iniciada', { tag: 'game-start', pin: 'QQQQQ2', hostId: 'host-q2', quizId: 9999999 });
  await new Promise((resolve) => setTimeout(resolve, 250));

  const body = await (await request('/api/admin/logs?limit=50', { headers })).json();
  const fresh = body.data.find((row) => row.pin === 'QQQQQ1');
  assert.equal(fresh.quizName, 'Nombre del momento');
  assert.equal(fresh.quizId, '4242');
  assert.equal(fresh.meta, null);

  const old = body.data.find((row) => row.tag === 'upload-csv:success' && row.meta && row.meta.newId === 4242);
  assert.equal(old.quizName, 'Quiz de prueba logs');
  assert.equal(old.quizId, '4242');

  const missing = body.data.find((row) => row.pin === 'QQQQQ2');
  assert.equal(missing.quizName, null);
  assert.equal(missing.quizId, '9999999');

  // Se puede buscar por el nombre del quiz.
  const byName = await (await request('/api/admin/logs?q=' + encodeURIComponent('Nombre del momento'), { headers })).json();
  assert.ok(byName.data.some((row) => row.pin === 'QQQQQ1'));
});
