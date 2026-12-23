const { MongoClient } = require('mongodb');
// events.js carrega el logger en el primer log: no hi ha dependència circular amb logger -> repositories -> db.
const { logEvent, errFields } = require('../logging/events');

// MongoDB setup (single shared client to avoid legacy OP_QUERY code path)
// Prefer IPv4 loopback to avoid ::1 connection issues on some setups
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/';
const DB_NAME = process.env.MONGO_DB || 'kahootDB';
const GAMES_COLLECTION = 'kahootGames';
const USERS_COLLECTION = 'users';
const SOLO_SCORES_COLLECTION = 'soloScores';
const GAME_HISTORY_COLLECTION = 'gameHistory';
const EPHEMERAL_COLLECTION = 'ephemeralQuizzes';
const RATINGS_COLLECTION = 'quizRatings';
const RATING_VOTES_COLLECTION = 'quizRatingVotes';
const LOGS_COLLECTION = 'appLogs';
const SETTINGS_COLLECTION = 'appSettings';
const HOMEWORK_COLLECTION = 'homeworks';
const HOMEWORK_ATTEMPTS_COLLECTION = 'homeworkAttempts';
const LIVE_GAMES_COLLECTION = 'liveGames';
const DEFAULT_LOGS_CAPPED_SIZE_BYTES = 10 * 1024 * 1024; // 10MB, ajustable des de /admin/logs
const MONGO_MAX_RETRIES = 5;
const MONGO_RETRY_DELAY_MS = 3000;
const MONGO_MAX_POOL_SIZE = parseInt(process.env.MONGO_MAX_POOL_SIZE, 10) || 50;
const mongoClient = new MongoClient(mongoUrl, {
  serverSelectionTimeoutMS: 3000,
  maxPoolSize: MONGO_MAX_POOL_SIZE
});
let db;
let mongoReadyPromise = null;
let indexesReadyPromise = null;
let logsCollectionReady = false;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function connectMongoWithRetry(attempt = 1) {
  try {
    // Connexió encara en curs: el progrés (amb l'URL) només per consola; els errors ja van al logger.
    console.log(`Connecting to MongoDB at ${mongoUrl} (attempt ${attempt})`);
    await mongoClient.connect();
    db = mongoClient.db(DB_NAME);
    await ensureIndexes(db);
    await ensureLogsCollection(db);
    console.log(`Connected to MongoDB at ${mongoUrl}`);
    mongoReadyPromise = null;
    if (attempt > 1) logEvent('mongo-connect', { outcome: 'connected', attempt });
    return db;
  } catch (err) {
    db = null;
    // Mentres queden intents, `mongoReadyPromise` continua apuntant a esta cadena: qualsevol getDb() d'enmig
    // (per exemple, el transport de Mongo del logger en registrar este mateix error) espera a ella en lloc
    // d'obrir una altra connexió en paral·lel. Només es buida en l'últim intent, després del log, perquè la
    // pròxima petició torne a provar-ho.
    logEvent('mongo-connect', { attempt, maxAttempts: MONGO_MAX_RETRIES, ...errFields(err) }, attempt >= MONGO_MAX_RETRIES ? 'error' : 'warn');
    if (attempt >= MONGO_MAX_RETRIES) {
      mongoReadyPromise = null;
      throw err;
    }
    await wait(MONGO_RETRY_DELAY_MS * attempt);
    return connectMongoWithRetry(attempt + 1);
  }
}

async function getDb() {
  if (db) {
    // Idempotent i amb el seu propi flag d'èxit: si el primer intent (a
    // connectMongoWithRetry o ací mateix) va fallar per un tall transitori
    // de connexió, es reintenta en la pròxima crida en lloc de deixar
    // l'app sense la col·lecció capped per sempre.
    await ensureLogsCollection(db);
    return db;
  }
  if (mongoReadyPromise) return mongoReadyPromise;
  mongoReadyPromise = connectMongoWithRetry();
  return mongoReadyPromise;
}

