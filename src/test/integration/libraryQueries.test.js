// Biblioteca i catàleg públic: ni dades de més al navegador ni imatges incrustades en els llistats.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { io: connectClient } = require('socket.io-client');

const DATA_IMAGE = `data:image/png;base64,${'iVBORw0KGgoAAAANSUhEUg'.repeat(2000)}`;
const quiz = (id, questions, extra) => ({
  id, name: `Quiz ${id}`, tags: ['proves'], visibility: 'public', questions,
  ownerId: 'local-owner', ownerEmail: 'propietari@example.com', ownerToken: `secret-${id}`, createdAt: new Date(), updatedAt: new Date(), ...extra
});
const choice = (extra) => ({ question: 'Q', answers: ['a', 'b', 'c', 'd'], correct: 1, type: 'quiz', time: 20, ...extra });

let mongod;
let httpServer;
let baseUrl;
let mongoClient;
let socket;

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
  const { getGamesCollection } = require('../../server/data/repositories');
  await (await getGamesCollection()).insertMany([
    quiz(9001, [choice(), choice({ image: DATA_IMAGE })]),
    quiz(9002, [choice({ image: 'https://example.com/foto.png' }), { question: 'Escriu', type: 'short-answer', acceptedAnswers: ['x'], answers: [] }]),
    quiz(9005, [choice({ image: '/uploads/quiz-images/foto.png' })]),
    quiz(9003, [choice({ video: 'https://youtu.be/abc' })]),
    quiz(9004, [{ question: 'Escriu', type: 'short-answer', acceptedAnswers: ['x'], answers: [] }])
  ]);
});

after(async () => {
  if (socket) socket.close();
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  if (mongoClient) await mongoClient.close().catch(() => {});
  if (mongod) await mongod.stop();
});

const catalogue = async (query = '') => {
  const body = await (await fetch(`${baseUrl}/api/public-quizzes${query}`)).text();
  return { body, byId: new Map(JSON.parse(body).map((q) => [q.id, q])) };
};

test('requestDbNames només avisa: no envia dades dels qüestionaris (ni testimonis de propietat ni correus)', async () => {
  socket = connectClient(baseUrl, { transports: ['websocket'], reconnection: false, forceNew: true });
  const payload = await new Promise((resolve) => {
    socket.on('gameNamesData', resolve);
    socket.on('connect', () => socket.emit('requestDbNames'));
  });
  const sent = JSON.stringify(payload);
  assert.ok(!sent.includes('secret-'), 'testimoni de propietat enviat al navegador');
  assert.ok(!sent.includes('propietari@example.com'), 'correu enviat al navegador');
});

test('el catàleg públic no porta les imatges incrustades; la portada es demana a part', async () => {
  const { body, byId } = await catalogue();
  assert.ok(!body.includes('base64'), 'imatge incrustada en el llistat');
  assert.equal(byId.get(9001).questionsCount, 2);
  const cover = await fetch(baseUrl + byId.get(9001).coverImage);
  assert.equal(cover.status, 200);
  assert.match(cover.headers.get('content-type'), /^image\/png/);
  assert.equal(byId.get(9002).coverImage, 'https://example.com/foto.png');
  assert.equal(byId.get(9003).coverVideo, 'https://youtu.be/abc');
});

test('la portada d’una imatge pujada al servidor porta a la imatge', async () => {
  const cover = await fetch(`${baseUrl}/api/quizzes/9005/cover`, { redirect: 'manual' });
  assert.equal(cover.status, 302);
  assert.equal(cover.headers.get('location'), '/uploads/quiz-images/foto.png');
});

test('en multijugador es continuen descomptant les preguntes d’escriure', async () => {
  const { byId } = await catalogue('?mode=multiplayer');
  assert.equal(byId.get(9002).questionsCount, 1);
  assert.equal(byId.has(9004), false);
});
