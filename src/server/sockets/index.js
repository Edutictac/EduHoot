const { closeInactiveGame } = require('../services/liveClose');
const createGameHelpers = require('./gameHelpers');
const { errFields } = require('../logging/events');
const { logger } = require('../logger');
const createCommonEvents = require('./common');
const createHostEvents = require('./hostEvents');
const createPlayerEvents = require('./playerEvents');
const createSelfPacedEvents = require('./selfPacedEvents');
const { createLiveGameStore } = require('../services/liveGameStore');

// Registre de tots els handlers de Socket.IO. Mou el contingut de
// io.on('connection', ...) de server.js, repartit en tres grups
// (hostEvents, playerEvents, common) que comparteixen els helpers de
// gameHelpers.js — sense canviar comportament.
module.exports = function registerSocketHandlers(io, deps) {
  const {
    games,
    players,
    sessions,
    parseCookies,
    authentikOnly,
    cleanImportedText,
    findGameById,
    canUseQuiz,
    cacheFinishedSessionReport,
    incrementQuizStats,
    commons,
    nextGameId,
    normalizeQuestions,
    normalizeTags,
    normalizeVisibility,
    normalizeAllowClone,
    GLOBAL_OWNER_ID,
    GLOBAL_OWNER_EMAIL,
    normalizeSoloName,
    normalizePlayerName,
    getSubmissionScoreRatio,
    calculateQuestionScore,
    selectQuizzesForUser
  } = deps;

  const helpers = createGameHelpers({ io, games, players, cleanImportedText });

  // Partidas «A su ritmo» en curso: copia en MongoDB para sobrevivir a reinicios (W16). Sin colección, no se guarda.
  const liveStore = deps.getLiveGamesCollection
    ? createLiveGameStore({
      games,
      players,
      getCollection: deps.getLiveGamesCollection,
      logger,
      // «Partidas»: la partida aparece al lanzarla, con su avance (solo si la creó un usuario con cuenta).
      onSaved: deps.gameHistory ? (game, list) => deps.gameHistory.recordRunningGame({ game, players: list }) : undefined
    })
    : null;
  if (liveStore && deps.liveControl) deps.liveControl.flushLiveStore = () => liveStore.flushAll();
  if (liveStore) {
    games.onRemove = (game) => {
      // Cerrada por inactividad sin que nadie la termine: se completa su registro en «Partidas» con lo que hay.
      try { closeInactiveGame({ game, players, cacheFinishedSessionReport, incrementQuizStats }); } catch (err) { logger.error('No se pudo cerrar el registro de la partida', { tag: 'live-store', ...errFields(err) }); }
      // La partida ya salió de `games`: se pasa el objeto para marcarla cerrada (un evento tardío no puede recrear su copia).
      liveStore.forget(game.pin, game).catch(() => {});
    };
    liveStore.restoreAll((game) => {
      helpers.scheduleGameCleanup(game.hostId, helpers.timingsFor(game.hostId).inactivityMs);
      // Time Attack: el temporizador de cada alumno vive en memoria; tras el reinicio hay que rearmarlo.
      players.getPlayers(game.hostId).forEach((p) => selfPaced.armTimeAttack(game, p));
    }).then((n) => { if (n) logger.info('Partidas «A su ritmo» recuperadas', { tag: 'live-store', count: n }); })
      .catch((err) => logger.error('No se pudieron recuperar las partidas guardadas', { tag: 'live-store', ...errFields(err) }));
  }

  const registerCommonEvents = createCommonEvents({ io, games, players, helpers, selectQuizzesForUser });
  const selfPaced = createSelfPacedEvents({ io, games, players, helpers, cacheFinishedSessionReport, incrementQuizStats, commons, liveStore });
  // Control de partidas en curso desde fuera de los sockets («Partidas»): terminar una partida «A su ritmo».
  if (deps.liveControl) {
    deps.liveControl.markHistoryDeleted = (historyId) => {
      const game = games.games.find((g) => g.gameData && String(g.gameData.historyId) === String(historyId));
      if (game) game.gameData.historyDeleted = true;
    };
    deps.liveControl.finishByHistory = async (historyId, ownerId) => {
      const game = games.games.find((g) => g.gameData && String(g.gameData.historyId) === String(historyId));
      if (!game || (ownerId !== null && String(game.gameData.ownerUserId) !== String(ownerId))) return 'not-found';
      if (!selfPaced.finishGame) return 'not-found';
      await selfPaced.finishGame(game);
      return 'ok';
    };
  }
  const registerHostEvents = createHostEvents({
    selfPaced,
    io,
    games,
    players,
    helpers,
    findGameById,
    canUseQuiz,
    parseCookies,
    cleanImportedText,
    cacheFinishedSessionReport,
    incrementQuizStats,
    commons,
    nextGameId,
    normalizeQuestions,
    normalizeTags,
    normalizeVisibility,
    normalizeAllowClone,
    GLOBAL_OWNER_ID,
    GLOBAL_OWNER_EMAIL
  });
  const registerPlayerEvents = createPlayerEvents({
    selfPaced,
    io,
    games,
    players,
    helpers,
    commons,
    normalizeSoloName,
    normalizePlayerName,
    getSubmissionScoreRatio,
    calculateQuestionScore
  });

  io.on('connection', (socket) => {
    const cookies = parseCookies(socket.handshake.headers.cookie || '');
    const sessionId = cookies.sessionId;
    if (sessionId && sessions.has(sessionId) && (!authentikOnly() || sessions.get(sessionId).provider === 'authentik')) {
      // Mateixa forma que req.user (services/authMiddleware.js): id, no userId.
      const session = sessions.get(sessionId);
      socket.user = { id: session.userId, email: session.email, role: session.role, nickname: session.nickname || '', provider: session.provider };
    }

    registerHostEvents(socket);
    registerPlayerEvents(socket);
    selfPaced.register(socket);
    registerCommonEvents(socket);
  });
};
