// Partida en directe amb sockets REALS: talls de connexió, recàrregues, pauses i eixides enmig d'una pregunta.
// Cada prova té la seua partida i van en paral·lel (la compte arrere de 3 s de cada pregunta és real).
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { io: connectClient } = require('socket.io-client');

let mongod;
let httpServer;
let baseUrl;
let mongoClient;
let games;
let players;
let quizId;
const clients = [];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const QUESTIONS = [
  { question: 'Q1', answers: ['a', 'b', 'c', 'd'], correct: 1, time: 20 },
  { question: 'Q2', answers: ['a', 'b', 'c', 'd'], correct: 2, time: 20 },
  { question: 'Q3', answers: ['a', 'b', 'c', 'd'], correct: 3, time: 20 }
];

async function createQuiz(questions) {
  const res = await fetch(`${baseUrl}/api/quizzes/local`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Reconnexions', tags: ['proves'], visibility: 'unlisted', questions })
  });
  assert.equal(res.status, 200);
  return (await res.json()).id;
}

before(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_URL = mongod.getUri();
  process.env.EDUHOOT_RESOURCES_TOKEN = 'test-catalogue-token';
  process.env.PUBLIC_IMPORT_SOURCE_URL = 'https://catalogue.example';
  let server;
  ({ server, mongoClient, games, players } = require('../../server/server.js'));
  httpServer = server.listen(0, '127.0.0.1');
  await new Promise((resolve) => httpServer.on('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
  quizId = await createQuiz(QUESTIONS);
});

after(async () => {
  // Sense partides ni jugadors, tancar les connexions no programa cap marge de reconnexió (el procés acabaria tard).
  (games.games || []).forEach((g) => {
    [g.cleanupTimer, g.hostDisconnectTimer, g.gameData.questionStartTimer, g.gameData.questionOverEmitTimer].forEach(clearTimeout);
    if (g.gameData.autoAdvance) g.gameData.autoAdvance.cancel();
  });
  games.games = [];
  players.players = [];
  clients.forEach((c) => c.close());
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  if (mongoClient) await mongoClient.close().catch(() => {});
  if (mongod) await mongod.stop();
});

function connect() {
  return new Promise((resolve, reject) => {
    const socket = connectClient(baseUrl, { transports: ['websocket'], reconnection: false, forceNew: true });
    socket.log = [];
    socket.cursor = {};
    socket.onAny((event, ...args) => { socket.log.push({ event, args }); });
    socket.next = (event, timeoutMs = 6000) => new Promise((res, rej) => {
      const started = Date.now();
      (function poll() {
        const from = socket.cursor[event] || 0;
        const idx = socket.log.findIndex((e, i) => i >= from && e.event === event);
        if (idx >= 0) { socket.cursor[event] = idx + 1; return res(socket.log[idx].args); }
        if (Date.now() - started > timeoutMs) return rej(new Error(`Sense «${event}» a temps. Rebuts: ${socket.log.map((e) => e.event).join(', ')}`));
        setTimeout(poll, 15);
      })();
    });
    socket.count = (event) => socket.log.filter((e) => e.event === event).length;
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', reject);
    clients.push(socket);
  });
}

async function joinStudent(pin, name) {
  const s = await connect();
  s.token = `tok-${name}-${pin}`;
  s.emit('player-join', { pin: String(pin), name, icon: '🦊', token: s.token });
  await s.next('playerJoinAck');
  return s;
}

// Partida nova amb la pregunta 1 oberta.
async function startedGame(names, { id = quizId, options = {} } = {}) {
  const host = await connect();
  host.emit('host-join', { id });
  const [{ pin }] = await host.next('showGamePin');
  const students = [];
  for (const name of names) students.push(await joinStudent(pin, name));
  const game = games.getGameByPin(pin);
  // Marges curts: els temporitzadors de qui no torna no allarguen el procés de proves.
  game.timingOverrides = { playerReconnectSec: 8, hostReconnectSec: 8 };
  host.emit('startGame', { randomQuestions: false, randomAnswers: false, sendToStudents: true, pin: String(pin), ...options });
  await host.next('gameQuestions');
  for (const s of students) await s.next('playerQuestion');
  return { host, pin, students, game };
}

// L'alumne torna amb una altra connexió, com fa /player/game/ en connectar.
async function rejoinStudent(pin, old) {
  old.close();
  const s = await connect();
  s.token = old.token;
  s.emit('player-join-game', { pin: String(pin), token: old.token });
  return s;
}

async function rejoinHost(game, { beforeJoin } = {}) {
  const oldId = game.hostId;
  const host = await connect();
  if (beforeJoin) beforeJoin(host);
  host.emit('host-join-game', { id: oldId, pin: String(game.pin) });
  return host;
}

const scoreOf = (game, name) => players.getPlayers(game.hostId).find((p) => p.name === name).gameData.score;

describe('partida en directe: talls i recàrregues', { concurrency: true }, () => {
  test("l'amfitrió recarrega enmig de la pregunta: li queda el temps real i la classe no torna a començar-la", async () => {
    const { host, students: [ana, bruno], game } = await startedGame(['Ana', 'Bruno']);
    ana.emit('playerAnswer', 1);
    await ana.next('answerResult');
    game.gameData.questionStartedAt -= 8000; // com si hagueren passat 8 s
    host.close();
    const back = await rejoinHost(game);
    const [q] = await back.next('gameQuestions');
    assert.ok(q.time <= 12 && q.time >= 9, `temps restant, no els 20 s sencers: ${q.time}`);
    const [counts] = await back.next('updatePlayersAnswered');
    assert.deepEqual(counts, { playersInGame: 2, playersAnswered: 1 });
    await ana.next('hostReconnected');
    await wait(200);
    assert.equal(ana.count('playerQuestion'), 1, "a qui ja ha respost no se li reobri la pregunta");
    assert.equal(bruno.count('playerQuestion'), 1);
  });

  test("l'amfitrió recarrega amb els resultats en pantalla: els recupera i la classe no rep la pregunta", async () => {
    const { host, students: [ana], game } = await startedGame(['Ana']);
    ana.emit('playerAnswer', 1);
    await host.next('questionOver');
    await ana.next('questionOver');
    host.close();
    const back = await rejoinHost(game);
    await back.next('gameQuestions');
    const [list, meta] = await back.next('questionOver');
    assert.equal(list.length, 1);
    assert.deepEqual(meta.correctAnswers, [1]);
    await wait(200);
    assert.equal(ana.count('playerQuestion'), 1);
    back.emit('nextQuestion');
    const [q2] = await back.next('gameQuestions');
    assert.equal(q2.questionNumber, 2);
  });

  test("avanç automàtic: si l'amfitrió torna durant els resultats, el compte es reprén", async () => {
    const { host, students: [ana], game } = await startedGame(['Ana'], { options: { autoAdvanceSec: 3 } });
    ana.emit('playerAnswer', 1);
    await host.next('questionOver');
    host.close();
    await wait(3300); // l'avís d'avançar es perd: no hi ha amfitrió
    const back = await rejoinHost(game);
    await back.next('questionOver');
    await back.next('autoAdvanceStep');
  });

  test("el que l'amfitrió envia abans de tornar a entrar (cua de socket.io) no el trau de la partida", async () => {
    const { host, game } = await startedGame(['Ana']);
    host.close();
    const back = await rejoinHost(game, {
      beforeJoin: (s) => { s.emit('timeUp'); s.emit('skipQuestion'); s.emit('finishVideoLearning'); s.emit('nextQuestion'); }
    });
    await back.next('gameQuestions');
    assert.equal(back.count('noGameFound'), 0);
    assert.equal(game.gameData.question, 1);
  });

  test("una resposta enviada sense connexió no trau l'alumne: torna a tindre la pregunta", async () => {
    const { pin, students: [ana], game } = await startedGame(['Ana', 'Bruno']);
    ana.close();
    const back = await connect();
    back.emit('playerAnswer', 1); // la cua ix abans que «player-join-game»
    back.emit('player-join-game', { pin: String(pin), token: ana.token });
    await back.next('playerQuestion');
    assert.equal(back.count('noGameFound'), 0);
    back.emit('playerAnswer', 1);
    const [result] = await back.next('answerResult');
    assert.equal(result.outcome, 'correct');
    assert.ok(scoreOf(game, 'Ana') > 0);
  });

  test("l'alumne que recarrega després de respondre sap que ja ha respost, i en els resultats veu el seu", async () => {
    const { host, pin, students: [ana] } = await startedGame(['Ana', 'Bruno']);
    ana.emit('playerAnswer', 1);
    await ana.next('answerResult');
    const live = await rejoinStudent(pin, ana);
    const [q] = await live.next('playerQuestion');
    assert.equal(q.answered, true);
    host.emit('skipQuestion');
    await live.next('questionOver');
    const over = await rejoinStudent(pin, live);
    await over.next('questionOver');
    const events = over.log.map((e) => e.event);
    assert.ok(events.includes('answerResult'), 'ha de rebre el seu resultat');
    assert.ok(events.indexOf('playerQuestion') < events.indexOf('answerResult'));
    assert.ok(events.indexOf('answerResult') < events.indexOf('questionOver'));
    assert.equal(over.log.find((e) => e.event === 'answerResult').args[0].outcome, 'correct');
  });

  test('qui ix després de respondre no fa tancar la pregunta abans que responguen els altres', async () => {
    const { host, students: [ana, bruno, carla] } = await startedGame(['Ana', 'Bruno', 'Carla']);
    ana.emit('playerAnswer', 1);
    await ana.next('answerResult');
    ana.emit('playerLeave');
    await ana.next('playerLeft');
    bruno.emit('playerAnswer', 1);
    await bruno.next('answerResult');
    await wait(500);
    assert.equal(host.count('questionOver'), 0, 'falta Carla');
    carla.emit('playerAnswer', 1);
    assert.equal((await carla.next('answerResult'))[0].outcome, 'correct');
    await host.next('questionOver');
  });

  test("si l'única persona que faltava ix o és expulsada, la pregunta es tanca", async () => {
    const { host, students: [ana, bruno, carla], game } = await startedGame(['Ana', 'Bruno', 'Carla']);
    ana.emit('playerAnswer', 1);
    await ana.next('answerResult');
    bruno.emit('playerLeave');
    await bruno.next('playerLeft');
    host.emit('kick-player', { playerId: carla.id });
    await host.next('questionOver');
    assert.equal(game.gameData.questionLive, false);
  });

  test('qui torna passat el marge de reconnexió pot respondre la pregunta següent', async () => {
    const { host, pin, students: [ana, bruno], game } = await startedGame(['Ana', 'Bruno']);
    game.timingOverrides = { playerReconnectSec: 0 };
    ana.emit('playerAnswer', 2);
    await ana.next('answerResult');
    ana.close();
    await host.next('playersUpdated');
    bruno.emit('playerAnswer', 1);
    await host.next('questionOver');
    host.emit('nextQuestion');
    await host.next('gameQuestions');
    const back = await joinStudent(pin, 'Ana');
    back.emit('playerAnswer', 2);
    assert.equal((await back.next('answerResult'))[0].outcome, 'correct');
  });

  test("un alumne que no torna no buida la llista si mentrestant l'amfitrió ha reconnectat", async () => {
    const { host, students: [ana, bruno], game } = await startedGame(['Ana', 'Bruno']);
    game.timingOverrides = { playerReconnectSec: 1 };
    ana.close();
    host.close();
    const back = await rejoinHost(game);
    const [count] = await bruno.next('playersUpdated');
    assert.equal(count, 1);
    assert.deepEqual((await back.next('updatePlayerLobby'))[0].map((p) => p.name), ['Bruno']);
  });

  test('la pausa no resta punts ni temps de resposta', async () => {
    const { host, students: [ana], game } = await startedGame(['Ana', 'Bruno']);
    host.emit('timerSync', { time: 20, paused: true });
    await ana.next('timerSync');
    game.pausedAt -= 15000; // 15 s de pausa
    game.gameData.questionStartedAt -= 15000;
    host.emit('timerSync', { time: 20, paused: false });
    await ana.next('timerSync');
    ana.emit('playerAnswer', 1);
    await ana.next('answerResult');
    assert.ok(scoreOf(game, 'Ana') > 900, `punts: ${scoreOf(game, 'Ana')}`);
    const [entry] = players.getPlayers(game.hostId).find((p) => p.name === 'Ana').gameData.answerHistory;
    assert.ok(entry.elapsedMs < 3000, `temps: ${entry.elapsedMs}`);
  });

  test("l'amfitrió recarrega en pausa: la partida continua i es pot respondre", async () => {
    const { host, students: [ana], game } = await startedGame(['Ana', 'Bruno']);
    host.emit('timerSync', { time: 17, paused: true });
    await ana.next('timerSync');
    host.close();
    const back = await rejoinHost(game);
    const [q] = await back.next('gameQuestions');
    assert.ok(q.time >= 16 && q.time <= 17, `temps restant: ${q.time}`);
    const [sync] = await ana.next('timerSync');
    assert.equal(sync.paused, false);
    ana.emit('playerAnswer', 1);
    assert.equal((await ana.next('answerResult'))[0].outcome, 'correct');
  });

  test("+15 s: qui reconnecta rep el temps ampliat", async () => {
    const { host, pin, students: [ana] } = await startedGame(['Ana', 'Bruno']);
    host.emit('timerSync', { time: 34, paused: false });
    await ana.next('timerSync');
    const back = await rejoinStudent(pin, ana);
    const [q] = await back.next('playerQuestion');
    assert.ok(q.time >= 32 && q.time <= 34, `temps restant: ${q.time}`);
  });

  test('saltar durant la compte arrere no torna a obrir la pregunta saltada', async () => {
    const { host, students: [ana], game } = await startedGame(['Ana']);
    ana.emit('playerAnswer', 1);
    await host.next('questionOver');
    host.emit('nextQuestion');
    await host.next('questionCountdown');
    host.emit('skipQuestion');
    await host.next('questionOver');
    await wait(3300);
    assert.equal(game.gameData.questionLive, false);
    assert.equal(ana.count('playerQuestion'), 1);
  });

  test('una resposta que arriba després de saltar la primera pregunta no la torna a obrir', async () => {
    const { host, students: [ana], game } = await startedGame(['Ana', 'Bruno']);
    host.emit('skipQuestion');
    await host.next('questionOver');
    ana.emit('playerAnswer', 1);
    assert.equal((await ana.next('answerRejected'))[0].reason, 'question-not-live');
    assert.equal(game.gameData.questionLive, false);
    assert.equal(scoreOf(game, 'Ana'), 0);
  });

  test('un «següent» repetit (doble clic o avanç automàtic alhora) no es menja una pregunta', async () => {
    const { host, students: [ana], game } = await startedGame(['Ana']);
    ana.emit('playerAnswer', 1);
    await host.next('questionOver');
    host.emit('nextQuestion');
    host.emit('nextQuestion');
    const [q] = await host.next('gameQuestions');
    assert.equal(q.questionNumber, 2);
    assert.equal(game.gameData.question, 2);
  });

  test("en acabar: recarregar torna a mostrar el final i un altre «següent» no la torna a tancar", async () => {
    const id = await createQuiz([QUESTIONS[0]]);
    const { host, pin, students: [ana], game } = await startedGame(['Ana'], { id });
    ana.emit('playerAnswer', 1);
    await host.next('questionOver');
    host.emit('nextQuestion');
    const [over] = await host.next('GameOver');
    await ana.next('GameOver');
    host.close();
    await wait(200);
    assert.equal(ana.count('hostReconnecting'), 0, 'el final no es tapa amb «esperant el professorat»');
    const back = await rejoinHost(game);
    assert.deepEqual((await back.next('GameOver'))[0], over);
    assert.equal(game.gameOver, true);
    assert.equal(ana.count('playerQuestion'), 1, "no ha de tornar la darrera pregunta");
    const student = await rejoinStudent(pin, ana);
    await student.next('GameOver');
    back.emit('nextQuestion');
    await wait(300);
    assert.equal(back.count('GameOver'), 1);
  });

  test("els testimonis de reconnexió no s'envien ni als companys ni a l'amfitrió", async () => {
    const { host, students: [ana, bruno] } = await startedGame(['Ana', 'Bruno']);
    ana.emit('playerAnswer', 1);
    host.emit('skipQuestion');
    await bruno.next('questionOver');
    await host.next('questionOver');
    assert.ok(!JSON.stringify(bruno.log).includes(ana.token), 'Bruno podria entrar com si fora Ana');
    assert.ok(!JSON.stringify(host.log).includes(ana.token));
  });

  test("l'alumnat no rep l'identificador de l'amfitrió, amb què podria dirigir una partida anònima o baixar l'informe", async () => {
    const { host, pin, students: [ana, bruno], game } = await startedGame(['Ana', 'Bruno', 'Carla']);
    const hostIds = [host.id];
    const live = await rejoinStudent(pin, ana);
    await live.next('playerQuestion');
    live.emit('playerAnswer', 1);
    await live.next('answerResult');
    host.close();
    const back = await rejoinHost(game);
    hostIds.push(back.id);
    await back.next('gameQuestions');
    const late = await joinStudent(pin, 'Dora');
    late.emit('playerLeave');
    await late.next('playerLeft');
    bruno.emit('playerAnswer', 1);
    await bruno.next('answerResult');
    const carla = players.getPlayers(game.hostId).find((p) => p.name === 'Carla');
    back.emit('kick-player', { playerId: carla.playerId }); // tots han respost: ix «time» i es tanca la pregunta
    await bruno.next('time');
    await bruno.next('questionOver');
    const over = await rejoinStudent(pin, live);
    await over.next('questionOver');
    for (const s of [ana, live, bruno, late, over]) {
      const sent = JSON.stringify(s.log);
      hostIds.forEach((id) => assert.ok(!sent.includes(id), `hostId enviat a l'alumnat: ${(s.log.find((e) => JSON.stringify(e).includes(id)) || {}).event}`));
    }
    // Qui dirigix sí que el rep, i continua baixant l'informe.
    assert.equal((await back.next('hostSession'))[0].hostId, back.id);
    const report = (id) => fetch(`${baseUrl}/api/live-games/${pin}/report.csv?hostId=${encodeURIComponent(id)}`);
    assert.equal((await report(back.id)).status, 200);
    assert.equal((await report(bruno.id)).status, 403);
  });

  test("amb només el playerId d'una companya no es pot ocupar la seua fila ni respondre per ella", async () => {
    const { host, pin, students: [ana], game } = await startedGame(['Ana', 'Bruno']);
    for (const extra of [{}, { token: 'inventat' }, { name: 'Ana', token: '' }]) {
      const intruder = await connect();
      intruder.emit('player-join-game', { id: ana.id, pin: String(pin), ...extra });
      await intruder.next('noGameFound');
      intruder.emit('playerAnswer', 2);
      await wait(100);
      assert.equal(intruder.count('playerQuestion'), 0);
      assert.equal(intruder.count('answerResult'), 0);
    }
    assert.equal(players.getPlayers(game.hostId).find((p) => p.name === 'Ana').playerId, ana.id);
    ana.emit('playerAnswer', 1);
    assert.equal((await ana.next('answerResult'))[0].outcome, 'correct');
    assert.equal(ana.count('noGameFound'), 0);
    host.emit('skipQuestion');
    await ana.next('questionOver');
  });

  test('entrades legítimes: id i testimoni (de la sala a la partida), id repetit en la mateixa connexió i fila sense testimoni', async () => {
    const { pin, students: [ana], game } = await startedGame(['Ana', 'Bruno']);
    // De la sala d'espera a la pantalla de joc: connexió nova, amb l'id de l'anterior i el testimoni.
    const oldId = ana.id;
    ana.close();
    const live = await connect();
    live.emit('player-join-game', { id: oldId, pin: String(pin), token: ana.token });
    await live.next('playerQuestion');
    live.emit('player-join-game', { id: live.id, pin: String(pin) });
    await live.next('playerQuestion');
    // Navegador sense testimoni desat: continua entrant per l'id.
    const plain = await connect();
    plain.emit('player-join', { pin: String(pin), name: 'Carla', icon: '🦊' });
    await plain.next('playerJoinAck');
    const plainId = plain.id;
    plain.close();
    const back = await connect();
    back.emit('player-join-game', { id: plainId, pin: String(pin) });
    await back.next('playerQuestion');
    back.emit('playerAnswer', 1);
    assert.equal((await back.next('answerResult'))[0].outcome, 'correct');
    assert.equal(players.getPlayers(game.hostId).length, 3);
  });

  test('tornar a començar la partida posa a zero ratxa, respostes i pausa', async () => {
    const { host, students: [ana], game, pin } = await startedGame(['Ana']);
    ana.emit('playerAnswer', 1);
    await host.next('questionOver');
    host.emit('timerSync', { time: 5, paused: true });
    await ana.next('timerSync');
    host.emit('startGame', { randomAnswers: false, pin: String(pin) });
    await host.next('gameQuestions');
    host.log.length = 0;
    host.cursor = {};
    host.emit('getAnswerStatus');
    const [status] = await host.next('answerStatus');
    assert.equal(status[0].answered, false);
    assert.equal(status[0].streak, 0);
    assert.equal(game.paused, false);
    ana.emit('playerAnswer', 1);
    assert.equal((await ana.next('answerResult'))[0].streak, 1);
  });
});
