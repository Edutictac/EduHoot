const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ObjectId } = require('mongodb');
const createSyncService = require('../../server/services/sync');
const { obfuscateCsv, createNameMap } = createSyncService;

// Colección simulada: admite igualdad, $in, $ne, claves con punto, sort/limit/next.
function fakeCol(initial = []) {
  const docs = initial.map((d) => ({ _id: new ObjectId(), ...d }));
  const get = (d, path) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), d);
  const ok = (v, f) => {
    if (f && typeof f === 'object' && !(f instanceof ObjectId)) {
      if ('$in' in f) return f.$in.some((x) => String(x) === String(v));
      if ('$ne' in f) return String(v) !== String(f.$ne);
    }
    return String(v) === String(f);
  };
  const match = (d, filter) => Object.keys(filter).every((k) => ok(get(d, k), filter[k]));
  return {
    docs,
    async insertOne(doc) { docs.push({ _id: new ObjectId(), ...doc }); },
    async updateOne(filter, upd) { const d = docs.find((x) => match(x, filter)); if (d) Object.assign(d, upd.$set); },
    async deleteMany(filter) { for (let i = docs.length - 1; i >= 0; i -= 1) if (match(docs[i], filter)) docs.splice(i, 1); },
    async findOne(filter) { return docs.find((d) => match(d, filter)) || null; },
    async countDocuments(filter) { return docs.filter((d) => match(d, filter)).length; },
    find(filter = {}) {
      let list = docs.filter((d) => match(d, filter));
      const chain = {
        sort(s) { const [k, dir] = Object.entries(s)[0]; list = [...list].sort((a, b) => (a[k] - b[k]) * dir); return chain; },
        limit(n) { list = list.slice(0, n); return chain; },
        async next() { return list[0] || null; },
        async toArray() { return list.map((d) => ({ ...d })); }
      };
      return chain;
    }
  };
}

const CSV = 'RESUMEN;;;;;Jugador\nx;1;2;3;4;Ana García\n"detalle";;;;;Ana García\n';

function envs() {
  const src = { users: fakeCol([{ email: 'prof@x.es' }]) };
  const uid = String(src.users.docs[0]._id);
  src.games = fakeCol([{ id: 7, name: 'Mates', ownerId: uid, ownerEmail: 'prof@x.es', questions: [{ q: 1 }] }]);
  src.hist = fakeCol([{ ownerId: uid, quizId: 7, quizName: 'Mates', status: 'finished', finishedAt: new Date(), csv: CSV, icons: { 'Ana García': '🐱' } }]);
  src.hw = fakeCol([{ code: 'ABCD2345', ownerId: uid, quizId: 7, title: 'Deber', questions: [{ q: 1 }] }]);
  src.att = fakeCol([{ code: 'ABCD2345', studentKey: 'ana garcía', name: 'Ana García', recoveryHash: 'aa', finished: true }]);
  const dst = { users: fakeCol([{ email: 'prof@x.es' }]), games: fakeCol([{ id: 3, name: 'Otro' }]), hist: fakeCol(), hw: fakeCol(), att: fakeCol() };
  const mk = (e, source) => createSyncService({
    getUsersCollection: async () => e.users, getGamesCollection: async () => e.games, getGameHistoryCollection: async () => e.hist,
    getHomeworksCollection: async () => e.hw, getHomeworkAttemptsCollection: async () => e.att, source
  });
  return { src, dst, from: mk(src, 'prod'), to: mk(dst, 'stage') };
}

test('obfuscateCsv sustituye solo celdas que son un nombre y mantiene el formato', () => {
  const alias = createNameMap();
  const out = obfuscateCsv(CSV, new Set(['Ana García']), alias);
  assert.ok(!out.includes('Ana García'));
  assert.ok(out.includes('Alumno 01'));
  assert.ok(out.includes('RESUMEN'));
});

test('exportar ofusca nombres, remapea y arrastra el cuestionario de una partida', async () => {
  const { from } = envs();
  const pkg = await from.exportPackage({ gameHistory: [], homeworks: ['ABCD2345'] });
  assert.equal(pkg.quizzes.length, 1);
  assert.equal(pkg.quizzes[0].ownerEmail, 'prof@x.es');
  assert.equal(pkg.homeworks[0].attempts[0].name, 'Alumno 01');
  assert.notEqual(pkg.homeworks[0].attempts[0].recoveryHash, 'aa');
  assert.equal(pkg.obfuscated, true);
});

test('exportar sin ofuscar conserva los nombres', async () => {
  const { from, src } = envs();
  const id = String(src.hist.docs[0]._id);
  const pkg = await from.exportPackage({ gameHistory: [id] }, { obfuscate: false });
  assert.ok(pkg.gameHistory[0].csv.includes('Ana García'));
});

