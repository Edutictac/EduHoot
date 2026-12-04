// Sincronización stage↔prod (rutas de admin): HTTP real contra el servidor, MongoDB en memoria.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { MongoMemoryServer } = require('mongodb-memory-server');

const IMG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'eduhoot-sync-img-'));

let mongod; let httpServer; let baseUrl; let mongoClient; let repos; let userId;
const ADMIN = 'sess-sync-admin';
const EDITOR = 'sess-sync-editor';

before(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_URL = mongod.getUri();
  process.env.QUIZ_IMAGES_DIR = IMG_DIR;
  let server;
  ({ server, mongoClient } = require('../../server/server.js'));
  const { sessions } = require('../../server/services/sessions');
  repos = require('../../server/data/repositories');
  sessions.set(ADMIN, { userId: 'a1', email: 'a1@example.org', role: 'admin', provider: 'authentik' });
  sessions.set(EDITOR, { userId: 'e1', email: 'e1@example.org', role: 'editor', provider: 'authentik' });
  httpServer = server.listen(0, '127.0.0.1');
  await new Promise((resolve) => httpServer.on('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
  const users = await repos.getUsersCollection();
  userId = String((await users.insertOne({ email: 'prof@example.org' })).insertedId);
  const games = await repos.getGamesCollection();
  await games.insertOne({ id: 9001, name: 'Quiz sync', ownerId: userId, ownerEmail: 'prof@example.org', questions: [{ question: 'P', answers: ['a', 'b'], correct: 0 }] });
  const hw = await repos.getHomeworksCollection();
  await hw.insertOne({ code: 'SYNC2345', ownerId: userId, ownerNickname: 'Prof', quizId: 9001, title: 'Deber sync', questions: [{ question: 'P' }], deadline: 4102444800000, createdAt: 1 });
  const att = await repos.getHomeworkAttemptsCollection();
  await att.insertOne({ code: 'SYNC2345', studentKey: 'luis', name: 'Luis', recoveryHash: 'ab', finished: true, attemptNo: 1 });
});

after(async () => {
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  if (mongoClient) await mongoClient.close().catch(() => {});
  if (mongod) await mongod.stop();
  fs.rmSync(IMG_DIR, { recursive: true, force: true });
});

const H = (s) => ({ Cookie: `sessionId=${s}` });
async function post(path, body, session) {
  const res = await fetch(`${baseUrl}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...H(session) }, body: JSON.stringify(body) });
  return { res, text: await res.text() };
}
function multipart(pkgText, fields = {}) {
  const form = new FormData();
  form.append('file', new Blob([pkgText], { type: 'application/json' }), 'p.json');
  Object.entries(fields).forEach(([k, v]) => form.append(k, v));
  return form;
}

test('solo administración accede a las rutas de sincronización', async () => {
  const anon = await fetch(`${baseUrl}/api/admin/sync/candidates?kind=quizzes`);
  assert.ok([401, 403].includes(anon.status));
  const editor = await fetch(`${baseUrl}/api/admin/sync/candidates?kind=quizzes`, { headers: H(EDITOR) });
  assert.equal(editor.status, 403);
});

test('candidatos: lista cuestionarios y deberes con filtro', async () => {
  const r = await (await fetch(`${baseUrl}/api/admin/sync/candidates?kind=quizzes&q=sync`, { headers: H(ADMIN) })).json();
  assert.ok(r.items.some((i) => i.key === '9001'));
  const h = await (await fetch(`${baseUrl}/api/admin/sync/candidates?kind=homeworks`, { headers: H(ADMIN) })).json();
  assert.ok(h.items.some((i) => i.key === 'SYNC2345'));
  assert.equal((await fetch(`${baseUrl}/api/admin/sync/candidates?kind=nada`, { headers: H(ADMIN) })).status, 400);
});

test('exportar sin selección da 400; con selección descarga el paquete ofuscado', async () => {
  assert.equal((await post('/api/admin/sync/export', {}, ADMIN)).res.status, 400);
  const { res, text } = await post('/api/admin/sync/export', { homeworks: ['SYNC2345'] }, ADMIN);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition'), /attachment/);
  const pkg = JSON.parse(text);
  assert.equal(pkg.quizzes.length, 1);
  assert.equal(pkg.homeworks[0].attempts[0].name, 'Alumno 01');
});

test('previsualizar no escribe, importar exige confirmar el entorno y recrea lo borrado', async () => {
  const { text } = await post('/api/admin/sync/export', { homeworks: ['SYNC2345'] }, ADMIN);
  const games = await repos.getGamesCollection();
  const hw = await repos.getHomeworksCollection();
  const att = await repos.getHomeworkAttemptsCollection();
  await games.deleteOne({ id: 9001 });
  await hw.deleteOne({ code: 'SYNC2345' });
  await att.deleteMany({ code: 'SYNC2345' });

  const prev = await fetch(`${baseUrl}/api/admin/sync/preview`, { method: 'POST', headers: H(ADMIN), body: multipart(text) });
  const pj = await prev.json();
  assert.equal(prev.status, 200);
  assert.ok(pj.items.every((i) => i.status === 'new'));
  assert.equal(await games.countDocuments({ id: 9001 }), 0, 'la previsualización no escribe');

  const bad = await fetch(`${baseUrl}/api/admin/sync/apply`, { method: 'POST', headers: H(ADMIN), body: multipart(text, { confirm: 'otro' }) });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error, 'confirm-mismatch');

  const ok = await fetch(`${baseUrl}/api/admin/sync/apply`, { method: 'POST', headers: H(ADMIN), body: multipart(text, { confirm: 'prod' }) });
  const report = await ok.json();
  assert.equal(ok.status, 200);
  assert.equal(report.created, 2);
  assert.equal((await hw.findOne({ code: 'SYNC2345' })).ownerId, userId);
  assert.equal(await att.countDocuments({ code: 'SYNC2345' }), 1);

  const again = await (await fetch(`${baseUrl}/api/admin/sync/apply`, { method: 'POST', headers: H(ADMIN), body: multipart(text, { confirm: 'prod' }) })).json();
  assert.equal(again.created, 0, 'reimportar no duplica');
});

test('un fichero que no es JSON o de otra versión se rechaza', async () => {
  const notJson = await fetch(`${baseUrl}/api/admin/sync/preview`, { method: 'POST', headers: H(ADMIN), body: multipart('no json') });
  assert.equal(notJson.status, 400);
  const old = await fetch(`${baseUrl}/api/admin/sync/preview`, { method: 'POST', headers: H(ADMIN), body: multipart('{"schema":99}') });
  assert.equal((await old.json()).error, 'bad-schema');
});

test('imágenes: por defecto URL completa; con includeImages van en el paquete y se copian al importar', async () => {
  fs.writeFileSync(path.join(IMG_DIR, 'abc.png'), 'PNGDATA');
  const games = await repos.getGamesCollection();
  await games.insertOne({ id: 9002, name: 'Con imagen', ownerId: userId, ownerEmail: 'prof@example.org', questions: [{ question: 'P', image: '/uploads/quiz-images/abc.png' }] });
  const ref = JSON.parse((await post('/api/admin/sync/export', { quizzes: ['9002'] }, ADMIN)).text);
  assert.match(ref.quizzes[0].questions[0].image, /^http:\/\/127\.0\.0\.1:\d+\/uploads\/quiz-images\/abc\.png$/);
  assert.deepEqual(ref.images, {});
  const full = await post('/api/admin/sync/export', { quizzes: ['9002'], includeImages: true }, ADMIN);
  const pkg = JSON.parse(full.text);
  assert.equal(pkg.quizzes[0].questions[0].image, '/uploads/quiz-images/abc.png');
  assert.equal(Buffer.from(pkg.images['abc.png'], 'base64').toString(), 'PNGDATA');
  fs.unlinkSync(path.join(IMG_DIR, 'abc.png'));
  await games.deleteOne({ id: 9002 });
  const ok = await (await fetch(`${baseUrl}/api/admin/sync/apply`, { method: 'POST', headers: H(ADMIN), body: multipart(full.text, { confirm: 'prod' }) })).json();
  assert.equal(ok.imagesWritten, 1);
  assert.equal(fs.readFileSync(path.join(IMG_DIR, 'abc.png'), 'utf8'), 'PNGDATA');
});
