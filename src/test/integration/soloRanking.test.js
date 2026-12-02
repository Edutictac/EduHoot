// Ranking de Solo con servidor real y MongoDB en memoria: el de Time Attack es aparte y, por duración,
// no se mezcla con el normal ni con otras duraciones.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;
let httpServer;
let baseUrl;
let mongoClient;
let quizId;

before(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_URL = mongod.getUri();
  process.env.EDUHOOT_RESOURCES_TOKEN = 'test-catalogue-token';
  process.env.PUBLIC_IMPORT_SOURCE_URL = 'https://catalogue.example';
  let server;
  ({ server, mongoClient } = require('../../server/server.js'));
  httpServer = server.listen(0, '127.0.0.1');
  await new Promise((resolve) => httpServer.on('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
  const items = [{ id: 5151, name: 'Quiz de ranking', tags: [], questions: [
    { question: 'P1', answers: ['a', 'b', 'c', 'd'], correct: 2 },
    { question: 'P2', answers: ['a', 'b', 'c', 'd'], correct: 1 }
  ] }];
  const res = await fetch(`${baseUrl}/api/integrations/recursos/import-catalog`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-catalogue-token' },
    body: JSON.stringify({ items })
  });
  assert.equal(res.status, 200);
  const list = await (await fetch(`${baseUrl}/api/public-quizzes`)).json();
  quizId = list.find((q) => q.name === 'Quiz de ranking').id;
});

after(async () => {
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  if (mongoClient) await mongoClient.close().catch(() => {});
  if (mongod) await mongod.stop();
});

async function run(body) {
  const res = await fetch(`${baseUrl}/api/quizzes/${quizId}/solo-run`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ totalQuestions: 2, ...body }) });
  return { status: res.status, body: await res.json() };
}

async function ranking(query = '') {
  return (await (await fetch(`${baseUrl}/api/quizzes/${quizId}/solo-ranking${query}`)).json()).top;
}

test('el ranking de Time Attack es aparte del normal y se separa por duración', async () => {
  assert.equal((await run({ name: 'NOR', score: 900 })).status, 200);
  assert.equal((await run({ name: 'TA5', score: 2000, mode: 'timeAttack', minutes: 5 })).status, 200);
  assert.equal((await run({ name: 'TA5B', score: 1000, mode: 'timeAttack', minutes: 5 })).status, 200);
  assert.equal((await run({ name: 'TA10', score: 3000, mode: 'timeAttack', minutes: 10 })).status, 200);

  // El normal no ve ninguna de Time Attack (aunque tengan más puntos).
  assert.deepEqual((await ranking()).map((r) => r.playerName), ['NOR']);
  // Time Attack de 5 minutos: solo las de 5 minutos, ordenadas por puntos y con su duración.
  const ta5 = await ranking('?mode=timeAttack&minutes=5');
  assert.deepEqual(ta5.map((r) => r.playerName), ['TA5', 'TA5B']);
  assert.deepEqual(ta5.map((r) => r.timeAttackMin), [5, 5]);
  // Sin duración: todas las de Time Attack, cada una con la suya.
  const all = await ranking('?mode=timeAttack');
  assert.deepEqual(all.map((r) => [r.playerName, r.timeAttackMin]), [['TA10', 10], ['TA5', 5], ['TA5B', 5]]);
});

test('el registro devuelve el ranking de su variante y Time Attack exige una duración válida', async () => {
  const ok = await run({ name: 'NEW', score: 2500, mode: 'timeAttack', minutes: 5 });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body.top.map((r) => r.playerName).slice(0, 2), ['NEW', 'TA5']);
  assert.equal(ok.body.position, 0);
  assert.equal((await run({ name: 'BAD', score: 10, mode: 'timeAttack' })).status, 400);
  assert.equal((await run({ name: 'BAD', score: 10, mode: 'timeAttack', minutes: 999 })).status, 400);
  // Una partida normal sigue en su ranking.
  const normal = await run({ name: 'NOR2', score: 950 });
  assert.deepEqual(normal.body.top.map((r) => r.playerName), ['NOR2', 'NOR']);
});
