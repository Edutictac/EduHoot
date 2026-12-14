// Registre de partides per usuari. Es guarda l'informe de cada partida acabada només quan la crea un usuari
// amb compte (les partides anònimes no es guarden). Retenció: 90 dies (índex TTL a data/db.js).
const { ObjectId } = require('mongodb');
const { parseReportResults } = require('./reportResults');
const { buildReportFileName } = require('./reportFileName');

const RETENTION_DAYS = 90;
const LIST_LIMIT = 200;

module.exports = function createGameHistoryService({ getGameHistoryCollection, getUsersCollection }) {
  // ownerId null = cualquier propietario (solo lo usa la administración); si no, el filtro es el del dueño.
  const ownerFilter = (ownerId) => (ownerId === null ? {} : { ownerId: String(ownerId) });

  // Partida «Al seu ritme» en curs (W16): es registra en llançar-la i s'actualitza amb l'avanç; en acabar,
  // recordFinishedGame la completa. `progress` = { players, finished, total } per al llistat.
  async function recordRunningGame({ game, players }) {
    const ownerId = game && game.gameData && game.gameData.ownerUserId;
    if (!ownerId || game.gameData.historyDeleted) return false; // borrada desde «Partidas»: no se recrea
    const collection = await getGameHistoryCollection();
    // Solo el primer registro crea el documento: si el docente lo borra desde «Partidas», los avances
    // posteriores no lo recrean.
    // El id y la hora de inicio solo se fijan en la partida cuando el upsert ha terminado bien: si falla
    // (error transitorio de Mongo), el siguiente intento sigue siendo «el primero» y crea el documento.
    const firstRecord = !game.gameData.historyId;
    const historyId = firstRecord ? String(new ObjectId()) : game.gameData.historyId;
    const historyStartedAt = firstRecord ? new Date().toISOString() : game.gameData.historyStartedAt;
    const list = Array.isArray(players) ? players : [];
    const finished = list.filter((p) => p && p.gameData && p.gameData.sp && p.gameData.sp.finished).length;
    await collection.updateOne(
      { _id: new ObjectId(historyId), status: { $ne: 'finished' } },
      { $set: {
        ownerId: String(ownerId),
        pin: String(game.pin),
        quizId: game.gameData.gameid,
        quizName: String(game.gameData.quizName || ''),
        mode: 'selfPaced',
        status: 'running',
        startedAt: new Date(historyStartedAt),
        playersCount: list.length,
        progress: { players: list.length, finished, total: Number(game.gameData.totalQuestions) || 0 }
      } },
      { upsert: firstRecord }
    );
    if (firstRecord) {
      game.gameData.historyId = historyId;
      game.gameData.historyStartedAt = historyStartedAt;
    }
    // Si «Partidas» la borró mientras esta escritura estaba en vuelo, el updateOne pudo recrearla: se vuelve a borrar.
    if (game.gameData.historyDeleted) {
      await collection.deleteOne({ _id: new ObjectId(historyId) });
      return false;
    }
    return true;
  }

  // info: { game, csv, playersCount, icons } (icons: nom del jugador → emoticona). Retorna true si s'ha guardat.
  async function recordFinishedGame({ game, csv, playersCount, icons }) {
    const ownerId = game && game.gameData && game.gameData.ownerUserId;
    if (!ownerId || game.gameData.historyDeleted) return false; // borrada desde «Partidas»: el informe no reaparece
    const collection = await getGameHistoryCollection();
    // Si ja es va registrar en curs, es completa el mateix registre.
    if (game.gameData.historyId && ObjectId.isValid(game.gameData.historyId)) {
      await collection.updateOne(
        { _id: new ObjectId(game.gameData.historyId) },
        { $set: {
          ownerId: String(ownerId),
          pin: String(game.pin),
          quizId: game.gameData.gameid,
          quizName: String(game.gameData.quizName || ''),
          mode: game.gameData.options && game.gameData.options.mode === 'selfPaced' ? 'selfPaced' : 'live',
          status: 'finished',
          playersCount: Number(playersCount) || 0,
          finishedAt: new Date(),
          csv: String(csv || ''),
          icons: icons && typeof icons === 'object' ? icons : {}
        }, $unset: { progress: '' } },
        { upsert: true }
      );
      return true;
    }
    await collection.insertOne({
      ownerId: String(ownerId),
      pin: String(game.pin),
      quizId: game.gameData.gameid,
      quizName: String(game.gameData.quizName || ''),
      mode: game.gameData.options && game.gameData.options.mode === 'selfPaced' ? 'selfPaced' : 'live',
      playersCount: Number(playersCount) || 0,
      finishedAt: new Date(),
      csv: String(csv || ''),
      icons: icons && typeof icons === 'object' ? icons : {}
    });
    return true;
  }

  function publicInfo(doc) {
    if (doc.status === 'running') {
      return {
        id: String(doc._id),
        pin: doc.pin,
        quizId: doc.quizId,
        quizName: doc.quizName,
        mode: doc.mode,
        status: 'running',
        playersCount: doc.playersCount,
        progress: doc.progress || { players: doc.playersCount || 0, finished: 0, total: 0 },
        startedAt: new Date(doc.startedAt).toISOString(),
        finishedAt: null,
        expiresAt: null
      };
    }
    const finishedAt = new Date(doc.finishedAt);
    return {
      status: 'finished',
      id: String(doc._id),
      pin: doc.pin,
      quizId: doc.quizId,
      quizName: doc.quizName,
      mode: doc.mode,
      playersCount: doc.playersCount,
      finishedAt: finishedAt.toISOString(),
      expiresAt: new Date(finishedAt.getTime() + RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString()
    };
  }

  // Només les partides del propi usuari, sense el CSV (es descarrega a part).
  // Amb `all` (només administració): les de tots els usuaris, cadascuna amb el nom del seu propietari.
  async function listForOwner(ownerId, { all = false } = {}) {
    const collection = await getGameHistoryCollection();
    const who = all ? ownerFilter(null) : ownerFilter(ownerId);
    // Primero las que están en curso (más recientes arriba), después las terminadas.
    const running = await collection
      .find({ ...who, status: 'running' }, { projection: { csv: 0 } })
      .sort({ startedAt: -1 })
      .limit(LIST_LIMIT)
      .toArray();
    const finished = await collection
      .find({ ...who, status: { $ne: 'running' } }, { projection: { csv: 0 } })
      .sort({ finishedAt: -1 })
      .limit(LIST_LIMIT)
      .toArray();
    const docs = running.concat(finished).slice(0, LIST_LIMIT);
    const infos = docs.map(publicInfo);
    if (all) {
      const names = await ownerNames(docs.map((d) => d.ownerId));
      infos.forEach((info, i) => { info.ownerId = String(docs[i].ownerId || ''); info.ownerName = names.get(info.ownerId) || ''; });
    }
    return infos;
  }

  // id de usuario → nombre visible (apodo o correo), para la vista de administración.
  async function ownerNames(ids) {
    const map = new Map();
    const unique = [...new Set(ids.map((i) => String(i || '')).filter((i) => ObjectId.isValid(i)))];
    if (!unique.length || !getUsersCollection) return map;
    const users = await getUsersCollection();
    const found = await users.find({ _id: { $in: unique.map((i) => new ObjectId(i)) } }, { projection: { nickname: 1, email: 1 } }).toArray();
    found.forEach((u) => map.set(String(u._id), u.nickname || u.email || ''));
    return map;
  }

  // El CSV d'una partida, només si és del propi usuari; si no, null.
  async function csvForOwner(ownerId, id) {
    if (!ObjectId.isValid(id)) return null;
    const collection = await getGameHistoryCollection();
    const doc = await collection.findOne({ _id: new ObjectId(id), ...ownerFilter(ownerId) });
    if (!doc || doc.status === 'running') return null; // el informe existe al acabar la partida
    // partida-<quiz>-<data>-<pin>.csv (NT27), com el de l'informe de la sala però amb el prefix «partida».
    const fileName = buildReportFileName({ quizName: doc.quizName, pin: doc.pin, timestampMs: new Date(doc.finishedAt).getTime(), prefix: 'partida' });
    return { csv: doc.csv, fileName };
  }

  // Afig a cada jugador la seua emoticona (les partides antigues no en tenen: icon buit).
  function withIcons(results, icons) {
    const map = icons && typeof icons === 'object' ? icons : {};
    return { ...results, players: results.players.map((p) => ({ ...p, icon: String(map[p.name] || '') })) };
  }

  // Classificació i aciertos per pregunta de la partida (només les pròpies).
  async function resultsForOwner(ownerId, id) {
    if (!ObjectId.isValid(id)) return null;
    const collection = await getGameHistoryCollection();
    const doc = await collection.findOne({ _id: new ObjectId(id), ...ownerFilter(ownerId) }, { projection: { csv: 1, quizName: 1, pin: 1, mode: 1, finishedAt: 1, playersCount: 1, icons: 1, status: 1, progress: 1, startedAt: 1 } });
    if (!doc) return null;
    if (doc.status === 'running') return { ...publicInfo(doc), players: [], questions: [] };
    return {
      id: String(doc._id),
      pin: doc.pin,
      quizName: doc.quizName,
      mode: doc.mode,
      finishedAt: new Date(doc.finishedAt).toISOString(),
      playersCount: doc.playersCount,
      ...withIcons(parseReportResults(doc.csv), doc.icons)
    };
  }

  // Esborra una partida del propi usuari; retorna true si existia.
  async function deleteForOwner(ownerId, id) {
    if (!ObjectId.isValid(id)) return false;
    const collection = await getGameHistoryCollection();
    const res = await collection.deleteOne({ _id: new ObjectId(id), ...ownerFilter(ownerId) });
    return res.deletedCount === 1;
  }

  return { RETENTION_DAYS, recordRunningGame, recordFinishedGame, listForOwner, csvForOwner, resultsForOwner, deleteForOwner };
};
module.exports.RETENTION_DAYS = RETENTION_DAYS;
