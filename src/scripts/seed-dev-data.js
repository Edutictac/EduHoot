#!/usr/bin/env node

const crypto = require('crypto');
const { MongoClient } = require('mongodb');

const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/';
const dbName = process.env.MONGO_DB || 'kahootDB';
const remove = process.argv.includes('--remove') || process.env.REMOVE === '1';
const SEED_KEY_PREFIX = 'eduhoot-seed-demo-';
const USER_SEED_KEY_PREFIX = 'eduhoot-seed-user-';
const HOMEWORK_SEED_KEY_PREFIX = 'eduhoot-seed-homework-';
const GAME_SEED_KEY_PREFIX = 'eduhoot-seed-game-';
const SEED_GAMES_COUNT = 50;
const DEV_USER_PASSWORD = 'exemple1234';

const GLOBAL_OWNER_ID = 'global-anon-owner';
const GLOBAL_OWNER_EMAIL = 'anon@local';

function quizDefaults(devSeedKey, name) {
  return {
    devSeedKey,
    name,
    tags: ['exemple'],
    language: '',
    license: '',
    description: '',
    visibility: 'public',
    allowClone: true,
    playsCount: 0,
    playersCount: 0,
    ownerId: GLOBAL_OWNER_ID,
    ownerEmail: GLOBAL_OWNER_EMAIL,
    ownerNickname: '',
    createdAt: new Date(),
    updatedAt: new Date()
  };
}

function quizQuestion({ question, answers, correct, correctAnswers, type = 'quiz', time = 20, acceptedAnswers, numericAnswer, tolerance }) {
  const base = {
    question,
    answers: answers || ['', '', '', ''],
    correct: correct || 1,
    correctAnswers: correctAnswers || (correct ? [correct] : []),
    type,
    time,
    pointsMultiplier: 1,
    image: '',
    video: ''
  };
  if (type === 'short-answer') {
    base.acceptedAnswers = acceptedAnswers || [];
  }
  if (type === 'numeric') {
    base.numericAnswer = numericAnswer ?? null;
    base.tolerance = tolerance || 0;
  }
  if (type === 'poll') {
    base.correct = 1;
    base.correctAnswers = [];
  }
  return base;
}

