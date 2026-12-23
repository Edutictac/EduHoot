// Las imágenes de los quizzes se pueden incrustar desde otro origen: otros entornos (dev, stage) las enlazan
// con su URL completa cuando un quiz se sincroniza sin incluir las imágenes (cabecera Cross-Origin-Resource-Policy).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;
let httpServer;
let baseUrl;
let mongoClient;
let dir;

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-images-'));
  fs.writeFileSync(path.join(dir, 'a.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
  process.env.QUIZ_IMAGES_DIR = dir;
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_URL = mongod.getUri();
  let server;
  ({ server, mongoClient } = require('../../server/server.js'));
  httpServer = server.listen(0, '127.0.0.1');
  await new Promise((resolve) => httpServer.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

after(async () => {
  await new Promise((resolve) => httpServer.close(resolve));
  try { await mongoClient.close(); } catch (e) { /* ya cerrado */ }
  await mongod.stop();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('la imagen de un quiz se puede incrustar desde otro origen', async () => {
  const res = await fetch(`${baseUrl}/uploads/quiz-images/a.png`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cross-origin-resource-policy'), 'cross-origin');
  assert.match(res.headers.get('content-type') || '', /image\/png/);
});