test('importar crea con id nuevo, remapea quizId y empareja el propietario por email', async () => {
  const { from, to, dst, src } = envs();
  const pkg = await from.exportPackage({ gameHistory: [String(src.hist.docs[0]._id)], homeworks: ['ABCD2345'] });
  const rep = await to.applyPackage(pkg);
  assert.equal(rep.created, 3);
  const quiz = dst.games.docs.find((g) => g.name === 'Mates');
  assert.equal(quiz.id, 4);
  assert.equal(dst.hist.docs[0].quizId, 4);
  assert.equal(dst.hw.docs[0].quizId, 4);
  assert.equal(quiz.ownerId, String(dst.users.docs[0]._id));
  assert.equal(dst.att.docs[0].name, 'Alumno 01');
  assert.ok(!dst.hist.docs[0].csv.includes('Ana García'));
});

test('reimportar es idempotente: por defecto omite lo que ya existe', async () => {
  const { from, to, dst } = envs();
  const pkg = await from.exportPackage({ homeworks: ['ABCD2345'] });
  await to.applyPackage(pkg);
  const before = dst.games.docs.length;
  const prev = await to.previewPackage(pkg);
  assert.ok(prev.items.every((i) => i.status === 'exists' && i.defaultAction === 'skip'));
  const rep = await to.applyPackage(pkg);
  assert.equal(rep.created, 0);
  assert.equal(dst.games.docs.length, before);
});

test('sobrescribir actualiza sin duplicar y conserva los intentos de destino; copiar crea otro', async () => {
  const { from, to, dst, src } = envs();
  const pkg = await from.exportPackage({ homeworks: ['ABCD2345'] });
  await to.applyPackage(pkg);
  src.games.docs[0].name = 'Mates v2';
  const pkg2 = await from.exportPackage({ homeworks: ['ABCD2345'] });
  const acts = {};
  pkg2.quizzes.forEach((q) => { acts[`quizzes|${q.syncOrigin.source}:${q.syncOrigin.id}`] = 'overwrite'; });
  pkg2.homeworks.forEach((h) => { acts[`homeworks|${h.syncOrigin.source}:${h.syncOrigin.id}`] = 'overwrite'; });
  const rep = await to.applyPackage(pkg2, acts);
  assert.equal(rep.updated, 2);
  assert.equal(dst.games.docs.filter((g) => g.name === 'Mates v2').length, 1);
  assert.equal(dst.att.docs.length, 1);
  const copy = {};
  pkg2.homeworks.forEach((h) => { copy[`homeworks|${h.syncOrigin.source}:${h.syncOrigin.id}`] = 'copy'; });
  await to.applyPackage(pkg2, copy);
  assert.equal(dst.hw.docs.length, 2);
  assert.notEqual(dst.hw.docs[0].code, dst.hw.docs[1].code);
});

test('propietario sin cuenta en destino: se asigna al admin o se omite', async () => {
  const { from, to, dst } = envs();
  dst.users.docs[0].email = 'otro@x.es';
  const pkg = await from.exportPackage({ homeworks: ['ABCD2345'] });
  let rep = await to.applyPackage(pkg, {}, { ownerFallback: 'skip' });
  assert.equal(rep.created, 0);
  assert.ok(rep.items.every((i) => i.result === 'owner-missing'));
  rep = await to.applyPackage(pkg, {}, { ownerFallback: 'admin', adminUserId: 'admin1' });
  assert.equal(rep.created, 2);
  assert.equal(dst.hw.docs[0].ownerId, 'admin1');
});

test('un paquete de otra versión o mal formado se rechaza', async () => {
  const { to } = envs();
  assert.equal((await to.previewPackage({ schema: 99 })).error, 'bad-schema');
  assert.equal((await to.applyPackage(null)).error, 'bad-package');
});

test('las partidas en curso no se exportan', async () => {
  const { from, src } = envs();
  src.hist.docs[0].status = 'running';
  const pkg = await from.exportPackage({ gameHistory: [String(src.hist.docs[0]._id)] });
  assert.equal(pkg.gameHistory.length, 0);
});

test('un elemento creado a mano en destino se reconoce por nombre y propietario', async () => {
  const { from, to, dst } = envs();
  dst.games.docs.push({ _id: new ObjectId(), id: 9, name: 'Mates', ownerId: String(dst.users.docs[0]._id) });
  const pkg = await from.exportPackage({ homeworks: ['ABCD2345'] });
  const prev = await to.previewPackage(pkg);
  assert.equal(prev.items.find((i) => i.kind === 'quizzes').status, 'exists');
  await to.applyPackage(pkg, {});
  assert.equal(dst.games.docs.filter((g) => g.name === 'Mates').length, 1);
});