const SAMPLE_QUIZZES = [
  {
    ...quizDefaults(`${SEED_KEY_PREFIX}1`, 'Cultura general'),
    questions: [
      quizQuestion({ question: 'Quina és la capital de França?', answers: ['París', 'Roma', 'Berlín', 'Lisboa'], correct: 1, type: 'quiz' }),
      quizQuestion({ question: 'Quants continents hi ha a la Terra?', answers: ['5', '6', '7', '8'], correct: 3, type: 'quiz' }),
      quizQuestion({ question: 'Quin oceà és el més gran?', answers: ['Atlàntic', 'Pacífic', 'Índic', 'Àrtic'], correct: 2, type: 'quiz' }),
      quizQuestion({
        question: 'Quins d\'estos són colors primaris?',
        answers: ['Roig', 'Verd', 'Blau', 'Taronja'],
        type: 'multiple',
        correctAnswers: [1, 3],
        correct: 1
      }),
      quizQuestion({
        question: 'Quins d\'estos són instruments musicals?',
        answers: ['Violí', 'Martell', 'Flauta', 'Clau anglesa'],
        type: 'multiple',
        correctAnswers: [1, 3],
        correct: 1
      })
    ]
  },
  {
    ...quizDefaults(`${SEED_KEY_PREFIX}2`, 'Música bàsica'),
    questions: [
      quizQuestion({ question: 'El piano és un instrument de corda.', answers: ['Veritat', 'Mentida', '', ''], correct: 2, type: 'true-false' }),
      quizQuestion({ question: 'Un pentagrama té 5 línies.', answers: ['Veritat', 'Mentida', '', ''], correct: 1, type: 'true-false' }),
      quizQuestion({ question: 'La guitarra és un instrument de vent.', answers: ['Veritat', 'Mentida', '', ''], correct: 2, type: 'true-false' }),
      quizQuestion({ question: 'Un compàs 4/4 és el més habitual en música popular.', answers: ['Veritat', 'Mentida', '', ''], correct: 1, type: 'true-false' }),
      quizQuestion({ question: 'El silenci també té valor rítmic en una partitura.', answers: ['Veritat', 'Mentida', '', ''], correct: 1, type: 'true-false' })
    ]
  },
  {
    ...quizDefaults(`${SEED_KEY_PREFIX}3`, 'Informàtica bàsica'),
    questions: [
      quizQuestion({ question: 'Quin és l\'acrònim de "Unitat Central de Processament"?', type: 'short-answer', acceptedAnswers: ['CPU'] }),
      quizQuestion({ question: 'Com es diu la memòria que es perd en apagar l\'ordinador?', type: 'short-answer', acceptedAnswers: ['RAM', 'ram'] }),
      quizQuestion({ question: 'Quin llenguatge s\'usa típicament per a donar estil a una pàgina web?', type: 'short-answer', acceptedAnswers: ['CSS', 'css'] }),
      quizQuestion({ question: 'Com es diu el sistema que trasllada noms de domini a adreces IP?', type: 'short-answer', acceptedAnswers: ['DNS', 'dns'] }),
      quizQuestion({ question: 'Quin terme designa un programa maliciós?', type: 'short-answer', acceptedAnswers: ['malware', 'virus'] })
    ]
  },
  {
    ...quizDefaults(`${SEED_KEY_PREFIX}4`, 'Matemàtiques ràpides'),
    questions: [
      quizQuestion({ question: 'Quant és 12 + 7?', type: 'numeric', numericAnswer: 19, tolerance: 0 }),
      quizQuestion({ question: 'Quant és 9 x 6?', type: 'numeric', numericAnswer: 54, tolerance: 0 }),
      quizQuestion({ question: 'Quant és l\'arrel quadrada de 81?', type: 'numeric', numericAnswer: 9, tolerance: 0 }),
      quizQuestion({ question: 'Quant és 100 / 4?', type: 'numeric', numericAnswer: 25, tolerance: 0 }),
      quizQuestion({ question: 'Aproxima el valor de pi (dos decimals).', type: 'numeric', numericAnswer: 3.14, tolerance: 0.05 })
    ]
  },
  {
    ...quizDefaults(`${SEED_KEY_PREFIX}5`, 'Sondeig: hàbits d\'estudi'),
    questions: [
      quizQuestion({ question: 'A quina hora del dia estudies millor?', answers: ['Matí', 'Vesprada', 'Nit', 'Depén del dia'], type: 'poll' }),
      quizQuestion({ question: 'On prefereixes estudiar?', answers: ['A casa', 'A la biblioteca', 'En grup', 'Depén'], type: 'poll' }),
      quizQuestion({ question: 'Quant de temps estudies cada dia, de mitjana?', answers: ['Menys d\'1 hora', '1-2 hores', '2-4 hores', 'Més de 4 hores'], type: 'poll' }),
      quizQuestion({ question: 'Quin recurs uses més per a estudiar?', answers: ['Apunts propis', 'Llibre de text', 'Vídeos', 'Jocs tipus EduHoot'], type: 'poll' }),
      quizQuestion({ question: 'Prefereixes estudiar sol o acompanyat?', answers: ['Sol', 'Acompanyat', 'Depén de la matèria', 'Depén del moment'], type: 'poll' })
    ]
  }
];

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
  return { salt, hash };
}

const SAMPLE_USERS = [
  { devSeedKey: `${USER_SEED_KEY_PREFIX}1`, email: 'admin@exemple.local', nickname: 'Admin de prova', role: 'admin' },
  { devSeedKey: `${USER_SEED_KEY_PREFIX}2`, email: 'docent1@exemple.local', nickname: 'Docent de prova 1', role: 'editor' },
  { devSeedKey: `${USER_SEED_KEY_PREFIX}3`, email: 'docent2@exemple.local', nickname: 'Docent de prova 2', role: 'editor' },
  { devSeedKey: `${USER_SEED_KEY_PREFIX}4`, email: 'docent3@exemple.local', nickname: 'Docent de prova 3', role: 'editor' },
  { devSeedKey: `${USER_SEED_KEY_PREFIX}5`, email: 'docent4@exemple.local', nickname: 'Docent de prova 4', role: 'editor' }
];

async function nextGameId(collection) {
  const doc = await collection.find({}, { projection: { id: 1 } }).sort({ id: -1 }).limit(1).next();
  const maxId = doc && doc.id ? doc.id : 0;
  return maxId + 1;
}

