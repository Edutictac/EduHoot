// Sincronización stage ↔ prod por paquetes (solo administración). Ver .local/SYNC_HOWTO.md.
// exportPackage genera un objeto serializable; previewPackage compara con la BD destino sin escribir;
// applyPackage importa según las acciones elegidas por elemento (skip | overwrite | copy).
const crypto = require('crypto');
const { ObjectId } = require('mongodb');
const { parseReportResults } = require('./reportResults');
const { ALPHABET, CODE_LENGTH } = require('./homework');

const SCHEMA = 1;
const IMAGES_PREFIX = '/uploads/quiz-images/';
const SAFE_IMAGE_NAME = /^[A-Za-z0-9._-]{1,200}$/;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ACTIONS = ['skip', 'overwrite', 'copy'];
const KINDS = ['quizzes', 'gameHistory', 'homeworks'];

// Recorre objetos y listas planos sustituyendo cada cadena con fn (fechas e ids no se tocan).
function mapStrings(value, fn) {
  if (typeof value === 'string') return fn(value);
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, fn));
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out = {};
    Object.keys(value).forEach((k) => { out[k] = mapStrings(value[k], fn); });
    return out;
  }
  return value;
}

const strip = (doc) => { const { _id, ...rest } = doc; return rest; };

function randomCode() {
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) out += ALPHABET.charAt(crypto.randomInt(ALPHABET.length));
  return out;
}

// ---- Ofuscación de nombres del alumnado (estable dentro del paquete) ----
function createNameMap() {
  const map = new Map();
  return (name) => {
    const key = String(name || '').trim();
    if (!key) return key;
    if (!map.has(key)) map.set(key, `Alumno ${String(map.size + 1).padStart(2, '0')}`);
    return map.get(key);
  };
}

function csvField(value) {
  const s = String(value);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Sustituye en el CSV del informe toda celda que sea exactamente un nombre de jugador.
function obfuscateCsv(csv, names, alias) {
  const text = String(csv || '');
  if (!text || !names.size) return text;
  // Reutiliza el parser del informe vía parseReportResults para los nombres; aquí se reescribe por celdas.
  const rows = [];
  let row = []; let field = ''; let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i += 1; } else quoted = false; } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ';') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.map((r) => r.map((cell) => (names.has(cell) ? alias(cell) : cell)).map(csvField).join(';')).join('\n') + '\n';
}

function obfuscateHistory(doc, alias) {
  const out = { ...doc };
  const names = new Set(parseReportResults(doc.csv).players.map((p) => p.name).filter(Boolean));
  Object.keys(doc.icons || {}).forEach((n) => names.add(n));
  out.csv = obfuscateCsv(doc.csv, names, alias);
  out.icons = {};
  Object.entries(doc.icons || {}).forEach(([n, icon]) => { out.icons[alias(n)] = icon; });
  return out;
}

function obfuscateAttempt(doc, alias) {
  const name = alias(doc.name);
  // Código de recuperación inservible: nadie puede reabrir el intento con el original.
  return { ...doc, name, studentKey: name.toLowerCase(), recoveryHash: crypto.randomBytes(32).toString('hex') };
}