function withImages(extra = {}) {
  const e = envs();
  e.src.games.docs[0].questions = [{ q: 1, image: '/uploads/quiz-images/abc123.png', video: '/uploads/other.mp4' }];
  e.src.hw.docs[0].questions = [{ q: 1, image: '/uploads/quiz-images/abc123.png' }];
  const written = {};
  const mk = (env, source, over = {}) => createSyncService({
    getUsersCollection: async () => env.users, getGamesCollection: async () => env.games, getGameHistoryCollection: async () => env.hist,
    getHomeworksCollection: async () => env.hw, getHomeworkAttemptsCollection: async () => env.att, source,
    readImage: async (n) => (n === 'abc123.png' ? Buffer.from('PNGDATA') : null),
    writeImage: async (n, b) => { if (written[n]) return false; written[n] = b; return true; }, ...over
  });
  return { ...e, written, from: mk(e.src, 'prod'), to: mk(e.dst, 'stage') };
}

test('imágenes por referencia: las rutas /uploads pasan a URL completa del origen, también en deberes', async () => {
  const { from } = withImages();
  const pkg = await from.exportPackage({ homeworks: ['ABCD2345'] }, { images: 'reference', baseUrl: 'https://eduhoot.example' });
  assert.equal(pkg.quizzes[0].questions[0].image, 'https://eduhoot.example/uploads/quiz-images/abc123.png');
  assert.equal(pkg.quizzes[0].questions[0].video, 'https://eduhoot.example/uploads/other.mp4');
  assert.equal(pkg.homeworks[0].questions[0].image, 'https://eduhoot.example/uploads/quiz-images/abc123.png');
  assert.deepEqual(pkg.images, {});
});

test('imágenes incluidas: van en base64, se escriben una vez y la ruta relativa se conserva', async () => {
  const { from, to, written } = withImages();
  const pkg = await from.exportPackage({ homeworks: ['ABCD2345'] }, { images: 'bundle', baseUrl: 'https://eduhoot.example' });
  assert.equal(pkg.quizzes[0].questions[0].image, '/uploads/quiz-images/abc123.png');
  assert.equal(pkg.quizzes[0].questions[0].video, 'https://eduhoot.example/uploads/other.mp4');
  assert.equal(Buffer.from(pkg.images['abc123.png'], 'base64').toString(), 'PNGDATA');
  const rep = await to.applyPackage(pkg);
  assert.equal(rep.imagesWritten, 1);
  assert.equal(written['abc123.png'].toString(), 'PNGDATA');
  assert.equal((await to.applyPackage(pkg, {})).imagesWritten, 0);
});

test('imagen que no se encuentra al incluir: queda como URL completa y se avisa', async () => {
  const { from, src } = withImages();
  src.games.docs[0].questions[0].image = '/uploads/quiz-images/falta.png';
  const pkg = await from.exportPackage({ homeworks: ['ABCD2345'] }, { images: 'bundle', baseUrl: 'https://eduhoot.example' });
  assert.equal(pkg.quizzes[0].questions[0].image, 'https://eduhoot.example/uploads/quiz-images/falta.png');
  assert.deepEqual(pkg.imagesMissing, ['falta.png']);
});

test('al importar se ignoran nombres de imagen con rutas o sin base64', async () => {
  const { to, written } = withImages();
  const rep = await to.applyPackage({ schema: 1, images: { '../x.png': 'QQ==', 'ok.png': 5, 'bien.png': 'QQ==' } });
  assert.equal(rep.imagesWritten, 1);
  assert.deepEqual(Object.keys(written), ['bien.png']);
});

test('si un cuestionario se omite sin equivalente en destino, lo que depende de él no se importa', async () => {
  const { from, to, dst } = envs();
  const pkg = await from.exportPackage({ homeworks: ['ABCD2345'] });
  const acts = {};
  pkg.quizzes.forEach((q) => { acts[`quizzes|${q.syncOrigin.source}:${q.syncOrigin.id}`] = 'skip'; });
  const rep = await to.applyPackage(pkg, acts);
  assert.equal(rep.created, 0);
  assert.equal(dst.hw.docs.length, 0);
  assert.ok(rep.items.some((i) => i.kind === 'homeworks' && i.result === 'quiz-missing'));
});

test('si el cuestionario omitido ya existe en destino, el deber se importa apuntando a él', async () => {
  const { from, to, dst } = envs();
  dst.games.docs.push({ _id: new ObjectId(), id: 9, name: 'Mates', ownerId: String(dst.users.docs[0]._id) });
  const pkg = await from.exportPackage({ homeworks: ['ABCD2345'] });
  const rep = await to.applyPackage(pkg, {}); // el cuestionario existe: se omite y se mapea al existente
  assert.equal(rep.created, 1);
  assert.equal(dst.hw.docs[0].quizId, 9);
});