async function seed(collection) {
  let inserted = 0;
  let skipped = 0;
  for (const quiz of SAMPLE_QUIZZES) {
    const existing = await collection.findOne({ devSeedKey: quiz.devSeedKey });
    if (existing) {
      console.log(`[seed-dev-data] "${quiz.name}" ja existix, s'omet.`);
      skipped += 1;
      continue;
    }
    const id = await nextGameId(collection);
    await collection.insertOne({ id, ...quiz });
    console.log(`[seed-dev-data] Inserit "${quiz.name}" (id=${id}).`);
    inserted += 1;
  }
  console.log(`[seed-dev-data] Sembrats: ${inserted}. Ja existien: ${skipped}.`);
}

async function removeSeed(collection) {
  const result = await collection.deleteMany({
    devSeedKey: { $regex: new RegExp(`^${SEED_KEY_PREFIX}`) }
  });
  console.log(`[seed-dev-data] Eliminats: ${result.deletedCount}.`);
}

async function seedUsers(collection) {
  let inserted = 0;
  let skipped = 0;
  for (const user of SAMPLE_USERS) {
    const existing = await collection.findOne({ devSeedKey: user.devSeedKey });
    if (existing) {
      console.log(`[seed-dev-data] usuari "${user.email}" ja existix, s'omet.`);
      skipped += 1;
      continue;
    }
    const { salt, hash } = hashPassword(DEV_USER_PASSWORD);
    await collection.insertOne({
      devSeedKey: user.devSeedKey,
      email: user.email,
      passwordSalt: salt,
      passwordHash: hash,
      role: user.role,
      nickname: user.nickname,
      createdAt: new Date()
    });
    console.log(`[seed-dev-data] Inserit usuari "${user.email}" (rol ${user.role}).`);
    inserted += 1;
  }
  console.log(`[seed-dev-data] Usuaris sembrats: ${inserted}. Ja existien: ${skipped}.`);
}

async function removeSeedUsers(collection) {
  const result = await collection.deleteMany({
    devSeedKey: { $regex: new RegExp(`^${USER_SEED_KEY_PREFIX}`) }
  });
  console.log(`[seed-dev-data] Usuaris eliminats: ${result.deletedCount}.`);
}

// Deures de prova: 10 amb terminis diferents (oberts, tancat a mà i vençuts) i intents i puntuacions variats.
// Es creen amb el mateix servei que el servidor (createHomework, que accepta una data «ara» per a poder crear-ne de vençuts).
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const SAMPLE_HOMEWORK = [
  { title: 'Obert: tanca en 1 hora', offset: HOUR, attempts: 1 },
  { title: 'Obert: tanca demà (3 intents, mitjana)', offset: DAY, attempts: 3, scoring: 'average' },
  { title: 'Obert: tanca en 3 dies (intents il·limitats)', offset: 3 * DAY, attempts: 0 },
  { title: 'Obert: tanca en 1 setmana (2 intents, el primer)', offset: 7 * DAY, attempts: 2, scoring: 'first' },
  { title: 'Obert: tanca en 4 setmanes', offset: 28 * DAY, attempts: 1 },
  { title: 'Tancat a mà amb termini vigent (2 intents, l\'últim)', offset: 5 * DAY, attempts: 2, scoring: 'last', closed: true },
  { title: 'Vençut: fa 1 hora', offset: -HOUR, attempts: 1 },
  { title: 'Vençut: ahir (3 intents, mitjana)', offset: -DAY, attempts: 3, scoring: 'average' },
  { title: 'Vençut: fa 1 setmana', offset: -7 * DAY, attempts: 1 },
  { title: 'Vençut: fa 4 setmanes (intents il·limitats)', offset: -28 * DAY, attempts: 0 }
];

function homeworkService(db) {
  const { cleanImportedText } = require('../server/services/quizNormalize');
  const { buildQuestions } = require('../server/sockets/gameHelpers')({ io: null, games: {}, players: {}, cleanImportedText });
  return require('../server/services/homework')({
    getHomeworksCollection: async () => db.collection('homeworks'),
    getHomeworkAttemptsCollection: async () => db.collection('homeworkAttempts'),
    buildQuestions
  });
}

