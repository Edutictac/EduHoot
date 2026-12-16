const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;
let repos;
let repair;
let mongoClient;

before(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_URL = mongod.getUri();
  ({ mongoClient } = require('../../server/server.js'));
  repos = require('../../server/data/repositories');
  repair = require('../../server/services/quizStatsRepair')(repos);
});

after(async () => {
  try { await mongoClient.close(); } catch (e) { /* ya cerrado */ }
  await mongod.stop();
});

test('sube los contadores de la biblioteca hasta el registro de partidas, sin bajar ninguno y repetible', async () => {
  const games = await repos.getGamesCollection();
  const history = await repos.getGameHistoryCollection();
  await games.insertMany([
    { id: 9001, name: 'Atrasado', playsCount: 1, playersCount: 2 },
    { id: 9002, name: 'Mayor que el registro', playsCount: 20, playersCount: 300 },
    { id: 9003, name: 'Sin partidas', playsCount: 0, playersCount: 0 }
  ]);
  const base = { ownerId: 'u', mode: 'selfPaced', finishedAt: new Date(), csv: '' };
  await history.insertMany([
    { ...base, quizId: 9001, status: 'finished', playersCount: 7 },
    { ...base, quizId: '9002', status: 'finished', playersCount: 4 },
    { ...base, quizId: 9001, status: 'running', playersCount: 50 } // en curso: no cuenta
  ]);
  assert.equal(await repair.reconcile(), 1);
  const a = await games.findOne({ id: 9001 });
  assert.deepEqual([a.playsCount, a.playersCount], [1, 7]);
  const b = await games.findOne({ id: 9002 });
  assert.deepEqual([b.playsCount, b.playersCount], [20, 300]);
  const c = await games.findOne({ id: 9003 });
  assert.deepEqual([c.playsCount, c.playersCount], [0, 0]);
  assert.equal(await repair.reconcile(), 0);
});
