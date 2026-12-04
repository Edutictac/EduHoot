// Modo autoritme con sockets REALES: servidor arrancado en un puerto, MongoDB en memoria y
// clientes Socket.IO por red local (anfitrión y alumnos). Juega partidas completas y comprueba
// el cableado entre piezas (redirección, eventos, puntuación, cierre, informe), que los tests
// con sockets simulados no pueden ver.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { io: connectClient } = require('socket.io-client');

let mongod;
let httpServer;
let baseUrl;
let mongoClient;
let games;
let quizId;
const clients = [];

before(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_URL = mongod.getUri();
  process.env.EDUHOOT_RESOURCES_TOKEN = 'test-catalogue-token';
  process.env.PUBLIC_IMPORT_SOURCE_URL = 'https://catalogue.example';
  let server;
  ({ server, mongoClient, games } = require('../../server/server.js'));
  // El `server` exportado es el que lleva Socket.IO (app.listen crearía otro sin él).
  httpServer = server.listen(0, '127.0.0.1');
  await new Promise((resolve) => httpServer.on('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;

  // Quiz público de 3 preguntas (la correcta es siempre la 2.ª opción salvo la última, que es la 1.ª).
  const items = [{ id: 4242, name: 'Quiz de sockets', tags: [], questions: [
    { question: 'P1', answers: ['a', 'b', 'c', 'd'], correct: 2 },
    { question: 'P2', answers: ['a', 'b', 'c', 'd'], correct: 2 },
    { question: 'P3', answers: ['a', 'b', 'c', 'd'], correct: 1 }
  ] }];
  const res = await fetch(`${baseUrl}/api/integrations/recursos/import-catalog`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-catalogue-token' },
    body: JSON.stringify({ items })
  });
  assert.equal(res.status, 200);
  const list = await (await fetch(`${baseUrl}/api/public-quizzes`)).json();
  quizId = list.find((q) => q.name === 'Quiz de sockets').id;
});

after(async () => {
  clients.forEach((c) => c.close());
  // Los cierres llegan al servidor de forma asíncrona y programan temporizadores: se espera antes de limpiarlos.
  await new Promise((r) => setTimeout(r, 300));
  (games.games || []).forEach((g) => { if (g.cleanupTimer) clearTimeout(g.cleanupTimer); if (g.hostDisconnectTimer) clearTimeout(g.hostDisconnectTimer); });
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  if (mongoClient) await mongoClient.close().catch(() => {});
  if (mongod) await mongod.stop();
});

// Cliente que guarda todos los eventos recibidos; `next(evento)` espera el siguiente sin consumir antes.
function connect() {
  return new Promise((resolve, reject) => {
    const socket = connectClient(baseUrl, { transports: ['websocket'], reconnection: false, forceNew: true });
    socket.log = [];
    socket.cursor = {};
    socket.onAny((event, ...args) => { socket.log.push({ event, args }); });
    socket.next = (event, timeoutMs = 4000) => new Promise((res, rej) => {
      const started = Date.now();
      (function poll() {
        const from = socket.cursor[event] || 0;
        const idx = socket.log.findIndex((e, i) => i >= from && e.event === event);
        if (idx >= 0) { socket.cursor[event] = idx + 1; return res(socket.log[idx].args); }
        if (Date.now() - started > timeoutMs) return rej(new Error(`Sin «${event}» a tiempo. Recibidos: ${socket.log.map((e) => e.event).join(', ')}`));
        setTimeout(poll, 15);
      })();
    });
    socket.count = (event) => socket.log.filter((e) => e.event === event).length;
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', reject);
    clients.push(socket);
  });
}


// Espía del logger: guarda lo registrado sin quitar el log real.
const logged = [];
function spy() {
  const { logger } = require('../../server/logger');
  ['info', 'warn', 'error', 'debug'].forEach((lvl) => {
    const orig = logger[lvl].bind(logger);
    logger[lvl] = (msg, meta) => { logged.push({ lvl, msg, meta }); return orig(msg, meta); };
  });
}
const byTag = (tag) => logged.filter((e) => e.meta && e.meta.tag === tag);
async function waitFor(fn, ms = 3000) {
  const t = Date.now();
  while (Date.now() - t < ms) { const v = fn(); if (v) return v; await new Promise((r) => setTimeout(r, 20)); }
  throw new Error('Condición no cumplida a tiempo');
}

