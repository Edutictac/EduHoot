// Crear un quiz por el socket del creador (con sesión): metadatos guardados, nombre vacío = «Quiz N»,
// y avisos claros en lugar de silencio (NT32, NT33, NT34). Servidor real y MongoDB en memoria.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { io: connectClient } = require('socket.io-client');

let mongod;
let httpServer;
let baseUrl;
let mongoClient;
let games;
const clients = [];

before(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_URL = mongod.getUri();
  ({ server: httpServer, mongoClient, games } = require('../../server/server.js'));
  httpServer = httpServer.listen(0, '127.0.0.1');
  await new Promise((resolve) => httpServer.on('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

after(async () => {
  clients.forEach((c) => c.close());
  (games.games || []).forEach((g) => { if (g.cleanupTimer) clearTimeout(g.cleanupTimer); });
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  if (mongoClient) await mongoClient.close().catch(() => {});
  if (mongod) await mongod.stop();
});

function connect() {
  return new Promise((resolve, reject) => {
    const socket = connectClient(baseUrl, { transports: ['websocket'], reconnection: false, forceNew: true });
    clients.push(socket);
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

// Envía newQuiz y devuelve el primer evento de respuesta.
async function createQuiz(payload) {
  const socket = await connect();
  const reply = new Promise((resolve) => {
    socket.once('startGameFromCreator', (id) => resolve({ event: 'startGameFromCreator', id }));
    socket.once('quizValidationError', (data) => resolve({ event: 'quizValidationError', error: data && data.error }));
    socket.once('noGameFound', () => resolve({ event: 'noGameFound' }));
  });
  socket.emit('newQuiz', payload);
  return Promise.race([reply, new Promise((_, rej) => setTimeout(() => rej(new Error('sin respuesta')), 4000))]);
}

const question = { question: 'P1', answers: ['a', 'b', 'c', 'd'], correct: 1, correctAnswers: [1], type: 'quiz', time: 20 };

test('un quiz nuevo guarda idioma, licencia y descripción (NT33)', async () => {
  const out = await createQuiz({ name: 'Mi quiz', tags: ['fisica'], questions: [question], language: 'español', license: 'CC BY-SA 4.0', description: 'Una descripción', visibility: 'public' });
  assert.equal(out.event, 'startGameFromCreator');
  const saved = await (await fetch(`${baseUrl}/api/quizzes/${out.id}`)).json();
  assert.equal(saved.language, 'español');
  assert.equal(saved.license, 'CC BY-SA 4.0');
  assert.equal(saved.description, 'Una descripción');
});

test('sin nombre se guarda como «Quiz N» con el id', async () => {
  const out = await createQuiz({ name: '   ', tags: ['fisica'], questions: [question], visibility: 'public' });
  assert.equal(out.event, 'startGameFromCreator');
  const saved = await (await fetch(`${baseUrl}/api/quizzes/${out.id}`)).json();
  assert.equal(saved.name, `Quiz ${out.id}`);
});

test('un nombre de menos de 3 caracteres, sin etiquetas o sin preguntas se rechaza con aviso', async () => {
  assert.deepEqual(await createQuiz({ name: 'ab', tags: ['x'], questions: [question] }), { event: 'quizValidationError', error: 'El nombre debe tener al menos 3 caracteres.' });
  assert.equal((await createQuiz({ name: 'Quiz ok', tags: [], questions: [question] })).error, 'Añade al menos una etiqueta.');
  assert.equal((await createQuiz({ name: 'Quiz ok', tags: ['x'], questions: [] })).error, 'Añade preguntas.');
});

test('una pregunta sin texto ya no se descarta en silencio (NT34)', async () => {
  const out = await createQuiz({ name: 'Quiz ok', tags: ['x'], questions: [question, { ...question, question: '   ' }] });
  assert.equal(out.event, 'quizValidationError');
  assert.equal(out.error, 'Hay preguntas sin texto.');
});