test('el nombre del entorno distingue dev, stage y prod', () => {
  assert.equal(createSyncService.envNameOf('development'), 'dev');
  assert.equal(createSyncService.envNameOf('staging'), 'stage');
  assert.equal(createSyncService.envNameOf('production'), 'prod');
  assert.equal(createSyncService.envNameOf(undefined), 'prod');
});

test('al sobrescribir un cuestionario las fechas vuelven a Date y no se toca su createdAt', async () => {
  const { from, to, dst, src } = envs();
  src.games.docs[0].createdAt = new Date('2026-11-01T10:00:00Z');
  src.games.docs[0].updatedAt = new Date('2026-12-01T10:00:00Z');
  const pkg = JSON.parse(JSON.stringify(await from.exportPackage({ homeworks: ['ABCD2345'] }))); // como viaja por JSON
  assert.equal(typeof pkg.quizzes[0].createdAt, 'string');
  await to.applyPackage(pkg);
  const created = dst.games.docs.find((g) => g.name === 'Mates');
  assert.ok(created.createdAt instanceof Date && created.updatedAt instanceof Date);
  const originalCreated = created.createdAt;
  const acts = { [`quizzes|prod:7`]: 'overwrite' };
  await to.applyPackage(pkg, acts);
  const after = dst.games.docs.find((g) => g.name === 'Mates');
  assert.ok(after.updatedAt instanceof Date);
  assert.equal(after.createdAt, originalCreated, 'createdAt del destino intacto');
});

test('partida o deber cuyo cuestionario no viaja: se importa sin enlace en vez de apuntar a otro id', async () => {
  const { from, to, dst, src } = envs();
  const pkg = await from.exportPackage({ homeworks: ['ABCD2345'] });
  pkg.quizzes = []; // el cuestionario ya no existe en el origen
  const prev = await to.previewPackage(pkg);
  assert.ok(prev.items.find((i) => i.kind === 'homeworks').warnings.includes('quiz-not-in-package'));
  const rep = await to.applyPackage(pkg);
  assert.equal(rep.created, 1);
  assert.equal(dst.hw.docs[0].quizId, '');
  assert.equal(rep.items[0].warning, 'quiz-unlinked');
  const hist = await from.exportPackage({ gameHistory: [String(src.hist.docs[0]._id)] });
  hist.quizzes = [];
  await to.applyPackage(hist);
  assert.equal(dst.hist.docs[0].quizId, '');
});

test('sobrescribir un deber con intentos en destino los conserva y avisa; sin intentos, importa los del paquete', async () => {
  const { from, to, dst } = envs();
  const pkg = await from.exportPackage({ homeworks: ['ABCD2345'] });
  await to.applyPackage(pkg);
  dst.att.docs[0].name = 'Alumno real'; // un alumno de verdad ya trabaja en el destino
  const acts = { 'homeworks|prod:ABCD2345': 'overwrite', 'quizzes|prod:7': 'skip' };
  const prev = await to.previewPackage(pkg);
  assert.ok(prev.items.find((i) => i.kind === 'homeworks').warnings.includes('has-attempts'));
  const rep = await to.applyPackage(pkg, acts);
  assert.equal(dst.att.docs.length, 1);
  assert.equal(dst.att.docs[0].name, 'Alumno real');
  assert.ok(rep.items.some((i) => i.kind === 'homeworks' && i.warning === 'attempts-kept'));
  // Sin intentos en destino: se importan los del paquete.
  dst.att.docs.length = 0;
  await to.applyPackage(pkg, acts);
  assert.equal(dst.att.docs.length, 1);
  assert.equal(dst.att.docs[0].name, 'Alumno 01');
});

test('un paquete con syncOrigin mal formado se rechaza antes de escribir nada', async () => {
  const { from, to, dst } = envs();
  const pkg = await from.exportPackage({ homeworks: ['ABCD2345'] });
  delete pkg.quizzes[0].syncOrigin.id;
  assert.equal((await to.applyPackage(pkg)).error, 'bad-package');
  assert.equal(dst.hw.docs.length, 0);
  const ok = await from.exportPackage({ homeworks: ['ABCD2345'] });
  ok.quizzes[0].syncOrigin = { source: 'prod', id: { $ne: '' } };
  assert.equal((await to.previewPackage(ok)).error, 'bad-package');
  assert.equal((await to.applyPackage({ schema: 1, quizzes: [null] })).error, 'bad-package');
  // Un cuestionario sin syncOrigin pero válido se importa sin romper.
  const plain = await from.exportPackage({ homeworks: ['ABCD2345'] });
  delete plain.quizzes[0].syncOrigin;
  assert.ok(!(await to.applyPackage(plain)).error);
});
