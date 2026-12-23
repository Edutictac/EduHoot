// Alertes per correu dels logs: límit d'un correu per tag cada 15 minuts, recompte de repeticions,
// resum diari dels WARN i res sense ALERT_MAIL_TO.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMailAlerts, parseRecipients, ERROR_WINDOW_MS } = require('../../server/logging/mailAlerts');

const MIN = 60 * 1000;

function setup(extraEnv = {}, opts = {}) {
  const clock = { t: Date.parse('2026-12-22T10:00:00Z') };
  const sent = [];
  const timers = [];
  const alerts = createMailAlerts({
    env: { ALERT_MAIL_TO: 'a@example.org, b@example.org', NODE_ENV: 'production', PUBLIC_BASE_URL: 'https://eduhoot.example.org/', ...extraEnv },
    now: () => clock.t,
    sendMail: (msg) => { sent.push(msg); return Promise.resolve(); },
    setTimer: (fn, ms) => { const timer = { fn, at: clock.t + ms, done: false }; timers.push(timer); return timer; },
    clearTimer: (timer) => { timer.done = true; },
    ...opts
  });
  // Avança el rellotge i executa els temporitzadors vençuts.
  async function advance(ms) {
    clock.t += ms;
    for (const timer of timers) {
      if (!timer.done && timer.at <= clock.t) { timer.done = true; await timer.fn(); }
    }
    await new Promise((resolve) => setImmediate(resolve));
  }
  return { alerts, sent, clock, advance };
}

const err = (extra = {}) => ({ level: 'error', tag: 'route-error', message: 'route-error', route: '/api/x', error: 'boom', stack: 'Error: boom\n    at x.js:1', ...extra });

test('parseRecipients separa per comes i descarta buits', () => {
  assert.deepEqual(parseRecipients(' a@x.org, ,b@y.org '), ['a@x.org', 'b@y.org']);
  assert.deepEqual(parseRecipients(undefined), []);
});

test('sense ALERT_MAIL_TO no envia res', async () => {
  const { alerts, sent } = setup({ ALERT_MAIL_TO: '' });
  assert.equal(alerts.configured(), false);
  await alerts.handleError(err());
  assert.equal(sent.length, 0);
});

test('un ERROR s\'envia al moment amb entorn, camps, pila i enllaç als logs', async () => {
  const { alerts, sent } = setup();
  alerts.setContext({ version: '2.2.0', imageTag: 'stage-2026.12.18-1' });
  await alerts.handleError(err());
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'a@example.org, b@example.org');
  assert.equal(sent[0].from, 'no-reply@edutictac.es');
  assert.equal(sent[0].subject, '[EduHoot prod] ERROR route-error /api/x');
  assert.match(sent[0].text, /Entorn: prod \(versió 2\.2\.0, imatge stage-2026\.12\.18-1\)/);
  assert.match(sent[0].text, /route: \/api\/x/);
  assert.match(sent[0].text, /Pila:\nError: boom/);
  assert.match(sent[0].text, /Logs: https:\/\/eduhoot\.example\.org\/admin\/logs/);
});

test('les repeticions del mateix tag en 15 minuts ixen en un sol correu amb el recompte i l\'últim missatge', async () => {
  const { alerts, sent, advance } = setup();
  await alerts.handleError(err());
  await advance(1 * MIN);
  await alerts.handleError(err({ error: 'segon' }));
  await advance(1 * MIN);
  await alerts.handleError(err({ error: 'tercer' }));
  // Un altre tag, o el mateix tag en una altra ruta o operació, no queda limitat pel primer.
  await alerts.handleError(err({ tag: 'socket-error', message: 'socket-error', route: undefined }));
  await alerts.handleError(err({ route: '/api/y' }));
  await alerts.handleError(err({ route: undefined, op: 'authentik-auth' }));
  assert.equal(sent.length, 4);
  assert.deepEqual(sent.slice(1).map((m) => m.subject), [
    '[EduHoot prod] ERROR socket-error', '[EduHoot prod] ERROR route-error /api/y', '[EduHoot prod] ERROR route-error authentik-auth'
  ]);
  await advance(ERROR_WINDOW_MS);
  assert.equal(sent.length, 5);
  assert.equal(sent[4].subject, '[EduHoot prod] ERROR route-error /api/x (repetit 2)');
  assert.match(sent[4].text, /Repetit 2 vegades des de/);
  assert.match(sent[4].text, /error: tercer/);
  // Després del recompte torna a comptar l'interval: el següent s'espera.
  await advance(1 * MIN);
  await alerts.handleError(err());
  assert.equal(sent.length, 5);
});

