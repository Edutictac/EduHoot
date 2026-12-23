const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;
let httpServer;
let baseUrl;
let app;
let mongoClient;
let logger;

before(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_URL = mongod.getUri();
  ({ app, mongoClient } = require('../../server/server.js'));
  ({ logger } = require('../../server/logger'));
  httpServer = app.listen(0);
  await new Promise((resolve) => httpServer.on('listening', resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
});

after(async () => {
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  if (mongoClient) await mongoClient.close().catch(() => {});
  if (mongod) await mongod.stop();
});

function request(path, options = {}) {
  return fetch(`${baseUrl}${path}`, options);
}

function cookieHeader(res) {
  const cookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return cookies
    .map((c) => c.split(';')[0])
    .filter((c) => c.startsWith('sessionId='))
    .join('; ');
}

const ADMIN = { email: 'admin-reports@test.local', password: 'secret123', nickname: 'Admin Reports' };
const EDITOR = { email: 'editor-reports@test.local', password: 'secret123', nickname: 'Editor Reports', role: 'editor' };
const JSON_HEADERS = { 'Content-Type': 'application/json' };

async function login(user) {
  const res = await request('/api/auth/login', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ email: user.email, password: user.password }) });
  assert.equal(res.status, 200);
  return cookieHeader(res);
}

test('caducitat dels informes: 24 h per defecte; només l\'admin la canvia i es valida el rang', async () => {
  assert.equal((await request('/api/admin/settings/reports')).status, 401);

  await request('/api/auth/bootstrap', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(ADMIN) });
  const adminCookie = await login(ADMIN);
  await request('/api/auth/users', { method: 'POST', headers: { ...JSON_HEADERS, Cookie: adminCookie }, body: JSON.stringify(EDITOR) });
  const editorCookie = await login(EDITOR);

  const get = async () => (await (await request('/api/admin/settings/reports', { headers: { Cookie: adminCookie } })).json()).data;
  assert.equal((await get()).reportTtlHours, 24);
  assert.equal((await get()).max, 168);

  const post = (body, cookie = adminCookie) => request('/api/admin/settings/reports', { method: 'POST', headers: { ...JSON_HEADERS, Cookie: cookie }, body: JSON.stringify(body) });
  assert.equal((await post({ reportTtlHours: 48 }, editorCookie)).status, 403);
  assert.equal((await get()).reportTtlHours, 24);

  assert.equal((await post({})).status, 400);
  assert.equal((await post({ reportTtlHours: 0 })).status, 400);
  assert.equal((await post({ reportTtlHours: 169 })).status, 400);
  assert.equal((await post({ reportTtlHours: 'molt' })).status, 400);

  assert.equal((await post({ reportTtlHours: 48 })).status, 200);
  assert.equal((await get()).reportTtlHours, 48);
  const saved = await (await require('../../server/data/repositories').getSettingsCollection()).findOne({ _id: 'reports' });
  assert.equal(saved.reportTtlHours, 48);
  await post({ reportTtlHours: 24 });
});