async function ensureIndexes(dbInstance) {
  if (indexesReadyPromise) return indexesReadyPromise;
  const games = dbInstance.collection(GAMES_COLLECTION);
  const users = dbInstance.collection(USERS_COLLECTION);
  const soloScores = dbInstance.collection(SOLO_SCORES_COLLECTION);
  const gameHistory = dbInstance.collection(GAME_HISTORY_COLLECTION);
  const ephemerals = dbInstance.collection(EPHEMERAL_COLLECTION);
  const ratings = dbInstance.collection(RATINGS_COLLECTION);
  const ratingVotes = dbInstance.collection(RATING_VOTES_COLLECTION);
  const homeworks = dbInstance.collection(HOMEWORK_COLLECTION);
  const homeworkAttempts = dbInstance.collection(HOMEWORK_ATTEMPTS_COLLECTION);
  const liveGames = dbInstance.collection(LIVE_GAMES_COLLECTION);
  indexesReadyPromise = Promise.all([
    games.createIndex({ id: 1 }, { unique: true, sparse: true }),
    games.createIndex({ visibility: 1 }),
    games.createIndex({ ownerId: 1 }),
    soloScores.createIndex({ quizId: 1, score: -1, createdAt: 1 }),
    // Registre de partides per usuari: 90 dies de retenció (només es guarda per a usuaris amb compte).
    gameHistory.createIndex({ finishedAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 }),
    gameHistory.createIndex({ ownerId: 1, finishedAt: -1 }),
    // Partidas «Al seu ritme» en curso (W16): sin finishedAt no caducan por la regla de 90 días; si se quedan en curso
    // (servidor reiniciado sin recuperarlas) se borran a los 14 días de su inicio.
    gameHistory.createIndex({ startedAt: 1 }, { expireAfterSeconds: 14 * 24 * 60 * 60, partialFilterExpression: { status: 'running' } }),
    gameHistory.createIndex({ ownerId: 1, status: 1, startedAt: -1 }),
    users.createIndex({ email: 1 }, { unique: true, sparse: true }),
    users.createIndex({ authentikIssuer: 1, authentikId: 1 }, { unique: true, partialFilterExpression: { authentikIssuer: { $type: 'string' }, authentikId: { $type: 'string' } } }),
    users.createIndex({ resetTokenHash: 1 }, { sparse: true }),
    ephemerals.createIndex({ id: 1 }, { unique: true, sparse: true }),
    ephemerals.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
    ratings.createIndex({ quizId: 1 }, { unique: true, sparse: true }),
    ratingVotes.createIndex({ quizId: 1, deviceId: 1 }, { unique: true }),
    // Deures: codi únic (issue #15: la unicitat la garantix l'índex, no una comprovació prèvia).
    homeworks.createIndex({ code: 1 }, { unique: true }),
    homeworks.createIndex({ ownerId: 1, createdAt: -1 }),
    homeworkAttempts.createIndex({ code: 1, studentKey: 1, attemptNo: 1 }, { unique: true }),
    // Partidas «A su ritmo» en curso (W16): una por PIN; red de seguridad: se borran a los 14 días sin guardarse.
    liveGames.createIndex({ pin: 1 }, { unique: true }),
    liveGames.createIndex({ savedAt: 1 }, { expireAfterSeconds: 14 * 24 * 60 * 60 })
  ]).catch((err) => {
    logEvent('mongo-indexes', errFields(err), 'error');
    indexesReadyPromise = null;
  });
  return indexesReadyPromise;
}

// appLogs es capped: cal crear-la explícitament amb 'capped: true',
// `collection(name)` no ho fa sol. La mida es pot reconfigurar en calent
// des de /admin/logs (collMod amb cappedSize), este arrencada només la
// crea si encara no existix.
// Índex per data per al visor de /admin/logs (més recents primer, amb `_id` per a desempatar i paginar):
// sense ell, cada consulta llig i ordena tota la col·lecció. Amb el límit de 10 MB no cal, però deixa el visor
// preparat si es puja. Es crea ací, i no en ensureIndexes (que s'executa abans), perquè `createIndex` sobre una
// col·lecció que no existix la crearia normal i no capped. Si falla, el visor funciona igual (sense índex): no
// bloqueja la col·lecció ni es reintenta a cada getDb().
async function ensureLogsIndexes(dbInstance) {
  try {
    await dbInstance.collection(LOGS_COLLECTION).createIndex({ createdAt: -1, _id: -1 }, { name: 'createdAt_desc' });
  } catch (err) {
    // Només per consola, com la resta d'errors de la col·lecció de logs (vore més avall).
    console.error('ensureLogsIndexes error', err);
  }
}

async function ensureLogsCollection(dbInstance) {
  if (logsCollectionReady) return;
  try {
    const existing = await dbInstance.listCollections({ name: LOGS_COLLECTION }).toArray();
    if (existing.length) {
      await ensureLogsIndexes(dbInstance);
      logsCollectionReady = true;
      return;
    }
    let sizeBytes = DEFAULT_LOGS_CAPPED_SIZE_BYTES;
    try {
      const settingsDoc = await dbInstance.collection(SETTINGS_COLLECTION).findOne({ _id: 'logging' });
      if (settingsDoc && Number(settingsDoc.cappedSizeBytes) > 0) {
        sizeBytes = Number(settingsDoc.cappedSizeBytes);
      }
    } catch (err) {
      // Errors de la mateixa col·lecció de logs: només per consola. Passar-los pel logger tornaria a cridar
      // ensureLogsCollection (transport de Mongo -> getDb) i faria un bucle.
      console.error('ensureLogsCollection: no s\'ha pogut llegir appSettings, s\'usa la mida per defecte', err);
    }
    await dbInstance.createCollection(LOGS_COLLECTION, { capped: true, size: sizeBytes });
    await ensureLogsIndexes(dbInstance);
    logsCollectionReady = true;
  } catch (err) {
    // NamespaceExists (race entre processos) no és un error real; en
    // qualsevol altre cas (p. ex. un tall de connexió transitori) es deixa
    // `logsCollectionReady` a false perquè la pròxima crida a getDb() ho
    // reintente, en lloc de deixar la col·lecció capped sense crear per
    // sempre.
    if (err && err.codeName === 'NamespaceExists') {
      await ensureLogsIndexes(dbInstance);
      logsCollectionReady = true;
    } else {
      console.error('ensureLogsCollection error (només per consola: vore més amunt)', err);
    }
  }
}

module.exports = {
  mongoClient,
  getDb,
  GAMES_COLLECTION,
  USERS_COLLECTION,
  SOLO_SCORES_COLLECTION,
  GAME_HISTORY_COLLECTION,
  EPHEMERAL_COLLECTION,
  RATINGS_COLLECTION,
  RATING_VOTES_COLLECTION,
  LOGS_COLLECTION,
  SETTINGS_COLLECTION,
  HOMEWORK_COLLECTION,
  HOMEWORK_ATTEMPTS_COLLECTION,
  LIVE_GAMES_COLLECTION,
  DEFAULT_LOGS_CAPPED_SIZE_BYTES
};