test('logs de diagnóstico: unión rechazada, partida creada con su modo y caída del anfitrión', async () => {
  spy();
  const host = await connect();
  host.emit('host-join', { id: quizId });
  const [{ pin }] = await host.next('showGamePin');

  const created = byTag('host-join').find((e) => String(e.meta.pin) === String(pin));
  assert.equal(created.meta.gameMode, 'live');
  assert.equal(created.meta.ghostMode, false);

  // Nombre repetido: la unión se rechaza y queda el motivo.
  const a = await connect();
  a.emit('player-join', { pin: String(pin), name: 'Ana', icon: '🦊', token: 't1' });
  await a.next('playerJoinAck');
  const b = await connect();
  b.emit('player-join', { pin: String(pin), name: 'Ana', icon: '🦊', token: 't2' });
  await b.next('playerJoinRejected');
  const rejected = byTag('join-rejected').find((e) => String(e.meta.pin) === String(pin));
  assert.equal(rejected.meta.reason, 'nameTaken');

  // Se sale con «playerLeave» para no dejar temporizadores de reconexión (40 s) que alarguen el test.
  a.emit('playerLeave');
  await waitFor(() => byTag('player-leave').find((e) => String(e.meta.pin) === String(pin)));

  // El anfitrión se cae: host-disconnect con el motivo de socket.io.
  host.close();
  const down = await waitFor(() => byTag('host-disconnect').find((e) => String(e.meta.pin) === String(pin)));
  assert.ok(down.meta.reason);
  assert.equal(down.meta.gameMode, 'live');
  assert.ok(down.meta.graceMs > 0);
});

test('toma de control por PIN: un alumno no puede quedarse con una partida con el anfitrión conectado', async () => {
  const host = await connect();
  host.emit('host-join', { id: quizId });
  const [{ pin }] = await host.next('showGamePin');
  const intruder = await connect();
  intruder.emit('host-join-game', { id: 'otro-id', pin: String(pin) });
  await intruder.next('noGameFound');
  const game = games.getGameByPin(String(pin));
  assert.equal(game.hostId, host.id, 'el anfitrión sigue siendo el mismo');
  // Tampoco por el atajo de startGame con el PIN.
  intruder.emit('startGame', { pin: String(pin), mode: 'selfPaced' });
  await intruder.next('noGameFound');
  assert.equal(games.getGameByPin(String(pin)).hostId, host.id);
  // El propio anfitrión (que conoce su id anterior) sí puede volver a entrar con otro socket.
  const back = await connect();
  back.emit('host-join-game', { id: host.id, pin: String(pin) });
  await waitFor(() => games.getGameByPin(String(pin)).hostId === back.id);
});

test('descarga del informe en vivo: queda registrada con el resultado y el motivo del rechazo', async () => {
  const host = await connect();
  host.emit('host-join', { id: quizId });
  const [{ pin }] = await host.next('showGamePin');
  // Anfitrión anónimo: la partida no se guardará en «Partidas» y el log lo dice.
  assert.equal(byTag('host-join').find((e) => String(e.meta.pin) === String(pin)).meta.loggedIn, false);

  const denied = await fetch(`${baseUrl}/api/live-games/${pin}/report.csv?hostId=otro-id`);
  assert.equal(denied.status, 403);
  const deniedLog = await waitFor(() => byTag('report-download').find((e) => String(e.meta.pin) === String(pin) && e.meta.outcome === 'denied'));
  assert.equal(deniedLog.meta.reason, 'host-mismatch');
  assert.equal(deniedLog.meta.status, 403);
  assert.equal(deniedLog.lvl, 'warn');

  const missing = await fetch(`${baseUrl}/api/live-games/${pin}/report.csv`);
  assert.equal(missing.status, 400);
  await waitFor(() => byTag('report-download').find((e) => String(e.meta.pin) === String(pin) && e.meta.reason === 'missing-params'));

  const ok = await fetch(`${baseUrl}/api/live-games/${pin}/report.csv?hostId=${encodeURIComponent(host.id)}`);
  assert.equal(ok.status, 200);
  const okLog = await waitFor(() => byTag('report-download').find((e) => String(e.meta.pin) === String(pin) && e.meta.outcome === 'ok'));
  assert.equal(okLog.meta.source, 'live');
  host.emit('hostLeave');
  host.close();
});
