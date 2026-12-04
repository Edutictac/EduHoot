// Sincronización stage ↔ prod por paquetes (solo administración). Ver .local/SYNC_HOWTO.md.
// exportPackage genera un objeto serializable; previewPackage compara con la BD destino sin escribir;
// applyPackage importa según las acciones elegidas por elemento (skip | overwrite | copy).
const crypto = require('crypto');
const { ObjectId } = require('mongodb');
const { parseReportResults } = require('./reportResults');
const { ALPHABET, CODE_LENGTH } = require('./homework');

const SCHEMA = 1;
const ACTIONS = ['skip', 'overwrite', 'copy'];
const KINDS = ['quizzes', 'gameHistory', 'homeworks'];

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
  appVersion = '', source = ''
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
  async function exportPackage(sel = {}, { obfuscate = true } = {}) {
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
    return {
      schema: SCHEMA, source, appVersion, exportedAt: new Date().toISOString(), obfuscated: !!obfuscate,
      quizzes: quizzes.map((q) => ({ ...strip(q), syncOrigin: { source, id: String(q.id) }, ownerEmail: emailOf(q.ownerId) || q.ownerEmail || '' })),
      gameHistory: history.map((h) => {
        const base = { ...strip(h), syncOrigin: { source, id: String(h._id) }, ownerEmail: emailOf(h.ownerId) };
        return obfuscate ? obfuscateHistory(base, alias) : base;
      }),
      homeworks: homeworks.map((h) => ({
        ...strip(h), syncOrigin: { source, id: h.code }, ownerEmail: emailOf(h.ownerId),
        attempts: attempts.filter((a) => a.code === h.code).map((a) => {
          const base = strip(a);
          return obfuscate ? obfuscateAttempt(base, alias) : base;
        })
      }))
    };
  }

  function validate(pkg) {
    if (!pkg || typeof pkg !== 'object') return 'bad-package';
    if (pkg.schema !== SCHEMA) return 'bad-schema';
    for (const k of KINDS) if (pkg[k] !== undefined && !Array.isArray(pkg[k])) return 'bad-package';
    return null;
  }

  const originKey = (doc) => (doc.syncOrigin ? `${doc.syncOrigin.source}:${doc.syncOrigin.id}` : '');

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
    return { items, obfuscated: !!pkg.obfuscated, source: pkg.source || '' };
  }

  async function nextQuizId(col) {
    const doc = await col.find({}, { projection: { id: 1 } }).sort({ id: -1 }).limit(1).next();
    return (doc && doc.id ? doc.id : 0) + 1;
  }

  // actions: { '<kind>|<key>': 'skip'|'overwrite'|'copy' }; options.ownerFallback: 'admin' | 'skip'; options.adminUserId.
  async function applyPackage(pkg, actions = {}, { ownerFallback = 'admin', adminUserId = '' } = {}) {
    const err = validate(pkg);
    if (err) return { error: err };
    const report = { created: 0, updated: 0, skipped: 0, items: [] };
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
    const note = (kind, doc, result) => { report.items.push({ kind, key: originKey(doc), result }); };

    for (const doc of pkg.quizzes || []) {
      const existing = await findExisting('quizzes', doc);
      const action = actionOf('quizzes', doc, existing);
      const owner = await resolveOwner(doc);
      if (action === 'skip' || !owner) {
        if (existing) quizMap.set(String(doc.syncOrigin.id), existing.id);
        report.skipped += 1; note('quizzes', doc, owner ? 'skipped' : 'owner-missing'); continue;
      }
      const { ownerEmail, ...rest } = doc;
      const data = { ...rest, ownerId: owner, ownerEmail: ownerEmail || '', updatedAt: new Date() };
      if (action === 'overwrite' && existing) {
        await games.updateOne({ _id: existing._id }, { $set: { ...data, id: existing.id } });
        quizMap.set(String(doc.syncOrigin.id), existing.id); report.updated += 1; note('quizzes', doc, 'updated');
      } else {
        const id = await nextQuizId(games);
        await games.insertOne({ ...data, id, createdAt: new Date() });
        quizMap.set(String(doc.syncOrigin.id), id); report.created += 1; note('quizzes', doc, 'created');
      }
    }
    const mapQuiz = (qid) => (quizMap.has(String(qid)) ? quizMap.get(String(qid)) : qid);

    const history = await getGameHistoryCollection();
    for (const doc of pkg.gameHistory || []) {
      const existing = await findExisting('gameHistory', doc);
      const action = actionOf('gameHistory', doc, existing);
      const owner = await resolveOwner(doc);
      if (action === 'skip' || !owner) { report.skipped += 1; note('gameHistory', doc, owner ? 'skipped' : 'owner-missing'); continue; }
      const { ownerEmail, ...rest } = doc;
      const data = { ...rest, ownerId: owner, quizId: mapQuiz(doc.quizId), finishedAt: doc.finishedAt ? new Date(doc.finishedAt) : new Date(), status: 'finished' };
      if (data.startedAt) data.startedAt = new Date(data.startedAt);
      if (action === 'overwrite' && existing) { await history.updateOne({ _id: existing._id }, { $set: data }); report.updated += 1; note('gameHistory', doc, 'updated'); }
      else { await history.insertOne(data); report.created += 1; note('gameHistory', doc, 'created'); }
    }

    const homeworks = await getHomeworksCollection();
    const attemptsCol = await getHomeworkAttemptsCollection();
    for (const doc of pkg.homeworks || []) {
      const existing = await findExisting('homeworks', doc);
      const action = actionOf('homeworks', doc, existing);
      const owner = await resolveOwner(doc);
      if (action === 'skip' || !owner) { report.skipped += 1; note('homeworks', doc, owner ? 'skipped' : 'owner-missing'); continue; }
      const { ownerEmail, attempts = [], ...rest } = doc;
      const data = { ...rest, ownerId: owner, quizId: mapQuiz(doc.quizId) };
      let code;
      if (action === 'overwrite' && existing) {
        code = existing.code;
        await homeworks.updateOne({ _id: existing._id }, { $set: { ...data, code } });
        await attemptsCol.deleteMany({ code });
        report.updated += 1; note('homeworks', doc, 'updated');
      } else {
        // Se conserva el código si está libre; si no, se genera otro.
        code = doc.code;
        if (await homeworks.findOne({ code })) { do { code = randomCode(); } while (await homeworks.findOne({ code })); }
        await homeworks.insertOne({ ...data, code });
        report.created += 1; note('homeworks', doc, 'created');
      }
      for (const a of attempts) await attemptsCol.insertOne({ ...a, code });
    }
    return report;
  }

  return { exportPackage, previewPackage, applyPackage, SCHEMA };
};
module.exports.obfuscateCsv = obfuscateCsv;
module.exports.createNameMap = createNameMap;
