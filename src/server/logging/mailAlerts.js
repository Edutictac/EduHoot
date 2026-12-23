// Alertes per correu dels logs (fase 2 de docs/LOGGING.md).
// - ERROR: correu al moment, com a màxim un per tag cada 15 minuts (per tag i operació o ruta, si en porta:
//   tots els errors de ruta comparteixen el tag `route-error`); les repeticions dins
//   d'eixe interval es compten i ixen en el correu següent, amb l'últim missatge i la pila.
// - WARN: un resum diari, agrupat per tag, calculat a partir de la col·lecció `appLogs`
//   (no es perd si el servidor es reinicia entre resum i resum).
// Només funciona si està definida ALERT_MAIL_TO; sense ella no envia res (stage i dev).
// Des de /admin/logs es pot desactivar o triar el nivell: «error» (només errors) o
// «warn» (errors i resum diari dels avisos). Si el procés cau del tot, este mòdul no pot
// avisar: d'això s'encarrega la comprovació de salut de l'actualitzador de producció.
// Els errors d'enviament només van a consola: passar-los pel logger podria fer un bucle.
const Transport = require('winston-transport');

const ERROR_WINDOW_MS = 15 * 60 * 1000;
const DIGEST_CHECK_MS = 10 * 60 * 1000;
const DIGEST_MIN_GAP_MS = 23 * 60 * 60 * 1000;
const DIGEST_MAX_SPAN_MS = 48 * 60 * 60 * 1000;
const ALERT_LEVELS = ['error', 'warn'];
const DEFAULT_FROM = 'no-reply@edutictac.es';
const DEFAULT_TIME_ZONE = 'Europe/Madrid';
const DEFAULT_DIGEST_HOUR = 7;
// Camps interns del log que no aporten res al correu.
const SKIP_FIELDS = new Set(['level', 'message', 'timestamp', 'tag', 'stack', 'searchText']);

function parseRecipients(value) {
  return String(value || '').split(',').map((s) => s.trim()).filter(Boolean);
}

function envNameOf(nodeEnv) {
  return nodeEnv === 'development' ? 'dev' : nodeEnv === 'staging' ? 'stage' : 'prod';
}

function isLoopback(host) {
  return host === 'localhost' || host === '::1' || /^127\./.test(host);
}

function formatValue(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    try { return JSON.stringify(value); } catch (e) { return String(value); }
  }
  return String(value);
}