async function seedHomework(db) {
  const collection = db.collection('homeworks');
  const owner = await db.collection('users').findOne({ email: process.env.SEED_HOMEWORK_OWNER || 'admin@exemple.local' });
  const quizzes = await db.collection('kahootGames').find({ devSeedKey: { $regex: new RegExp(`^${SEED_KEY_PREFIX}`) } }).sort({ id: 1 }).toArray();
  if (!owner || !quizzes.length) {
    console.log('[seed-dev-data] Deures: falta el docent o els quizzes de prova; s\'omet.');
    return;
  }
  const service = homeworkService(db);
  let inserted = 0;
  for (let i = 0; i < SAMPLE_HOMEWORK.length; i += 1) {
    const spec = SAMPLE_HOMEWORK[i];
    const devSeedKey = `${HOMEWORK_SEED_KEY_PREFIX}${i + 1}`;
    if (await collection.findOne({ devSeedKey })) {
      console.log(`[seed-dev-data] deure "${spec.title}" ja existix, s'omet.`);
      continue;
    }
    const now = Date.now();
    const deadline = now + spec.offset;
    // Els vençuts es creen «en el passat»: el servei exigix un termini posterior a la data de creació.
    const createdAt = spec.offset < 0 ? deadline - 3 * DAY : now;
    const options = { randomAnswers: true, showCorrectAnswers: true };
    if (spec.scoring) options.attemptScoring = spec.scoring;
    const { homework, error } = await service.createHomework({
      ownerId: String(owner._id), ownerNickname: owner.nickname || '', quiz: quizzes[i % quizzes.length],
      title: spec.title, deadline, maxAttempts: spec.attempts, options
    }, createdAt);
    if (error) throw new Error(`deure "${spec.title}": ${error}`);
    await collection.updateOne({ code: homework.code }, { $set: { devSeedKey, ...(spec.closed ? { status: 'closed' } : {}) } });
    console.log(`[seed-dev-data] Inserit deure "${spec.title}" (codi ${homework.code}).`);
    inserted += 1;
  }
  console.log(`[seed-dev-data] Deures sembrats: ${inserted}.`);
}

