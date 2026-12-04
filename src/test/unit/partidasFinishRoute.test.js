const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const createGameHistoryRouter = require('../../server/routes/gameHistory');

async function withApp(user, liveControl, fn) {
  const app = express();
  app.use((req, _res, next) => { req.user = user; next(); });
  app.use(createGameHistoryRouter({ gameHistory: {}, liveControl }));
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  try { await fn(`http://127.0.0.1:${server.address().port}`); } finally { server.close(); }
}

test('terminar una partida en curso: sin sesión 401', async () => {
  await withApp(null, { finishByHistory: async () => 'ok' }, async (base) => {
    assert.equal((await fetch(`${base}/api/partidas/abc/finish`, { method: 'POST' })).status, 401);
  });
});

test('terminar: llama al control con el id y el usuario y responde ok', async () => {
  const calls = [];
  await withApp({ id: 'u1' }, { finishByHistory: async (id, owner) => { calls.push([id, owner]); return 'ok'; } }, async (base) => {
    const res = await fetch(`${base}/api/partidas/abc/finish`, { method: 'POST' });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
  });
  assert.deepEqual(calls, [['abc', 'u1']]);
});

test('terminar: si la partida ya no está en curso o no es suya, 404', async () => {
  await withApp({ id: 'u2' }, { finishByHistory: async () => 'not-found' }, async (base) => {
    assert.equal((await fetch(`${base}/api/partidas/abc/finish`, { method: 'POST' })).status, 404);
  });
  await withApp({ id: 'u2' }, undefined, async (base) => {
    assert.equal((await fetch(`${base}/api/partidas/abc/finish`, { method: 'POST' })).status, 404);
  });
});