module.exports = function createSyncService({
  getGamesCollection, getGameHistoryCollection, getHomeworksCollection, getHomeworkAttemptsCollection, getUsersCollection,
  appVersion = '', source = '', readImage = async () => null, writeImage = async () => false
}) {
  async function emailsById(ids) {
    const out = new Map();
    const unique = [...new Set(ids.filter(Boolean).map(String))];
    const valid = unique.filter((id) => ObjectId.isValid(id));
    if (!valid.length) return out;
    const users = await (await getUsersCollection()).find({ _id: { $in: valid.map((id) => new ObjectId(id)) } }).toArray();
    users.forEach((u) => { if (u.email) out.set(String(u._id), String(u.email).toLowerCase()); });
    return out;
  }

  async function userIdByEmail(email) {
    if (!email) return null;
    const u = await (await getUsersCollection()).findOne({ email: String(email).toLowerCase() });
    return u ? String(u._id) : null;
  }

  // sel: { quizzes: [id], gameHistory: [_id], homeworks: [code] }
  // images: 'reference' (por defecto) reescribe las rutas /uploads/... a URL completa del origen (baseUrl);
  // 'bundle' incluye los ficheros de quiz-images en el paquete (images[nombre] = base64) y conserva la ruta relativa.
  async function exportPackage(sel = {}, { obfuscate = true, images = 'reference', baseUrl = '' } = {}) {
    const quizIds = (sel.quizzes || []).map((v) => Number(v)).filter(Number.isFinite);
    const quizzes = quizIds.length ? await (await getGamesCollection()).find({ id: { $in: quizIds } }).toArray() : [];
    const histIds = (sel.gameHistory || []).filter((v) => ObjectId.isValid(String(v))).map((v) => new ObjectId(String(v)));
    const history = histIds.length
      ? await (await getGameHistoryCollection()).find({ _id: { $in: histIds }, status: { $ne: 'running' } }).toArray() : [];
    const codes = (sel.homeworks || []).map(String);
    const homeworks = codes.length ? await (await getHomeworksCollection()).find({ code: { $in: codes } }).toArray() : [];
    const attempts = codes.length ? await (await getHomeworkAttemptsCollection()).find({ code: { $in: homeworks.map((h) => h.code) } }).toArray() : [];

    // Dependencias: la partida o el deber arrastran su cuestionario si existe aquí.
    const have = new Set(quizzes.map((q) => String(q.id)));
    const wanted = [...history, ...homeworks].map((d) => d.quizId).filter((id) => id !== undefined && id !== '' && !have.has(String(id)));
    const extraIds = [...new Set(wanted.map(Number).filter(Number.isFinite))];
    if (extraIds.length) {
      (await (await getGamesCollection()).find({ id: { $in: extraIds } }).toArray()).forEach((q) => quizzes.push(q));
    }

    const alias = createNameMap();
    const users = await emailsById([...quizzes.map((q) => q.ownerId), ...history.map((h) => h.ownerId), ...homeworks.map((h) => h.ownerId)]);
    const emailOf = (id) => users.get(String(id)) || '';
    const bundled = {};
    const missing = new Set();
    const used = new Set();
    const fixImages = async (list) => {
      // Primero se recogen los nombres; la lectura de ficheros es asíncrona.
      const names = new Set();
      list.forEach((d) => mapStrings(d, (str) => { if (str.startsWith(IMAGES_PREFIX)) names.add(str.slice(IMAGES_PREFIX.length)); return str; }));
      if (images === 'bundle') {
        for (const name of names) {
          if (!SAFE_IMAGE_NAME.test(name) || used.has(name)) continue;
          used.add(name);
          const buf = await readImage(name);
          if (buf && buf.length <= MAX_IMAGE_BYTES) bundled[name] = buf.toString('base64'); else missing.add(name);
        }
      }
      const toAbsolute = (str) => {
        if (!str.startsWith('/uploads/') || !baseUrl) return str;
        if (images === 'bundle' && str.startsWith(IMAGES_PREFIX) && bundled[str.slice(IMAGES_PREFIX.length)]) return str;
        try { return new URL(str, baseUrl).href; } catch (err) { return str; }
      };
      return list.map((d) => mapStrings(d, toAbsolute));
    };
    const outQuizzes = await fixImages(quizzes.map((q) => ({ ...strip(q), syncOrigin: { source, id: String(q.id) }, ownerEmail: emailOf(q.ownerId) || q.ownerEmail || '' })));
    const outHomeworks = await fixImages(homeworks.map((h) => ({
      ...strip(h), syncOrigin: { source, id: h.code }, ownerEmail: emailOf(h.ownerId),
      attempts: attempts.filter((a) => a.code === h.code).map((a) => {
        const base = strip(a);
        return obfuscate ? obfuscateAttempt(base, alias) : base;
      })
    })));
    return {
      schema: SCHEMA, source, appVersion, exportedAt: new Date().toISOString(), obfuscated: !!obfuscate,
      imagesMode: images === 'bundle' ? 'bundle' : 'reference', images: bundled, imagesMissing: [...missing],
      quizzes: outQuizzes,
      gameHistory: history.map((h) => {
        const base = { ...strip(h), syncOrigin: { source, id: String(h._id) }, ownerEmail: emailOf(h.ownerId) };
        return obfuscate ? obfuscateHistory(base, alias) : base;
      }),
      homeworks: outHomeworks
    };
  }

  function validate(pkg) {
    if (!pkg || typeof pkg !== 'object') return 'bad-package';
    if (pkg.schema !== SCHEMA) return 'bad-schema';
    for (const k of KINDS) {
      if (pkg[k] === undefined) continue;
      if (!Array.isArray(pkg[k])) return 'bad-package';
      // Cada documento debe ser un objeto y, si trae syncOrigin, con source e id de texto (van directos a filtros de Mongo).
      for (const doc of pkg[k]) {
        if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return 'bad-package';
        const o = doc.syncOrigin;
        if (o !== undefined && (!o || typeof o.source !== 'string' || typeof o.id !== 'string')) return 'bad-package';
      }
    }
    return null;
  }

  const originId = (doc) => String((doc.syncOrigin && doc.syncOrigin.id) || '');
  const originKey = (doc) => (doc.syncOrigin ? `${doc.syncOrigin.source}:${doc.syncOrigin.id}` : '');
  // Fechas que viajan como texto ISO en el paquete JSON: se devuelven a Date al escribir.
  const reviveDates = (doc, fields) => {
    const out = { ...doc };
    fields.forEach((f) => { if (typeof out[f] === 'string' && !Number.isNaN(Date.parse(out[f]))) out[f] = new Date(out[f]); });
    return out;
  };

  // Primero por syncOrigin (importado antes desde el mismo origen); si no, por clave natural y propietario
  // (cuestionario: nombre; partida: cuestionario y fecha de fin; deber: título y fecha límite).
  async function findExisting(kind, doc) {
    const col = kind === 'quizzes' ? await getGamesCollection() : kind === 'gameHistory' ? await getGameHistoryCollection() : await getHomeworksCollection();
    if (doc.syncOrigin && doc.syncOrigin.id) {
      const hit = await col.findOne({ 'syncOrigin.source': doc.syncOrigin.source, 'syncOrigin.id': doc.syncOrigin.id });
      if (hit) return hit;
    }
    const ownerId = await userIdByEmail(doc.ownerEmail);
    if (!ownerId) return null;
    if (kind === 'quizzes') return doc.name ? col.findOne({ name: doc.name, ownerId }) : null;
    if (kind === 'gameHistory') return doc.finishedAt ? col.findOne({ ownerId, quizName: doc.quizName, finishedAt: new Date(doc.finishedAt) }) : null;
    return doc.title ? col.findOne({ ownerId, title: doc.title, deadline: doc.deadline }) : null;
  }

  // No escribe. Devuelve un elemento por documento con su estado y las acciones posibles.
  async function previewPackage(pkg) {
    const err = validate(pkg);
    if (err) return { error: err };
    const items = [];
    for (const kind of KINDS) {
      for (const doc of pkg[kind] || []) {
        const existing = await findExisting(kind, doc);
        const owner = await userIdByEmail(doc.ownerEmail);
        const warnings = [];
        if (!owner) warnings.push('owner-missing');
        if (kind === 'gameHistory' && doc.finishedAt && new Date(doc.finishedAt) < new Date(Date.now() - 90 * 864e5)) warnings.push('expired-retention');
        // Partida o deber cuyo cuestionario no viaja en el paquete: se importa sin enlace a ningún cuestionario.
        if (kind !== 'quizzes' && !(pkg.quizzes || []).some((q) => originId(q) === String(doc.quizId))) warnings.push('quiz-not-in-package');
        // Sobrescribir un deber que ya tiene intentos: se conservan los de destino.
        if (kind === 'homeworks' && existing && await (await getHomeworkAttemptsCollection()).countDocuments({ code: existing.code })) warnings.push('has-attempts');
        items.push({
          kind, key: originKey(doc),
          label: kind === 'quizzes' ? doc.name : kind === 'gameHistory' ? doc.quizName : doc.title,
          status: existing ? 'exists' : 'new',
          actions: existing ? ['skip', 'overwrite', 'copy'] : ['skip', 'copy'],
          defaultAction: existing ? 'skip' : 'copy',
          warnings
        });
      }
    }
    return { items, obfuscated: !!pkg.obfuscated, source: pkg.source || '', imagesMode: pkg.imagesMode || 'reference', imagesCount: Object.keys(pkg.images || {}).length, imagesMissing: (pkg.imagesMissing || []).length };
  }

  async function nextQuizId(col) {
    const doc = await col.find({}, { projection: { id: 1 } }).sort({ id: -1 }).limit(1).next();
    return (doc && doc.id ? doc.id : 0) + 1;
  }

  // actions: { '<kind>|<key>': 'skip'|'overwrite'|'copy' }; options.ownerFallback: 'admin' | 'skip'; options.adminUserId.
  async function applyPackage(pkg, actions = {}, { ownerFallback = 'admin', adminUserId = '' } = {}) {
    const err = validate(pkg);
    if (err) return { error: err };
    const report = { created: 0, updated: 0, skipped: 0, items: [], imagesWritten: 0 };
    // Imágenes incluidas en el paquete: nombre = hash, así que solo se escriben si no existen ya.
    for (const [name, b64] of Object.entries(pkg.images || {})) {
      if (!SAFE_IMAGE_NAME.test(name) || typeof b64 !== 'string') continue;
      const buf = Buffer.from(b64, 'base64');
      if (!buf.length || buf.length > MAX_IMAGE_BYTES) continue;
      if (await writeImage(name, buf)) report.imagesWritten += 1;
    }
    const quizMap = new Map(); // id origen → id destino
    const games = await getGamesCollection();

    async function resolveOwner(doc) {
      const id = await userIdByEmail(doc.ownerEmail);
      if (id) return id;
      return ownerFallback === 'admin' && adminUserId ? String(adminUserId) : null;
    }
    const actionOf = (kind, doc, existing) => {
      const a = actions[`${kind}|${originKey(doc)}`];
      return ACTIONS.includes(a) ? a : (existing ? 'skip' : 'copy');
    };
    const note = (kind, doc, result, extra) => { report.items.push({ kind, key: originKey(doc), result, ...extra }); };
    // Cuestionarios del paquete: si uno se omite sin tener equivalente en destino, lo que depende de él no se importa
    // (su quizId apuntaría a un cuestionario inexistente o ajeno).
    const pkgQuizIds = new Set((pkg.quizzes || []).map(originId));
    const quizUnresolved = (qid) => pkgQuizIds.has(String(qid)) && !quizMap.has(String(qid));

    for (const doc of pkg.quizzes || []) {
      const existing = await findExisting('quizzes', doc);
      const action = actionOf('quizzes', doc, existing);
      const owner = await resolveOwner(doc);
      if (action === 'skip' || !owner) {
        if (existing && originId(doc)) quizMap.set(originId(doc), existing.id);
        report.skipped += 1; note('quizzes', doc, owner ? 'skipped' : 'owner-missing'); continue;
      }
      const { ownerEmail, createdAt, ...rest } = reviveDates(doc, ['createdAt', 'updatedAt']);
      const data = { ...rest, ownerId: owner, ownerEmail: ownerEmail || '', updatedAt: new Date() };
      if (action === 'overwrite' && existing) {
        // La fecha de creación del destino no se toca.
        await games.updateOne({ _id: existing._id }, { $set: { ...data, id: existing.id } });
        if (originId(doc)) quizMap.set(originId(doc), existing.id);
        report.updated += 1; note('quizzes', doc, 'updated');
      } else {
        const id = await nextQuizId(games);
        await games.insertOne({ ...data, id, createdAt: new Date() });
        if (originId(doc)) quizMap.set(originId(doc), id);
        report.created += 1; note('quizzes', doc, 'created');
      }
    }
    // Los ids de cuestionario son contadores de cada entorno: si el cuestionario no viaja en el paquete, su id no vale
    // en destino y la partida o el deber se importa sin enlace (quizId vacío) en lugar de apuntar a otro cuestionario.
    const mapQuiz = (qid) => (quizMap.has(String(qid)) ? quizMap.get(String(qid)) : (pkgQuizIds.has(String(qid)) ? qid : ''));
    const unlinked = (qid) => !pkgQuizIds.has(String(qid));

    const history = await getGameHistoryCollection();
    for (const doc of pkg.gameHistory || []) {
      const existing = await findExisting('gameHistory', doc);
      const action = actionOf('gameHistory', doc, existing);
      const owner = await resolveOwner(doc);
      if (action === 'skip' || !owner) { report.skipped += 1; note('gameHistory', doc, owner ? 'skipped' : 'owner-missing'); continue; }
      if (quizUnresolved(doc.quizId)) { report.skipped += 1; note('gameHistory', doc, 'quiz-missing'); continue; }
      const { ownerEmail, ...rest } = doc;
      const data = { ...rest, ownerId: owner, quizId: mapQuiz(doc.quizId), finishedAt: doc.finishedAt ? new Date(doc.finishedAt) : new Date(), status: 'finished' };
      if (data.startedAt) data.startedAt = new Date(data.startedAt);
      if (action === 'overwrite' && existing) { await history.updateOne({ _id: existing._id }, { $set: data }); report.updated += 1; note('gameHistory', doc, 'updated', unlinked(doc.quizId) ? { warning: 'quiz-unlinked' } : undefined); }
      else { await history.insertOne(data); report.created += 1; note('gameHistory', doc, 'created', unlinked(doc.quizId) ? { warning: 'quiz-unlinked' } : undefined); }
    }

    const homeworks = await getHomeworksCollection();
    const attemptsCol = await getHomeworkAttemptsCollection();
    for (const doc of pkg.homeworks || []) {
      const existing = await findExisting('homeworks', doc);
      const action = actionOf('homeworks', doc, existing);
      const owner = await resolveOwner(doc);
      if (action === 'skip' || !owner) { report.skipped += 1; note('homeworks', doc, owner ? 'skipped' : 'owner-missing'); continue; }
      if (quizUnresolved(doc.quizId)) { report.skipped += 1; note('homeworks', doc, 'quiz-missing'); continue; }
      const { ownerEmail, attempts = [], ...rest } = doc;
      const data = { ...rest, ownerId: owner, quizId: mapQuiz(doc.quizId) };
      let code;
      let keepAttempts = false;
      const extra = unlinked(doc.quizId) ? { warning: 'quiz-unlinked' } : {};
      if (action === 'overwrite' && existing) {
        code = existing.code;
        await homeworks.updateOne({ _id: existing._id }, { $set: { ...data, code } });
        // Los intentos reales del destino no se tocan: el paquete (ofuscado por defecto) nunca los sustituye.
        keepAttempts = (await attemptsCol.countDocuments({ code })) > 0;
        report.updated += 1;
        note('homeworks', doc, 'updated', keepAttempts ? { ...extra, warning: 'attempts-kept' } : extra);
      } else {
        // Se conserva el código si está libre; si no, se genera otro.
        code = doc.code;
        if (await homeworks.findOne({ code })) { do { code = randomCode(); } while (await homeworks.findOne({ code })); }
        await homeworks.insertOne({ ...data, code });
        report.created += 1; note('homeworks', doc, 'created', extra);
      }
      if (!keepAttempts) for (const a of attempts) await attemptsCol.insertOne({ ...a, code });
    }
    return report;
  }

  return { exportPackage, previewPackage, applyPackage, SCHEMA };
};
// Nombre del entorno que se muestra y se pide al confirmar: dev (NODE_ENV=development), stage (staging) o prod.
module.exports.envNameOf = (nodeEnv) => (nodeEnv === 'development' ? 'dev' : nodeEnv === 'staging' ? 'stage' : 'prod');
module.exports.obfuscateCsv = obfuscateCsv;
module.exports.createNameMap = createNameMap;