function createMailAlerts(opts = {}) {
  const env = opts.env || process.env;
  const to = parseRecipients(env.ALERT_MAIL_TO);
  const from = String(env.ALERT_MAIL_FROM || '').trim() || DEFAULT_FROM;
  const smtpHost = String(env.ALERT_SMTP_HOST || '').trim() || '127.0.0.1';
  const smtpPort = Number(env.ALERT_SMTP_PORT) || 25;
  const timeZone = String(env.ALERT_TIME_ZONE || '').trim() || DEFAULT_TIME_ZONE;
  const hourEnv = parseInt(env.ALERT_DIGEST_HOUR, 10);
  const digestHour = Number.isInteger(hourEnv) && hourEnv >= 0 && hourEnv <= 23 ? hourEnv : DEFAULT_DIGEST_HOUR;
  const baseUrl = String(env.PUBLIC_BASE_URL || env.BASE_URL || '').trim().replace(/\/+$/, '');
  const envName = envNameOf(env.NODE_ENV);
  const now = opts.now || (() => Date.now());
  const setTimer = opts.setTimer || ((fn, ms) => { const t = setTimeout(fn, ms); if (t.unref) t.unref(); return t; });
  const clearTimer = opts.clearTimer || ((t) => clearTimeout(t));
  const getLogsCollection = opts.getLogsCollection;
  const getSettingsCollection = opts.getSettingsCollection;
  let context = { version: '', imageTag: '' };
  let settings = { enabled: true, level: 'warn' };
  let digestInterval = null;
  let mailer = opts.sendMail || null;
  // tag -> { lastSentAt, repeated, since, last, timer }
  const errorState = new Map();

  function configured() { return to.length > 0; }
  function active() { return configured() && settings.enabled; }

  function sendMail(subject, text) {
    if (!mailer) {
      const nodemailer = require('nodemailer');
      const transport = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: false,
        // Al servidor de correu local (sense usuari ni contrasenya) no cal xifrar la connexió.
        ignoreTLS: isLoopback(smtpHost),
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000
      });
      mailer = (msg) => transport.sendMail(msg);
    }
    return Promise.resolve()
      .then(() => mailer({ from, to: to.join(', '), subject, text }))
      .catch((err) => {
        console.error('[mail-alerts] no s\'ha pogut enviar el correu d\'alerta', err && err.message ? err.message : err);
        throw err;
      });
  }

  function formatDate(value) {
    const d = value instanceof Date ? value : new Date(value);
    try { return d.toLocaleString('es-ES', { timeZone }); } catch (e) { return d.toISOString(); }
  }

  function header() {
    const version = [context.version, context.imageTag].filter(Boolean).join(', imatge ');
    return [`Entorn: ${envName}${version ? ` (versió ${version})` : ''}`];
  }

  function footer() {
    return baseUrl ? ['', `Logs: ${baseUrl}/admin/logs`] : [];
  }

  function errorMail(tag, info, repeated, since) {
    const lines = header();
    lines.push(`Data: ${formatDate(info.timestamp || now())}`);
    lines.push(`Tag: ${tag}`);
    lines.push(`Missatge: ${formatValue(info.message)}`);
    if (repeated > 0) {
      lines.push('', `Repetit ${repeated} ${repeated === 1 ? 'vegada' : 'vegades'} des de ${formatDate(since)} (es mostra l'última).`);
    }
    const fields = Object.keys(info).filter((k) => !SKIP_FIELDS.has(k) && info[k] !== undefined && info[k] !== null && info[k] !== '');
    if (fields.length) {
      lines.push('', 'Camps:');
      fields.forEach((k) => lines.push(`  ${k}: ${formatValue(info[k])}`));
    }
    if (info.stack) lines.push('', 'Pila:', String(info.stack));
    const subject = `[EduHoot ${envName}] ERROR ${tag}${repeated > 0 ? ` (repetit ${repeated})` : ''}`;
    return { subject, text: lines.concat(footer()).join('\n') };
  }

  function sendError(tag, info, repeated, since) {
    const mail = errorMail(tag, info, repeated, since);
    return sendMail(mail.subject, mail.text);
  }

  function flush(tag) {
    const st = errorState.get(tag);
    if (!st) return Promise.resolve();
    st.timer = null;
    if (!st.repeated) return Promise.resolve();
    const { last, repeated, since } = st;
    errorState.set(tag, { lastSentAt: now(), repeated: 0, since: null, last: null, timer: null });
    if (!active()) return Promise.resolve();
    return sendError(tag, last, repeated, since).catch(() => {});
  }

  // Un log d'error: s'envia ara o es compta fins que passe l'interval del seu tag.
  function handleError(info) {
    if (!active()) return Promise.resolve();
    const tag = [String(info.tag || info.message || 'error'), info.op || info.route].filter(Boolean).join(' ');
    const t = now();
    const st = errorState.get(tag);
    if (!st || t - st.lastSentAt >= ERROR_WINDOW_MS) {
      const repeated = st ? st.repeated : 0;
      const since = st ? st.since : null;
      if (st && st.timer) clearTimer(st.timer);
      errorState.set(tag, { lastSentAt: t, repeated: 0, since: null, last: null, timer: null });
      return sendError(tag, info, repeated, since).catch(() => {});
    }
    st.repeated += 1;
    if (!st.since) st.since = t;
    st.last = info;
    if (!st.timer) st.timer = setTimer(() => { flush(tag); }, Math.max(0, st.lastSentAt + ERROR_WINDOW_MS - t));
    return Promise.resolve();
  }

  function hourIn(date) {
    try {
      return Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(date));
    } catch (e) {
      return date.getHours();
    }
  }

  // Resum dels WARN des de l'últim resum (com a molt 48 h), una vegada al dia a partir de l'hora triada.
  async function sendDigestIfDue() {
    if (!active() || settings.level !== 'warn' || !getLogsCollection || !getSettingsCollection) return false;
    const t = new Date(now());
    if (hourIn(t) < digestHour) return false;
    const settingsColl = await getSettingsCollection();
    const doc = await settingsColl.findOne({ _id: 'logging' });
    const lastAt = doc && doc.alertsLastDigestAt ? new Date(doc.alertsLastDigestAt) : null;
    if (lastAt && t - lastAt < DIGEST_MIN_GAP_MS) return false;
    const since = lastAt && t - lastAt <= DIGEST_MAX_SPAN_MS ? lastAt : new Date(t.getTime() - 24 * 60 * 60 * 1000);
    // Es marca abans d'enviar: si l'enviament falla, no es repetix cada deu minuts.
    await settingsColl.updateOne({ _id: 'logging' }, { $set: { alertsLastDigestAt: t } }, { upsert: true });
    const logs = await getLogsCollection();
    const rows = await logs.aggregate([
      { $match: { level: 'warn', createdAt: { $gte: since, $lt: t } } },
      { $sort: { createdAt: 1 } },
      { $group: {
        _id: '$tag',
        count: { $sum: 1 },
        first: { $first: '$createdAt' },
        last: { $last: '$createdAt' },
        message: { $last: '$message' },
        meta: { $last: '$meta' }
      } },
      { $sort: { count: -1, _id: 1 } }
    ]).toArray();
    if (!rows.length) return false;
    const total = rows.reduce((sum, r) => sum + r.count, 0);
    const lines = header();
    lines.push(`Període: des de ${formatDate(since)} fins a ${formatDate(t)}`);
    lines.push(`Total: ${total} ${total === 1 ? 'avís' : 'avisos'} en ${rows.length} ${rows.length === 1 ? 'tag' : 'tags'}`);
    rows.forEach((r) => {
      lines.push('', `${r._id || '(sense tag)'}: ${r.count} ${r.count === 1 ? 'vegada' : 'vegades'} (primera ${formatDate(r.first)}, última ${formatDate(r.last)})`);
      const detail = r.meta ? formatValue(r.meta) : '';
      lines.push(`  Últim: ${formatValue(r.message)}${detail ? ` ${detail.length > 500 ? `${detail.slice(0, 500)}…` : detail}` : ''}`);
    });
    await sendMail(`[EduHoot ${envName}] Resum diari d'avisos (WARN): ${total}`, lines.concat(footer()).join('\n')).catch(() => {});
    return true;
  }

  class MailAlertTransport extends Transport {
    log(info, callback) {
      setImmediate(() => this.emit('logged', info));
      if (info && info.level === 'error') handleError(info);
      callback();
    }
  }

  return {
    transport: new MailAlertTransport({ level: 'error' }),
    configured,
    recipients: () => to.slice(),
    getSettings: () => ({ ...settings }),
    configure(next = {}) {
      if (typeof next.enabled === 'boolean') settings.enabled = next.enabled;
      if (ALERT_LEVELS.includes(next.level)) settings.level = next.level;
    },
    setContext(next = {}) { context = { ...context, ...next }; },
    async reload() {
      if (!getSettingsCollection) return;
      try {
        const coll = await getSettingsCollection();
        const doc = await coll.findOne({ _id: 'logging' });
        if (doc) this.configure({ enabled: doc.alertsEnabled, level: doc.alertsLevel });
      } catch (err) {
        console.error('[mail-alerts] no s\'ha pogut llegir la configuració', err && err.message ? err.message : err);
      }
    },
    start() {
      if (!configured() || digestInterval) return;
      // Al carregar el mòdul Mongo pot no estar disponible encara: es torna a llegir la configuració.
      this.reload();
      const tick = () => sendDigestIfDue().catch((err) => {
        console.error('[mail-alerts] no s\'ha pogut preparar el resum diari', err && err.message ? err.message : err);
      });
      digestInterval = setInterval(tick, DIGEST_CHECK_MS);
      if (digestInterval.unref) digestInterval.unref();
    },
    stop() {
      if (digestInterval) clearInterval(digestInterval);
      digestInterval = null;
      errorState.forEach((st) => { if (st.timer) clearTimer(st.timer); });
      errorState.clear();
    },
    handleError,
    flush,
    sendDigestIfDue,
    sendTest(by) {
      const lines = header().concat([
        `Data: ${formatDate(now())}`,
        '',
        `Correu de prova enviat des de /admin/logs${by ? ` per ${by}` : ''}.`,
        `Destinataris: ${to.join(', ')}`,
        `Alertes: ${settings.enabled ? 'activades' : 'desactivades'}, nivell ${settings.level}`
      ]);
      return sendMail(`[EduHoot ${envName}] Correu de prova de les alertes`, lines.concat(footer()).join('\n'));
    }
  };
}

module.exports = { createMailAlerts, parseRecipients, ERROR_WINDOW_MS, ALERT_LEVELS };