test('si no es repetix, no hi ha correu de recompte', async () => {
  const { alerts, sent, advance } = setup();
  await alerts.handleError(err());
  await advance(ERROR_WINDOW_MS * 2);
  assert.equal(sent.length, 1);
  await alerts.handleError(err());
  assert.equal(sent.length, 2);
});

test('desactivades des de /admin/logs no envien', async () => {
  const { alerts, sent } = setup();
  alerts.configure({ enabled: false });
  await alerts.handleError(err());
  assert.equal(sent.length, 0);
  alerts.configure({ enabled: true, level: 'nivell-raro' });
  assert.equal(alerts.getSettings().level, 'warn');
});

function fakeDb(rows, settingsDoc = null) {
  const state = { doc: settingsDoc, pipeline: null };
  return {
    state,
    getSettingsCollection: async () => ({
      findOne: async () => state.doc,
      updateOne: async (q, update) => { state.doc = { ...(state.doc || {}), ...update.$set }; }
    }),
    getLogsCollection: async () => ({
      aggregate: (pipeline) => { state.pipeline = pipeline; return { toArray: async () => rows }; }
    })
  };
}

const WARN_ROWS = [
  { _id: 'player-join', count: 37, first: new Date('2026-12-21T09:00:00Z'), last: new Date('2026-12-22T05:00:00Z'), message: 'player-join sin partida para ese PIN', meta: { reason: 'no-game' } },
  { _id: 'report-download', count: 1, first: new Date('2026-12-21T12:00:00Z'), last: new Date('2026-12-21T12:00:00Z'), message: 'report-download', meta: null }
];

test('el resum diari agrupa els WARN per tag i només s\'envia una vegada al dia', async () => {
  const db = fakeDb(WARN_ROWS);
  const { alerts, sent, clock } = setup({}, db);
  await alerts.sendDigestIfDue();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].subject, '[EduHoot prod] Resum diari d\'avisos (WARN): 38');
  assert.match(sent[0].text, /player-join: 37 vegades/);
  assert.match(sent[0].text, /report-download: 1 vegada/);
  assert.match(sent[0].text, /no-game/);
  assert.equal(db.state.pipeline[0].$match.level, 'warn');
  // Deu minuts després ja no toca.
  clock.t += 10 * MIN;
  await alerts.sendDigestIfDue();
  assert.equal(sent.length, 1);
  // L'endemà, sí, des de l'últim resum.
  const lastAt = db.state.doc.alertsLastDigestAt;
  clock.t += 24 * 60 * MIN;
  await alerts.sendDigestIfDue();
  assert.equal(sent.length, 2);
  assert.equal(db.state.pipeline[0].$match.createdAt.$gte.getTime(), lastAt.getTime());
});

test('el resum no s\'envia abans de l\'hora, amb nivell «error» ni si no hi ha avisos', async () => {
  // 05:00 UTC = 06:00 a Madrid, abans de les 7.
  const early = setup({}, fakeDb(WARN_ROWS));
  early.clock.t = Date.parse('2026-12-22T05:00:00Z');
  assert.equal(await early.alerts.sendDigestIfDue(), false);

  const onlyErrors = setup({}, fakeDb(WARN_ROWS));
  onlyErrors.alerts.configure({ level: 'error' });
  assert.equal(await onlyErrors.alerts.sendDigestIfDue(), false);

  const empty = setup({}, fakeDb([]));
  assert.equal(await empty.alerts.sendDigestIfDue(), false);
  assert.equal(empty.sent.length + early.sent.length + onlyErrors.sent.length, 0);
});

test('el transport de Winston només passa els ERROR', async () => {
  const { alerts, sent } = setup();
  await new Promise((resolve) => alerts.transport.log({ level: 'warn', tag: 'x', message: 'x' }, resolve));
  await new Promise((resolve) => alerts.transport.log(err(), resolve));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /ERROR route-error/);
});

test('un error d\'enviament no es propaga', async () => {
  const { alerts } = setup({}, { sendMail: () => Promise.reject(new Error('smtp caigut')) });
  const original = console.error;
  console.error = () => {};
  try {
    await alerts.handleError(err());
  } finally {
    console.error = original;
  }
});
