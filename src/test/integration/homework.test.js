// Deures asíncrons (feature 1), part de servidor: HTTP real contra el servidor, MongoDB en memoria.
// El tiempo se controla desplazando la fecha límite en la base de datos (no se espera de verdad).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;
let httpServer;
let baseUrl;
let mongoClient;
let quizId;
let repos;
const TEACHER = 'sid-teacher';
const ADMIN = 'sess-admin';
const OTHER = 'sid-other';

before(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_URL = mongod.getUri();
  process.env.EDUHOOT_RESOURCES_TOKEN = 'test-catalogue-token';
  process.env.PUBLIC_IMPORT_SOURCE_URL = 'https://catalogue.example';
  let server;
  let sessionsModule;
  ({ server, mongoClient } = require('../../server/server.js'));
  sessionsModule = require('../../server/services/sessions');
  repos = require('../../server/data/repositories');
  sessionsModule.sessions.set(TEACHER, { userId: 't1', email: 't1@example.org', role: 'editor', provider: 'authentik' });
  sessionsModule.sessions.set(OTHER, { userId: 't2', email: 't2@example.org', role: 'editor', provider: 'authentik' });
  sessionsModule.sessions.set(ADMIN, { userId: 'a1', email: 'a1@example.org', role: 'admin', provider: 'authentik' });
  httpServer = server.listen(0, '127.0.0.1');
  await new Promise((resolve) => httpServer.on('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
  const items = [{ id: 5151, name: 'Quiz de deures', tags: [], questions: [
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
  quizId = list.find((q) => q.name === 'Quiz de deures').id;
});

after(async () => {
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  if (mongoClient) await mongoClient.close().catch(() => {});
  if (mongod) await mongod.stop();
});

async function call(method, path, body, session) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(session ? { Cookie: `sessionId=${session}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, body: type.includes('json') ? await res.json() : await res.text() };
}

const inDays = (d) => Date.now() + d * 24 * 3600 * 1000;
// Sin barajar las respuestas (por defecto sí) para saber cuál es la correcta.
async function createHomework(extra = {}) {
  const { options, ...rest } = extra;
  const out = await call('POST', '/api/homeworks', { quizId, title: 'Deures de prova', deadline: inDays(2), maxAttempts: 1, ...rest, options: { randomAnswers: false, ...options } }, TEACHER);
  assert.equal(out.status, 200, JSON.stringify(out.body));
  return out.body.homework;
}
async function join(code, name, extra = {}) {
  const out = await call('POST', `/api/homework/${code}/join`, { name, icon: '🦊', ...extra });
  return out;
}
async function act(code, who, op, value) {
  const out = await call('POST', `/api/homework/${code}/act`, { name: who.name, recovery: who.recovery, op, value });
  assert.equal(out.status, 200, JSON.stringify(out.body));
  return out.body.events;
}
const ev = (events, name) => (events.find((e) => e.name === name) || {}).data;

test('el docente crea el deber: validaciones y permisos', async () => {
  assert.equal((await call('POST', '/api/homeworks', { quizId, deadline: inDays(1) })).status, 401);
  assert.equal((await call('POST', '/api/homeworks', { quizId, deadline: Date.now() + 1000 }, TEACHER)).body.error, 'deadline-too-soon');
  // Máximo 30 días: 31 se rechaza y 29 se acepta.
  assert.equal((await call('POST', '/api/homeworks', { quizId, deadline: inDays(31) }, TEACHER)).body.error, 'deadline-too-far');
  assert.equal((await call('POST', '/api/homeworks', { quizId, deadline: inDays(29) }, TEACHER)).status, 200);
  assert.equal((await call('POST', '/api/homeworks', { quizId, deadline: inDays(1), maxAttempts: 99 }, TEACHER)).body.error, 'bad-attempts');
  assert.equal((await call('POST', '/api/homeworks', { quizId: 'no-existe', deadline: inDays(1) }, TEACHER)).status, 404);
  const hw = await createHomework({ maxAttempts: 3 });
  assert.match(hw.code, /^[A-HJKMNP-Z2-9]{8}$/);
  assert.equal(hw.maxAttempts, 3);
  assert.equal(hw.totalQuestions, 3);
  assert.equal(hw.open, true);
  const info = await call('GET', `/api/homework/${hw.code}`);
  assert.equal(info.body.title, 'Deures de prova');
  assert.equal(info.body.questions, undefined);
  assert.equal((await call('GET', '/api/homework/ZZZZZZZZ')).status, 404);
});

test('alta con código de recuperación, nombre ocupado y reentrada', async () => {
  const hw = await createHomework();
  assert.equal((await join(hw.code, 'a')).body.error, 'bad-name');
  const ana = await join(hw.code, 'Ana');
  assert.equal(ana.status, 200);
  assert.match(ana.body.student.recovery, /^[A-HJKMNP-Z2-9]{6}$/);
  assert.equal(ana.body.student.name, 'Ana');
  // El nombre no distingue mayúsculas y no se puede reutilizar sin el código.
  assert.equal((await join(hw.code, 'ANA')).body.error, 'name-taken');
  // Con nombre y código (en minúsculas, con guion) se reentra.
  const again = await join(hw.code, 'ana', { recovery: ana.body.student.recovery.toLowerCase().replace(/^(...)/, '$1-') });
  assert.equal(again.status, 200);
  assert.equal(again.body.student.name, 'Ana');
  const wrong = await join(hw.code, 'Ana', { recovery: 'AAAAAA' });
  assert.equal(wrong.status, 401);
});

test('partida completa: preguntas sin la respuesta, puntos del servidor y resumen final', async () => {
  const hw = await createHomework();
  const me = (await join(hw.code, 'Bea')).body.student;
  assert.deepEqual(await act(hw.code, me, 'resume'), [{ name: 'spIdle', data: null }]);
  let events = await act(hw.code, me, 'next');
  const q1 = ev(events, 'spQuestion');
  assert.equal(q1.question, 'P1');
  assert.equal(q1.questionNumber, 1);
  assert.equal(q1.totalQuestions, 3);
  assert.equal(q1.correctAnswers, undefined);
  assert.equal(q1.correct, undefined);
  // Pedir «siguiente» sin contestar reenvía la misma pregunta (no se salta).
  assert.equal(ev(await act(hw.code, me, 'next'), 'spQuestion').question, 'P1');
  events = await act(hw.code, me, 'answer', 2);
  const r1 = ev(events, 'spResult');
  assert.equal(r1.outcome, 'correct');
  assert.ok(r1.points > 900);
  assert.equal(r1.ranking, undefined);
  assert.equal(ev(await act(hw.code, me, 'answer', 2), 'answerRejected').reason, 'already-answered');
  await act(hw.code, me, 'next');
  assert.equal(ev(await act(hw.code, me, 'answer', 4), 'spResult').outcome, 'incorrect');
  await act(hw.code, me, 'next');
  assert.equal(ev(await act(hw.code, me, 'answer', 1), 'spResult').outcome, 'correct');
  const done = ev(await act(hw.code, me, 'next'), 'spFinished');
  assert.equal(done.correctCount, 2);
  assert.equal(done.attemptNo, 1);
  assert.equal(done.canRetry, false);
  assert.equal(done.bestScore, done.score);
  // Con 1 intento no se puede empezar otro.
  const retry = await call('POST', `/api/homework/${hw.code}/act`, { name: me.name, recovery: me.recovery, op: 'newAttempt' });
  assert.equal(retry.body.error, 'no-attempts-left');
  // Volver a abrir: sigue en el resumen.
  assert.ok(ev(await act(hw.code, me, 'resume'), 'spFinished'));
});

test('el estado vive en la base de datos: se retoma desde otro dispositivo con el tiempo restante', async () => {
  const hw = await createHomework({ options: { timePerQuestion: 30 } });
  const me = (await join(hw.code, 'Carla')).body.student;
  await act(hw.code, me, 'next');
  await new Promise((r) => setTimeout(r, 1200));
  // «Otro dispositivo»: solo nombre y código.
  const other = (await join(hw.code, 'carla', { recovery: me.recovery })).body.student;
  const q = ev(await act(hw.code, other, 'resume'), 'spQuestion');
  assert.equal(q.question, 'P1');
  assert.ok(q.time <= 29 && q.time >= 25, `tiempo restante ${q.time}`);
});

test('con la pregunta caducada tras días, se retoma en «contestada» y se avanza', async () => {
  const hw = await createHomework({ options: { timePerQuestion: 5 } });
  const me = (await join(hw.code, 'Dani')).body.student;
  await act(hw.code, me, 'next');
  const attempts = await repos.getHomeworkAttemptsCollection();
  const doc = await attempts.findOne({ code: hw.code, studentKey: 'dani' });
  await attempts.updateOne({ _id: doc._id }, { $set: { 'gameData.sp.startedAt': Date.now() - 3600 * 1000 } });
  const events = await act(hw.code, me, 'resume');
  assert.equal(events[0].name, 'spAnswered');
  assert.equal(ev(await act(hw.code, me, 'next'), 'spQuestion').question, 'P2');
});

test('varios intentos: se cuenta el mejor y no se puede abrir otro con uno en curso', async () => {
  const hw = await createHomework({ maxAttempts: 2 });
  const me = (await join(hw.code, 'Eli')).body.student;
  assert.equal((await call('POST', `/api/homework/${hw.code}/act`, { ...me, op: 'newAttempt' })).body.error, 'attempt-running');
  async function play(answers) {
    await act(hw.code, me, 'next');
    for (let i = 0; i < answers.length; i += 1) {
      await act(hw.code, me, 'answer', answers[i]);
      const e = await act(hw.code, me, 'next');
      if (i === answers.length - 1) return ev(e, 'spFinished');
    }
    return null;
  }
  const first = await play([4, 4, 4]); // todo mal
  assert.equal(first.score, 0);
  assert.equal(first.canRetry, true);
  const created = await act(hw.code, me, 'newAttempt');
  assert.equal(created[0].name, 'spIdle');
  const second = await play([2, 2, 1]);
  assert.equal(second.attemptNo, 2);
  assert.ok(second.score > 2000);
  assert.equal(second.bestScore, second.score);
  assert.equal(second.canRetry, false);
});

test('varios intentos con media: el resumen, los resultados y el CSV cuentan la media de los intentos', async () => {
  const hw = await createHomework({ maxAttempts: 2, options: { attemptScoring: 'average' } });
  assert.equal(hw.scoring, 'average');
  const me = (await join(hw.code, 'Mia')).body.student;
  async function play(answers) {
    await act(hw.code, me, 'next');
    for (let i = 0; i < answers.length; i += 1) {
      await act(hw.code, me, 'answer', answers[i]);
      const e = await act(hw.code, me, 'next');
      if (i === answers.length - 1) return ev(e, 'spFinished');
    }
    return null;
  }
  const first = await play([4, 4, 4]); // todo mal: 0 puntos
  assert.equal(first.score, 0);
  await act(hw.code, me, 'newAttempt');
  const second = await play([2, 2, 1]);
  assert.equal(second.scoring, 'average');
  assert.equal(second.averageScore, Math.round((0 + second.score) / 2));
  const results = (await call('GET', `/api/homeworks/${hw.code}/results`, undefined, TEACHER)).body;
  assert.equal(results.homework.scoring, 'average');
  assert.equal(typeof results.finishedAttempts, 'number', 'el detalle trae las entregas como la lista');
  assert.equal(results.rows[0].bestScore, Math.round(second.score / 2));
  // La estadística por pregunta cuenta los dos intentos (la primera pregunta: 1 acierto de 2).
  assert.equal(results.questionStats[0].answered, 2);
  assert.equal(results.questionStats[0].correct, 1);
  // Cada intento trae lo que contestó en cada pregunta; cada pregunta, su respuesta correcta.
  const attempts = results.rows[0].attemptList;
  assert.equal(attempts.length, 2);
  assert.equal(attempts[0].answers.length, 3);
  assert.equal(attempts[0].answers[0].result, 'wrong');
  assert.equal(attempts[1].answers[0].result, 'correct');
  assert.ok(attempts[1].answers[0].given, 'la respuesta dada viene formateada');
  assert.ok(results.questionStats[0].expected, 'la respuesta correcta viene formateada');
  assert.equal(results.attemptSources, undefined, 'los datos en bruto no se publican');
  // Los aciertos con las parciales por su valor viajan con cada alumno y cada pregunta.
  assert.equal(typeof results.rows[0].weightedCorrect, 'number');
  assert.equal(typeof results.rows[0].partialCount, 'number');
  assert.equal(typeof results.questionStats[0].weighted, 'number');
  assert.equal(typeof results.questionStats[0].partial, 'number');
});

for (const mode of ['first', 'last']) {
  test(`varios intentos con «${mode}»: cuenta el ${mode === 'first' ? 'primer' : 'último'} intento aunque el otro sea mejor`, async () => {
    const hw = await createHomework({ maxAttempts: 2, options: { attemptScoring: mode } });
    assert.equal(hw.scoring, mode);
    const me = (await join(hw.code, 'Mia')).body.student;
    async function play(answers) {
      await act(hw.code, me, 'next');
      for (let i = 0; i < answers.length; i += 1) {
        await act(hw.code, me, 'answer', answers[i]);
        const e = await act(hw.code, me, 'next');
        if (i === answers.length - 1) return ev(e, 'spFinished');
      }
      return null;
    }
    // Primer intento perfecto; segundo, todo mal (0). Con «first» cuenta el perfecto; con «last», el 0.
    const first = await play([2, 2, 1]);
    assert.ok(first.score > 0);
    await act(hw.code, me, 'newAttempt');
    const second = await play([4, 4, 4]);
    assert.equal(second.score, 0);
    assert.equal(second.scoring, mode);
    assert.equal(second.countedScore, mode === 'first' ? first.score : 0);
    const results = (await call('GET', `/api/homeworks/${hw.code}/results`, undefined, TEACHER)).body;
    assert.equal(results.homework.scoring, mode);
    assert.equal(results.rows[0].bestScore, mode === 'first' ? first.score : 0);
  });
}

test('la lista se puede filtrar por quiz con ?quizId', async () => {
  const hw = await createHomework();
  const mine = await call('GET', `/api/homeworks?quizId=${encodeURIComponent(quizId)}`, undefined, TEACHER);
  assert.equal(mine.status, 200);
  assert.ok(mine.body.some((h) => h.code === hw.code), 'sale el deber de ese quiz');
  const other = await call('GET', '/api/homeworks?quizId=999999', undefined, TEACHER);
  assert.equal(other.status, 200);
  assert.equal(other.body.length, 0, 'de otro quiz no sale ninguno');
});

test('por defecto cuenta el mejor intento, y el tiempo por pregunta admite hasta 180 s', async () => {
  const hw = await createHomework({ maxAttempts: 2, options: { timePerQuestion: 200 } });
  assert.equal(hw.scoring, 'best');
  const out = await call('GET', `/api/homeworks/${hw.code}/results`, undefined, TEACHER);
  assert.equal(out.body.homework.scoring, 'best');
  const me = (await join(hw.code, 'Tiempo')).body.student;
  await act(hw.code, me, 'next');
  const e = await act(hw.code, me, 'resume');
  const q = ev(e, 'spQuestion');
  assert.equal(q.timeTotal, 180);
  const exact = await createHomework({ options: { timePerQuestion: 180 } });
  const you = (await join(exact.code, 'Exacto')).body.student;
  const e2 = await act(exact.code, you, 'next');
  assert.equal(ev(e2, 'spQuestion').timeTotal, 180);
});

test('dos dispositivos a la vez: una sola respuesta puntúa', async () => {
  const hw = await createHomework();
  const me = (await join(hw.code, 'Fran')).body.student;
  await act(hw.code, me, 'next');
  const results = await Promise.all([act(hw.code, me, 'answer', 2), act(hw.code, me, 'answer', 2)]);
  const names = results.map((e) => e[0].name).sort();
  assert.deepEqual(names, ['answerRejected', 'spResult']);
  const attempts = await repos.getHomeworkAttemptsCollection();
  const doc = await attempts.findOne({ code: hw.code, studentKey: 'fran' });
  assert.equal(doc.gameData.answerHistory.length, 1);
});

test('fecha límite: el intento a medias se cierra con sus puntos y no se puede avanzar', async () => {
  const hw = await createHomework();
  const me = (await join(hw.code, 'Gael')).body.student;
  await act(hw.code, me, 'next');
  const gained = ev(await act(hw.code, me, 'answer', 2), 'spResult').score;
  const homeworks = await repos.getHomeworksCollection();
  await homeworks.updateOne({ code: hw.code }, { $set: { deadline: Date.now() - 5000 } });
  const events = await act(hw.code, me, 'next');
  const done = ev(events, 'spFinished');
  assert.equal(done.closed, true);
  assert.equal(done.score, gained);
  assert.equal(done.canRetry, false);
  // Nadie nuevo puede entrar con el deber cerrado.
  assert.equal((await join(hw.code, 'Hugo')).body.error, 'closed');
  // Quien ya estaba dentro sí puede reentrar para ver su resultado.
  assert.equal((await join(hw.code, 'Gael', { recovery: me.recovery })).status, 200);
});

test('el docente cierra, reabre y amplía la fecha; otro docente no puede tocarlo', async () => {
  const hw = await createHomework();
  assert.equal((await call('PATCH', `/api/homeworks/${hw.code}`, { status: 'closed' }, OTHER)).status, 403);
  assert.equal((await call('PATCH', `/api/homeworks/${hw.code}`, { status: 'closed' }, TEACHER)).body.homework.open, false);
  assert.equal((await join(hw.code, 'Iris')).body.error, 'closed');
  assert.equal((await call('PATCH', `/api/homeworks/${hw.code}`, { status: 'open' }, TEACHER)).body.homework.open, true);
  assert.equal((await join(hw.code, 'Iris')).status, 200);
  assert.equal((await call('PATCH', `/api/homeworks/${hw.code}`, { deadline: Date.now() - 10 }, TEACHER)).body.error, 'bad-deadline');
  const later = inDays(5);
  assert.equal((await call('PATCH', `/api/homeworks/${hw.code}`, { deadline: later }, TEACHER)).body.homework.deadline, later);
});

test('resultados y CSV del docente (solo el suyo)', async () => {
  const hw = await createHomework();
  const a = (await join(hw.code, 'Julia')).body.student;
  const b = (await join(hw.code, 'Kiko')).body.student;
  await join(hw.code, 'Lola');
  await act(hw.code, a, 'next');
  await act(hw.code, a, 'answer', 2);
  await act(hw.code, a, 'next');
  await act(hw.code, a, 'answer', 2);
  await act(hw.code, a, 'next');
  await act(hw.code, a, 'answer', 1);
  await act(hw.code, a, 'next');
  await act(hw.code, b, 'next');
  await act(hw.code, b, 'answer', 3);
  assert.equal((await call('GET', `/api/homeworks/${hw.code}/results`, undefined, OTHER)).status, 403);
  const res = await call('GET', `/api/homeworks/${hw.code}/results`, undefined, TEACHER);
  assert.equal(res.status, 200);
  const byName = Object.fromEntries(res.body.rows.map((r) => [r.name, r]));
  assert.equal(byName.Julia.state, 'finished');
  assert.equal(byName.Julia.correctCount, 3);
  assert.equal(byName.Kiko.state, 'in-progress');
  assert.equal(byName.Kiko.wrongCount, 1);
  assert.equal(byName.Lola.state, 'not-started');
  assert.equal(res.body.rows[0].name, 'Julia');
  assert.deepEqual(res.body.questionStats.map((q) => [q.answered, q.correct]), [[2, 1], [1, 1], [1, 1]]);
  const csv = await call('GET', `/api/homeworks/${hw.code}/report.csv`, undefined, TEACHER);
  assert.equal(csv.status, 200);
  assert.match(csv.body, /Julia/);
  assert.match(csv.body, /Kiko/);
  const list = await call('GET', '/api/homeworks', undefined, TEACHER);
  const mine = list.body.find((h) => h.code === hw.code);
  assert.equal(mine.students, 3);
  assert.equal(mine.finishedAttempts, 1);
  assert.equal((await call('DELETE', `/api/homeworks/${hw.code}`, undefined, TEACHER)).status, 200);
  assert.equal((await call('GET', `/api/homework/${hw.code}`)).status, 404);
});

test('fuerza bruta del código de recuperación: tras 10 fallos se bloquea', async () => {
  const hw = await createHomework();
  await join(hw.code, 'Mario');
  for (let i = 0; i < 10; i += 1) {
    assert.equal((await join(hw.code, 'Mario', { recovery: 'AAAAA' + (i % 9 + 2) })).status, 401);
  }
  assert.equal((await join(hw.code, 'Mario', { recovery: 'BBBBBB' })).status, 429);
  // Otro nombre del mismo deber no se ve afectado.
  assert.equal((await join(hw.code, 'Nuria')).status, 200);
});

test('un código de recuperación de otro alumno no sirve para actuar', async () => {
  const hw = await createHomework();
  const a = (await join(hw.code, 'Oscar')).body.student;
  const b = (await join(hw.code, 'Paula')).body.student;
  const out = await call('POST', `/api/homework/${hw.code}/act`, { name: 'Oscar', recovery: b.recovery, op: 'next' });
  assert.equal(out.status, 401);
  assert.ok(a.recovery !== b.recovery);
});

test('administración: ?all=1 lista los deberes de todos los usuarios; el resto de roles solo los suyos', async () => {
  const hw = await createHomework({ title: 'Deure del docent 1' });
  // Sin ?all=1, la administración ve solo los suyos (no tiene ninguno).
  const own = await call('GET', '/api/homeworks', undefined, ADMIN);
  assert.equal(own.body.some((h) => h.code === hw.code), false);
  // Con ?all=1 ve el de otro usuario, con su propietario.
  const all = await call('GET', '/api/homeworks?all=1', undefined, ADMIN);
  const found = all.body.find((h) => h.code === hw.code);
  assert.ok(found);
  assert.equal(found.ownerId, 't1');
  // Un docente no puede pedir la lista de todos: se ignora y solo recibe lo suyo.
  const other = await call('GET', '/api/homeworks?all=1', undefined, OTHER);
  assert.equal(other.body.some((h) => h.code === hw.code), false);
  assert.equal('ownerId' in (other.body[0] || {}), false);
  // La administración puede ver los resultados de un deber ajeno.
  assert.equal((await call('GET', `/api/homeworks/${hw.code}/results`, undefined, ADMIN)).status, 200);
  assert.equal((await call('GET', `/api/homeworks/${hw.code}/results`, undefined, OTHER)).status, 403);
});

test('administración: sus acciones sobre deberes ajenos dejan rastro; las propias y las denegadas, el motivo', async () => {
  const { logger } = require('../../server/logger');
  const seen = [];
  ['info', 'warn'].forEach((lvl) => {
    const orig = logger[lvl].bind(logger);
    logger[lvl] = (msg, meta) => { seen.push({ lvl, meta }); return orig(msg, meta); };
  });
  const hw = await createHomework({ title: 'Deure auditat' });
  assert.equal((await call('GET', `/api/homeworks/${hw.code}/report.csv`, undefined, ADMIN)).status, 200);
  const audit = seen.find((e) => e.meta && e.meta.tag === 'admin-action' && e.meta.code === hw.code);
  assert.equal(audit.lvl, 'warn');
  assert.equal(audit.meta.action, 'report-download');
  assert.equal(audit.meta.target, 'deber');
  assert.equal(audit.meta.ownerId, 't1');
  assert.ok(seen.some((e) => e.meta && e.meta.tag === 'report-download' && e.meta.code === hw.code && e.meta.outcome === 'ok' && e.meta.kind === 'homework'));
  // El propietario descargando lo suyo no es una acción de administración.
  const before = seen.filter((e) => e.meta && e.meta.tag === 'admin-action').length;
  assert.equal((await call('GET', `/api/homeworks/${hw.code}/report.csv`, undefined, TEACHER)).status, 200);
  assert.equal(seen.filter((e) => e.meta && e.meta.tag === 'admin-action').length, before);
  // Un docente ajeno recibe 403 y queda el motivo.
  assert.equal((await call('GET', `/api/homeworks/${hw.code}/report.csv`, undefined, OTHER)).status, 403);
  assert.ok(seen.some((e) => e.meta && e.meta.tag === 'report-download' && e.meta.reason === 'not-owner' && e.meta.code === hw.code));
});

test('administración: cambiar el nombre de un alumno y quitar intentos o alumnos (solo admin)', async () => {
  const hw = await createHomework({ maxAttempts: 3, title: 'Deure editat' });
  const ana = (await join(hw.code, 'Anaa')).body.student;
  const bru = (await join(hw.code, 'Bruno')).body.student;
  // Ana hace dos intentos completos.
  async function playAll(who) {
    await act(hw.code, who, 'next');
    for (let i = 0; i < 3; i += 1) { await act(hw.code, who, 'answer', 2); await act(hw.code, who, 'next'); }
  }
  await playAll(ana);
  await act(hw.code, ana, 'newAttempt');
  await playAll(ana);
  const attemptsOf = async () => (await call('GET', `/api/homeworks/${hw.code}/results`, undefined, ADMIN)).body.rows;
  assert.equal((await attemptsOf()).find((r) => r.name === 'Anaa').attempts, 2);

  // Solo la administración: el docente propietario recibe 403.
  assert.equal((await call('PATCH', `/api/homeworks/${hw.code}/students`, { from: 'Anaa', to: 'Ana' }, TEACHER)).status, 403);
  assert.equal((await call('DELETE', `/api/homeworks/${hw.code}/attempts?name=Anaa&attemptNo=1`, undefined, TEACHER)).status, 403);
  assert.equal((await call('DELETE', `/api/homeworks/${hw.code}/students?name=Bruno`, undefined, TEACHER)).status, 403);

  // Renombrar: nombre vacío, nombre ocupado, alumno inexistente y el cambio bueno (en todos sus intentos).
  assert.equal((await call('PATCH', `/api/homeworks/${hw.code}/students`, { from: 'Anaa', to: '  ' }, ADMIN)).body.error, 'bad-name');
  assert.equal((await call('PATCH', `/api/homeworks/${hw.code}/students`, { from: 'Anaa', to: 'bruno' }, ADMIN)).body.error, 'name-taken');
  assert.equal((await call('PATCH', `/api/homeworks/${hw.code}/students`, { from: 'Nadie', to: 'Otro' }, ADMIN)).status, 404);
  assert.equal((await call('PATCH', `/api/homeworks/${hw.code}/students`, { from: 'Anaa', to: 'Ana' }, ADMIN)).status, 200);
  const renamed = await attemptsOf();
  assert.ok(!renamed.some((r) => r.name === 'Anaa'));
  assert.equal(renamed.find((r) => r.name === 'Ana').attempts, 2);

  // Quitar el intento 1 de Ana: el 2 pasa a ser el 1.
  assert.equal((await call('DELETE', `/api/homeworks/${hw.code}/attempts?name=Ana&attemptNo=7`, undefined, ADMIN)).status, 404);
  assert.equal((await call('DELETE', `/api/homeworks/${hw.code}/attempts?name=Ana&attemptNo=1`, undefined, ADMIN)).status, 200);
  const afterAttempt = (await attemptsOf()).find((r) => r.name === 'Ana');
  assert.equal(afterAttempt.attempts, 1);
  assert.deepEqual(afterAttempt.attemptList.map((a) => a.attemptNo), [1]);

  // Quitar a un alumno entero.
  assert.equal((await call('DELETE', `/api/homeworks/${hw.code}/students?name=Bruno`, undefined, ADMIN)).status, 200);
  assert.deepEqual((await attemptsOf()).map((r) => r.name), ['Ana']);
  assert.equal((await call('DELETE', `/api/homeworks/${hw.code}/students?name=Bruno`, undefined, ADMIN)).status, 404);
});

test('administración: partida acabada, cambiar el nombre de un participante y quitarlo del informe', async () => {
  const collection = await repos.getGameHistoryCollection();
  const head = 'pin;quizId;quizNombre;preguntasTotales;posicion;alumno;puntuacionFinal;aciertos;fallos;sinResponder';
  const csv = [
    'RESUMEN FINAL', head + ';rachaMaxima;tiempoMedioSegundos;sumaTiempoSegundos',
    '1111;5;Q;1;1;Ana;1000;1;0;0;1;2;2', '1111;5;Q;1;2;Bruno;0;0;1;0;0;3;3', '1111;5;Q;1;3;Carla;0;0;0;1;0;;',
    '', head + ';preguntaNumero;tipo;enunciado;tiempoLimiteSegundos;respuestaJugador;respuestaCorrecta;resultado;tiempoRespuestaMs',
    '1111;5;Q;1;1;Ana;1000;1;0;0;1;quiz;P1;20;B;B;correcta;2000',
    '1111;5;Q;1;2;Bruno;0;0;1;0;1;quiz;P1;20;A;B;parcial;3000',
    '1111;5;Q;1;3;Carla;0;0;0;1;1;quiz;P1;20;;B;sin responder;'
  ].join('\n');
  const { insertedId } = await collection.insertOne({ ownerId: 't1', pin: '1111', quizId: 5, quizName: 'Q', mode: 'live', status: 'finished', playersCount: 3, finishedAt: new Date(), csv, icons: { Ana: '🦊', Bruno: '🐼' }, ratios: { Bruno: { 1: 0.5 } } });
  const id = String(insertedId);
  const players = async () => (await call('GET', `/api/partidas/${id}/results`, undefined, TEACHER)).body;
  // El docente propietario no puede (solo la administración).
  assert.equal((await call('PATCH', `/api/partidas/${id}/participants`, { from: 'Ana', to: 'Anita' }, TEACHER)).status, 403);
  assert.equal((await call('DELETE', `/api/partidas/${id}/participants?name=Ana`, undefined, TEACHER)).status, 403);
  // Nombre malo, ocupado e inexistente.
  assert.equal((await call('PATCH', `/api/partidas/${id}/participants`, { from: 'Ana', to: '' }, ADMIN)).body.error, 'bad-name');
  assert.equal((await call('PATCH', `/api/partidas/${id}/participants`, { from: 'Ana', to: 'Bruno' }, ADMIN)).body.error, 'name-taken');
  assert.equal((await call('PATCH', `/api/partidas/${id}/participants`, { from: 'Nadie', to: 'X' }, ADMIN)).status, 404);
  // Renombrar mantiene el icono, las respuestas y los parciales.
  assert.equal((await call('PATCH', `/api/partidas/${id}/participants`, { from: 'Bruno', to: 'Bruno;R' }, ADMIN)).status, 200);
  let res = await players();
  const renamed = res.players.find((p) => p.name === 'Bruno;R');
  assert.equal(renamed.icon, '🐼');
  assert.equal(renamed.answers.length, 1);
  assert.equal(renamed.answers[0].ratio, 0.5);
  // Quitar a Ana: desaparece del informe, las posiciones se vuelven a numerar y el recuento baja.
  assert.equal((await call('DELETE', `/api/partidas/${id}/participants?name=Ana`, undefined, ADMIN)).status, 200);
  res = await players();
  assert.deepEqual(res.players.map((p) => [p.position, p.name]), [[1, 'Bruno;R'], [2, 'Carla']]);
  assert.equal(res.playersCount, 2);
  assert.equal(res.questions[0].correct, 0);
  // El CSV descargable ya no la lleva.
  const download = await call('GET', `/api/partidas/${id}/report.csv`, undefined, TEACHER);
  assert.ok(!download.body.includes('Ana'));
  assert.equal((await call('DELETE', `/api/partidas/${id}/participants?name=Ana`, undefined, ADMIN)).status, 404);
});

test('un nombre no se puede repetir en un deber: ni escrito con otras mayúsculas ni con dos altas a la vez', async () => {
  const hw = await createHomework({ maxAttempts: 2, title: 'Deure sense duplicats' });
  const results = await Promise.all([join(hw.code, 'Zeus'), join(hw.code, 'zeus'), join(hw.code, ' ZEUS ')]);
  assert.equal(results.filter((r) => r.status === 200).length, 1, JSON.stringify(results.map((r) => r.body)));
  assert.ok(results.filter((r) => r.status !== 200).every((r) => ['name-taken', 'bad-name'].includes(r.body.error)));
  const rows = (await call('GET', `/api/homeworks/${hw.code}/results`, undefined, TEACHER)).body.rows;
  assert.equal(rows.length, 1);
  // Dos «nuevo intento» a la vez: solo se crea uno.
  const me = results.find((r) => r.status === 200).body.student;
  await act(hw.code, me, 'next');
  for (let i = 0; i < 3; i += 1) { await act(hw.code, me, 'answer', 2); await act(hw.code, me, 'next'); }
  const both = await Promise.all([1, 2].map(() => call('POST', `/api/homework/${hw.code}/act`, { ...me, op: 'newAttempt' })));
  assert.equal(both.filter((r) => r.status === 200).length >= 1, true);
  const after = (await call('GET', `/api/homeworks/${hw.code}/results`, undefined, TEACHER)).body.rows[0];
  assert.deepEqual(after.attemptList.map((a) => a.attemptNo), [1, 2]);
});

test('administración: al quitar participantes de un informe con un nombre repetido, el recuento sigue a las filas', async () => {
  const collection = await repos.getGameHistoryCollection();
  const head = 'pin;quizId;quizNombre;preguntasTotales;posicion;alumno;puntuacionFinal;aciertos;fallos;sinResponder';
  const csv = [
    'RESUMEN FINAL', head + ';rachaMaxima;tiempoMedioSegundos;sumaTiempoSegundos',
    '2222;5;Q;1;1;Zeus;1000;1;0;0;1;2;2', '2222;5;Q;1;2;Zeus;0;0;1;0;0;3;3', '2222;5;Q;1;3;Ana;0;0;0;1;0;;', '2222;5;Q;1;4;Eva;0;0;0;1;0;;',
    '', head + ';preguntaNumero;tipo;enunciado;tiempoLimiteSegundos;respuestaJugador;respuestaCorrecta;resultado;tiempoRespuestaMs',
    '2222;5;Q;1;1;Zeus;1000;1;0;0;1;quiz;P1;20;B;B;correcta;2000'
  ].join('\n');
  const { insertedId } = await collection.insertOne({ ownerId: 't1', pin: '2222', quizId: 5, quizName: 'Q', mode: 'live', status: 'finished', playersCount: 4, finishedAt: new Date(), csv, icons: {}, ratios: {} });
  const id = String(insertedId);
  assert.equal((await call('DELETE', `/api/partidas/${id}/participants?name=Eva`, undefined, ADMIN)).status, 200);
  let doc = await collection.findOne({ _id: insertedId });
  assert.equal(doc.playersCount, 3);
  // Quitar solo al segundo «Zeus» (por su posición): queda el primero y el recuento sigue siendo el de las filas.
  assert.equal((await call('DELETE', `/api/partidas/${id}/participants?name=Zeus&position=2`, undefined, ADMIN)).status, 200);
  doc = await collection.findOne({ _id: insertedId });
  assert.equal(doc.playersCount, 2);
  const res = (await call('GET', `/api/partidas/${id}/results`, undefined, TEACHER)).body;
  assert.deepEqual(res.players.map((p) => p.name), ['Zeus', 'Ana']);
  assert.equal(res.playersCount, 2);
});
