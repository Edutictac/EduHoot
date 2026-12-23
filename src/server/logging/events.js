// Utilidades comunes de logging (plan en LOGGING_HOWTO.md): errores con pila, eventos con
// campos estándar y contexto de petición (reqId) sin pasar `req` a cada función.
const { AsyncLocalStorage } = require('node:async_hooks');
const crypto = require('node:crypto');
// El logger es carga en el primer log, no en importar este mòdul: carregar-lo obri la connexió a Mongo
// (i els seus reintents), i així els mòduls que només l'importen no la necessiten. També evita la
// dependència circular logger -> repositories -> db -> events.
function getLogger() { return require('../logger').logger; }

const STACK_LINES = 8;
const requestContext = new AsyncLocalStorage();

// { error, stack }: mensaje y pila recortada (la pila sola permite localizar el origen).
function errFields(err) {
  const error = err && err.message ? err.message : String(err);
  const stack = err && err.stack ? String(err.stack).split('\n').slice(0, STACK_LINES).join('\n') : '';
  return stack ? { error, stack } : { error };
}

// Un evento con tag: logEvent('host-timeout', { pin }, 'warn').
function logEvent(tag, fields = {}, level = 'info') {
  const logger = getLogger();
  const fn = typeof logger[level] === 'function' ? level : 'info';
  logger[fn](tag, Object.assign({ tag }, fields));
}

// Middleware: id corto por petición, accesible desde cualquier punto de la cadena asíncrona.
function requestIdMiddleware(req, res, next) {
  const reqId = crypto.randomBytes(4).toString('hex');
  res.setHeader('X-Request-Id', reqId);
  requestContext.run({ reqId, method: req.method, route: (req.baseUrl || '') + (req.path || '') }, next);
}

function currentRequest() {
  return requestContext.getStore() || {};
}

// Error de una ruta (el `catch` que responde 500): ruta, reqId y pila.
function logRouteError(err, extra = {}) {
  const ctx = currentRequest();
  getLogger().error('route-error', Object.assign({ tag: 'route-error', route: ctx.route, method: ctx.method, reqId: ctx.reqId }, extra, errFields(err)));
}

module.exports = { errFields, logEvent, requestIdMiddleware, currentRequest, logRouteError, STACK_LINES };