// Alumnat simulat: entre 5 i 15 alumnes per deure, amb intents acabats, un en curs o sense començar, i encerts variats.
// Determinista (el mateix deure dona sempre el mateix alumnat) i idempotent: no en torna a afegir si ja n'hi ha.
function seededRandom(seed) {
  let t = seed >>> 0;
  return function next() {
    t = (t + 0x6D2B79F5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const STUDENT_ICONS = ['🦊', '🐼', '🐸', '🦁', '🐯', '🐙', '🦄', '🐧', '🐢', '🦉', '🐬', '🦋', '🐝', '🐳', '🦖'];

function studentNames() {
  const fs = require('fs');
  const file = require('path').join(__dirname, '..', 'server', 'data', 'random-names-va.txt');
  try {
    return fs.readFileSync(file, 'utf8').split('\n').map((n) => n.trim()).filter(Boolean);
  } catch (err) {
    return ['Alumne'];
  }
}

function simulatedAttempt({ hw, student, attemptNo, rand, state, skill, internals, now }) {
  const total = hw.totalQuestions;
  const answered = state === 'finished' ? total : (state === 'in-progress' ? 1 + Math.floor(rand() * Math.max(1, total - 1)) : 0);
  const startedAt = Math.min(now, hw.createdAt + Math.floor(rand() * Math.max(1, Math.min(hw.deadline, now) - hw.createdAt)));
  const gameData = { score: 0, answer: 0, correctCount: 0, wrongCount: 0, streak: 0, bestStreak: 0, answerHistory: [] };
  for (let q = 1; q <= answered; q += 1) {
    const correct = rand() < Math.min(0.97, skill + (attemptNo - 1) * 0.08);
    gameData.answerHistory.push({ questionNumber: q, submission: null, isCorrect: correct, scoreRatio: correct ? 1 : 0, answeredAt: startedAt + q * 15000, elapsedMs: 3000 + Math.floor(rand() * 15000) });
    if (correct) { gameData.correctCount += 1; gameData.score += 500 + Math.floor(rand() * 500); } else gameData.wrongCount += 1;
  }
  if (state !== 'not-started') {
    gameData.sp = { index: answered, startedAt: 0, answered: true, finished: state === 'finished', answeredCount: answered, hand: false };
  }
  return {
    code: hw.code, studentKey: internals.studentKeyOf(student.name), name: student.name, icon: student.icon, attemptNo,
    recoveryHash: internals.hashRecovery('SEMILLA1'), gameData, finished: state === 'finished',
    ...(state === 'finished' ? { finishedAt: startedAt + answered * 15000 } : {}),
    version: 0, startedAt, updatedAt: startedAt + answered * 15000, devSeed: true
  };
}

async function seedHomeworkStudents(db) {
  const homeworks = db.collection('homeworks');
  const attempts = db.collection('homeworkAttempts');
  const internals = homeworkService(db)._internals;
  const names = studentNames();
  const list = await homeworks.find({ devSeedKey: { $regex: new RegExp(`^${HOMEWORK_SEED_KEY_PREFIX}`) } }).sort({ devSeedKey: 1 }).toArray();
  const now = Date.now();
  let total = 0;
  for (let i = 0; i < list.length; i += 1) {
    const hw = list[i];
    if (await attempts.countDocuments({ code: hw.code, devSeed: true })) continue;
    const rand = seededRandom(1000 + i * 7919);
    const count = 5 + Math.floor(rand() * 11);
    const pool = names.slice().sort(() => rand() - 0.5).slice(0, count);
    const docs = [];
    pool.forEach((name, n) => {
      const student = { name: names.length > 1 ? name : `${name} ${n + 1}`, icon: STUDENT_ICONS[Math.floor(rand() * STUDENT_ICONS.length)] };
      const skill = 0.35 + rand() * 0.6;
      const maxByHw = hw.maxAttempts === 0 ? 3 : hw.maxAttempts;
      const howMany = maxByHw === 1 ? 1 : 1 + Math.floor(rand() * rand() * maxByHw * 1.5) % maxByHw;
      for (let a = 1; a <= howMany; a += 1) {
        const last = a === howMany;
        const roll = rand();
        const state = last && roll < 0.12 ? 'not-started' : (last && roll < 0.3 ? 'in-progress' : 'finished');
        docs.push(simulatedAttempt({ hw, student, attemptNo: a, rand, state, skill, internals, now }));
      }
    });
    await attempts.insertMany(docs);
    total += pool.length;
    console.log(`[seed-dev-data] deure "${hw.title}": ${pool.length} alumnes simulats (${docs.length} intents).`);
  }
  console.log(`[seed-dev-data] Alumnes simulats afegits: ${total}.`);
}

// Partides acabades de prova (historial de «Mis partidas»): 50, amb entre 5 i 15 alumnes cada una, de modes i dates diferents
// (fins a 85 dies enrere, dins dels 90 de retenció), per a provar el paginador. Amb informe CSV perquè el detall funcione.
function csvField(value) {
  const text = String(value === undefined || value === null ? '' : value);
  return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function simulatedGame({ quiz, index, owner, names, rand, now }) {
  const questions = quiz.questions || [];
  const total = questions.length;
  const count = 5 + Math.floor(rand() * 11);
  const pool = names.slice().sort(() => rand() - 0.5).slice(0, count);
  const pin = String(10000 + Math.floor(rand() * 89999));
  const finishedAt = new Date(now - Math.floor((index + rand()) * (85 * DAY / SEED_GAMES_COUNT)));
  const icons = {};
  const players = pool.map((rawName, n) => {
    const name = names.length > 1 ? rawName : `${rawName} ${n + 1}`;
    const icon = STUDENT_ICONS[Math.floor(rand() * STUDENT_ICONS.length)];
    icons[name] = icon;
    const skill = 0.3 + rand() * 0.65;
    const answers = questions.map(() => (rand() < 0.06 ? 'sin responder' : (rand() < skill ? 'correcta' : 'incorrecta')));
    const correct = answers.filter((r) => r === 'correcta').length;
    return { name, answers, correct, wrong: answers.filter((r) => r === 'incorrecta').length, unanswered: answers.filter((r) => r === 'sin responder').length, score: correct * (600 + Math.floor(rand() * 400)) };
  }).sort((a, b) => b.score - a.score);
  const head = [pin, quiz.id, quiz.name, total];
  const summary = players.map((p, i) => [...head, i + 1, p.name, p.score, p.correct, p.wrong, p.unanswered].map(csvField).join(';'));
  const detail = [];
  players.forEach((p, i) => questions.forEach((q, qi) => {
    detail.push([...head, i + 1, p.name, p.score, p.correct, p.wrong, p.unanswered, qi + 1, q.type || 'quiz', q.question || '', q.time || 20, '', '', p.answers[qi], 3000 + Math.floor(rand() * 15000)].map(csvField).join(';'));
  }));
  const csv = ['RESUMEN FINAL', 'pin;quizId;quizNombre;preguntasTotales;posicion;alumno;puntuacionFinal;aciertos;fallos;sinResponder', ...summary, '',
    'pin;quizId;quizNombre;preguntasTotales;posicion;alumno;puntuacionFinal;aciertos;fallos;sinResponder;preguntaNumero;tipo;enunciado;tiempoLimiteSegundos;respuestaJugador;respuestaCorrecta;resultado;tiempoRespuestaMs', ...detail].join('\n');
  return {
    devSeedKey: `${GAME_SEED_KEY_PREFIX}${index + 1}`, ownerId: String(owner._id), pin, quizId: quiz.id, quizName: quiz.name,
    mode: index % 3 === 0 ? 'selfPaced' : 'live', playersCount: players.length, finishedAt, csv, icons
  };
}

async function seedGames(db) {
  const collection = db.collection('gameHistory');
  const owner = await db.collection('users').findOne({ email: process.env.SEED_GAMES_OWNER || process.env.SEED_HOMEWORK_OWNER || 'admin@exemple.local' });
  const quizzes = await db.collection('kahootGames').find({ devSeedKey: { $regex: new RegExp(`^${SEED_KEY_PREFIX}`) } }).sort({ id: 1 }).toArray();
  if (!owner || !quizzes.length) {
    console.log('[seed-dev-data] Partides: falta el propietari o els quizzes de prova; s\'omet.');
    return;
  }
  const names = studentNames();
  const now = Date.now();
  let inserted = 0;
  for (let i = 0; i < SEED_GAMES_COUNT; i += 1) {
    const devSeedKey = `${GAME_SEED_KEY_PREFIX}${i + 1}`;
    if (await collection.findOne({ devSeedKey })) continue;
    const rand = seededRandom(5000 + i * 104729);
    await collection.insertOne(simulatedGame({ quiz: quizzes[i % quizzes.length], index: i, owner, names, rand, now }));
    inserted += 1;
  }
  console.log(`[seed-dev-data] Partides sembrades: ${inserted} (de ${SEED_GAMES_COUNT}).`);
}

async function removeSeedGames(db) {
  const result = await db.collection('gameHistory').deleteMany({ devSeedKey: { $regex: new RegExp(`^${GAME_SEED_KEY_PREFIX}`) } });
  console.log(`[seed-dev-data] Partides eliminades: ${result.deletedCount}.`);
}

async function removeSeedHomework(db) {
  const found = await db.collection('homeworks').find({ devSeedKey: { $regex: new RegExp(`^${HOMEWORK_SEED_KEY_PREFIX}`) } }, { projection: { code: 1 } }).toArray();
  const codes = found.map((h) => h.code);
  if (codes.length) await db.collection('homeworkAttempts').deleteMany({ code: { $in: codes } });
  const result = await db.collection('homeworks').deleteMany({ devSeedKey: { $regex: new RegExp(`^${HOMEWORK_SEED_KEY_PREFIX}`) } });
  console.log(`[seed-dev-data] Deures eliminats: ${result.deletedCount}.`);
}

function assertDevelopmentEnvironment() {
  if (process.env.NODE_ENV === 'development') return;
  throw new Error(
    "Este script només s'executa amb NODE_ENV=development (ja fixat a docker-compose.yml). " +
    "Insereix qüestionaris públics i un usuari admin amb contrasenya coneguda " +
    "(exemple1234) — mai l'executes contra una base de dades real."
  );
}

async function main() {
  assertDevelopmentEnvironment();
  const client = new MongoClient(mongoUrl, { serverSelectionTimeoutMS: 3000 });
  try {
    await client.connect();
    const db = client.db(dbName);
    const quizzes = db.collection('kahootGames');
    const users = db.collection('users');
    if (remove) {
      await removeSeedHomework(db);
      await removeSeedGames(db);
      await removeSeed(quizzes);
      await removeSeedUsers(users);
    } else {
      await seed(quizzes);
      await seedUsers(users);
      await seedHomework(db);
      await seedHomeworkStudents(db);
      await seedGames(db);
    }
  } finally {
    await client.close();
  }
}

// Salida explícita: els mòduls del servidor que es carreguen per a crear els deures deixen temporitzadors oberts.
main().then(() => process.exit(0)).catch((err) => {
  console.error('[seed-dev-data] Error:', err && err.message ? err.message : err);
  process.exit(1);
});
