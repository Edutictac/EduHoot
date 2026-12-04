const test = require('node:test');
const assert = require('node:assert/strict');
const { logger } = require('../../server/logger');
const { errFields, logEvent, requestIdMiddleware, currentRequest, logRouteError, STACK_LINES } = require('../../server/logging/events');

// Captura lo que se registra sin escribir en consola ni en Mongo.
function capture(fn) {
  const calls = [];
  const originals = {};
  ['info', 'warn', 'error', 'debug'].forEach((lvl) => {
    originals[lvl] = logger[lvl];
    logger[lvl] = (msg, meta) => calls.push({ lvl, msg, meta });
  });
  try { fn(); } finally { Object.assign(logger, originals); }
  return calls;
}

test('errFields: mensaje y pila recortada', () => {
  const err = new Error('boom');
  const out = errFields(err);
  assert.equal(out.error, 'boom');
  assert.ok(out.stack.split('\n').length <= STACK_LINES);
  assert.match(out.stack, /boom/);
});

test('errFields: valores que no son Error', () => {
  assert.deepEqual(errFields('texto'), { error: 'texto' });
  assert.deepEqual(errFields(undefined), { error: 'undefined' });
});

test('logEvent: añade el tag y respeta el nivel', () => {
  const calls = capture(() => {
    logEvent('host-timeout', { pin: '123' }, 'warn');
    logEvent('server-start', { version: '1' });
    logEvent('x', {}, 'nivel-raro');
  });
  assert.deepEqual(calls[0], { lvl: 'warn', msg: 'host-timeout', meta: { tag: 'host-timeout', pin: '123' } });
  assert.equal(calls[1].lvl, 'info');
  assert.equal(calls[2].lvl, 'info');
});

test('logRouteError: usa el reqId y la ruta de la petición en curso', () => {
  const headers = {};
  const req = { method: 'POST', baseUrl: '/api', path: '/quizzes' };
  const res = { setHeader: (k, v) => { headers[k] = v; } };
  let calls;
  requestIdMiddleware(req, res, () => {
    assert.equal(currentRequest().reqId, headers['X-Request-Id']);
    calls = capture(() => logRouteError(new Error('fallo')));
  });
  assert.match(headers['X-Request-Id'], /^[0-9a-f]{8}$/);
  assert.equal(calls[0].lvl, 'error');
  assert.equal(calls[0].meta.tag, 'route-error');
  assert.equal(calls[0].meta.route, '/api/quizzes');
  assert.equal(calls[0].meta.method, 'POST');
  assert.equal(calls[0].meta.reqId, headers['X-Request-Id']);
  assert.ok(calls[0].meta.stack);
});

test('logRouteError: fuera de una petición no falla', () => {
  const calls = capture(() => logRouteError(new Error('x')));
  assert.equal(calls[0].meta.reqId, undefined);
});
