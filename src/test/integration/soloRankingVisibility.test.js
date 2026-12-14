// El ranking de Solo funciona con cualquier quiz que quien juega pueda usar, no solo con los públicos.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;
let httpServer;
let baseUrl;
let mongoClient;

before(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_URL = mongod.getUri();
  const server = require('../../server/server.js');
  mongoClient = server.mongoClient;
  httpServer = server.server.listen(0, '127.0.0.1');
  await new Promise((resolve) => httpServer.on('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

after(async () => {
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  if (mongoClient) await mongoClient.close().catch(() => {});
  if (mongod) await mongod.stop();
});

const TOKEN = 'tok-solo-ranking';
async function make(visibility) {
  const res = await fetch(`${baseUrl}/api/quizzes/local`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'R ' + visibility, tags: ['proves'], visibility, ownerToken: TOKEN, questions: [{ question: 'P1', answers: ['a', 'b', 'c', 'd'], correct: 0, time: 20 }] })
  });
  assert.equal(res.status, 200);
  return (await res.json()).id;
}
const run = (id, headers = {}) => fetch(`${baseUrl}/api/quizzes/${id}/solo-run`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ name: 'ANA', score: 900, totalQuestions: 1 })
});
const rank = (id, headers = {}) => fetch(`${baseUrl}/api/quizzes/${id}/solo-ranking`, { headers });

test('quiz por enlace: se registra la partida y sale el ranking', async () => {
  const id = await make('unlisted');
  assert.equal((await run(id)).status, 200);
  const res = await rank(id);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).top.length >= 1, true);
});

test('quiz privado: solo quien puede usarlo (su dispositivo) tiene ranking; un ajeno recibe 403', async () => {
  const id = await make('private');
  assert.equal((await run(id)).status, 403);
  assert.equal((await rank(id)).status, 403);
  assert.equal((await run(id, { 'x-owner-token': TOKEN })).status, 200);
  const res = await rank(id, { 'x-owner-token': TOKEN });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).top[0].playerName, 'ANA');
});
