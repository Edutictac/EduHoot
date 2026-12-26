const { studentMetaOf, studentPlayersOf } = require('../services/showAnswers');
const { errFields } = require('../logging/events');
const { getQuestionMeta, normalizeSubmission, orderDisplayOf } = require('../questionUtils');
const { logger, quizFields } = require('../logger');

// player-join, player-join-game, playerAnswer.
const { buildAnswerStatus, leftListOf } = require('./answerStatus');
const { markJoined, rejectWithoutGame } = require('./joined');
const { isKicked } = require('./kick');
const { streakBonus, nextStreak, isStreakEnabled } = require('../services/scoring');
const { ghostStartInfo } = require('../services/ghostMark');
const { isRandomName } = require('../services/randomNames');
const { isValidTypedName } = require('../../public/js/nameRules');

module.exports = function createPlayerEvents({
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
}) {
  const {
    timingsFor,
    allowAnswer,
    scheduleGameCleanup,
    updateAnsweredCount,
    remainingSecondsOf,
    recordPlayerAnswerHistory,
    buildStudentPlayerPayload,
    logGames,
    countdownPreviewOf
  } = helpers;

  // Solo al anfitrión: estado de respuesta, mano levantada y pestaña de cada alumno.
  function emitAnswerStatus(hostId, game) {
    io.to(hostId).emit('answerStatus', buildAnswerStatus(players.getPlayers(hostId), game.gameData.question, leftListOf(game, players.getPlayers(hostId))));
  }

  // Título del quiz: el alumnado lo ve en la sala de espera y durante la partida.
  // Idioma del contenido del quiz (texto libre), para el atributo `lang` de la pregunta en la pantalla del alumno.
  function quizLanguageOf(game) {
    return String((game && game.gameData && game.gameData.quizLanguage) || '');
  }

  // Resultado ya calculado de la pregunta actual, para quien recarga después de responder.
  function storedResultOf(game, player, current) {
    const streak = isStreakEnabled(game) ? (Number(player.gameData.streak) || 0) : 0;
    if (getQuestionMeta(current).type === 'poll') return { outcome: 'poll' };
    const entry = (player.gameData.answerHistory || []).find((item) => item.questionNumber === game.gameData.question);
    if (entry && entry.isCorrect) return { outcome: 'correct', streak };
    if (entry && entry.scoreRatio > 0) return { outcome: 'partial', ratio: entry.scoreRatio, streak };
    return { outcome: 'incorrect', streak };
  }

  function quizNameOf(game) {
    return String((game && game.gameData && game.gameData.quizName) || '');
  }

  return function registerPlayerEvents(socket) {
    // Rechazo de unión con registro: el motivo (kicked, invalidName, nameTaken…) explica «no puedo entrar».
    const rejectJoin = (game, payload) => {
      logger.info('Unión rechazada', {
        tag: 'join-rejected', pin: game.pin, hostId: game.hostId, playerId: socket.id,
        reason: (payload && payload.code) || 'invalidIdentity', ...quizFields(game)
      });
      socket.emit('playerJoinRejected', payload);
    };
    socket.on('player-join', (params) => {
      markJoined(socket);
      const pinParam = params.pin ? params.pin.toString() : '';
      const safeLogName = params && params.name ? normalizeSoloName(params.name) : '';
      logger.debug('player-join recibido', {
        tag: 'player-join',
        pin: pinParam,
        name: safeLogName,
        hasToken: !!(params && params.token),
        hasStudentJoinToken: !!(params && params.studentJoinToken)
      });
      logGames('player-join');
      const token = params.token;

      const game = pinParam ? games.getGameByPin(pinParam) : null;
      if (!game) {
        logger.warn('player-join sin partida para ese PIN', { tag: 'player-join', reason: 'no-game', pin: pinParam });
        socket.emit('noGameFound');
        return;
      }

      const hostId = game.hostId;

      // Partida solo de proyección (feature 31): no admite alumnado.
      if (game.gameData && game.gameData.lobbyProjection) {
        rejectJoin(game, { code: 'projectionOnly' });
        return;
      }

      // Alumnado expulsado por el anfitrión: no puede volver a entrar con el mismo navegador.
      if (isKicked(game, { token })) {
        rejectJoin(game, { code: 'kicked' });
        return;
      }

      const emitJoinUpdate = (ackExtra) => {
        socket.join(game.pin);
        const playersInGame = players.getPlayers(hostId);
        io.to(game.pin).emit('updatePlayerLobby', playersInGame);
        io.to(hostId).emit('updatePlayerLobby', playersInGame);
        // «A su ritmo» ya lanzada: quien entra tarde cuenta en el progreso y en la copia guardada.
        if (game.gameLive && game.gameData && game.gameData.options && game.gameData.options.mode === 'selfPaced') selfPaced.emitProgress(game);
        socket.emit('playerJoinAck', { ok: true, pin: game.pin, hostId, quizName: quizNameOf(game), ghostMode: !!(game.gameData && game.gameData.lobbyGhost), mode: (game.gameData && game.gameData.options && game.gameData.options.mode) === 'selfPaced' ? 'selfPaced' : 'live', autoAdvanceSec: Number((game.gameData && game.gameData.options && game.gameData.options.autoAdvanceSec) || 0) });
        if (ackExtra) socket.emit(ackExtra.event, ackExtra.payload);
        if (game.gameLive) {
          socket.emit('gameStartedPlayer', { mode: (game.gameData && game.gameData.options && game.gameData.options.mode) || 'live', ...ghostStartInfo(game) });
        }
      };

      // Reenvío del mismo 'player-join' en la misma conexión (p. ej. el
      // reintento a los 1200ms de lobby.js si el ack tarda): ya está unido
      // con este socket, no crear una segunda fila.
      const already = players.getPlayer(socket.id);
      if (already && already.hostId === hostId) {
        if (token && already.token !== token) {
          if (already.token) players.tokens.delete(already.token);
          already.token = token;
          players.tokens.set(token, { hostId, playerId: socket.id });
        }
        emitJoinUpdate();
        return;
      }

      let existing = null;
      if (token) {
        existing = players.getByToken(token);
        if (existing && existing.hostId === hostId) {
          players.updatePlayerId(existing, socket.id);
          emitJoinUpdate({ event: 'playerRejoin', payload: { ok: true } });
          logger.info('Jugador reconectado (token)', { tag: 'player-rejoin', pin: game.pin, hostId, playerId: socket.id, ...quizFields(game) });
          return;
        }
      }

      let studentIdentity = null;
      if (commons.isStudentIdentityEnabled()) {
        studentIdentity = commons.consumeStudentJoinToken(params.studentJoinToken);
        if (commons.EDUTICTAC_ID_AUTH_REQUIRED && !studentIdentity) {
          rejectJoin(game, { error: 'Identificació de l’alumnat no vàlida.' });
          return;
        }
      }

      // Quien ha abandonado y vuelve recupera su nombre anterior, sin poder elegirlo ni escribirlo.
      // Solo quien ha sido expulsado puede elegir de nuevo (no está en la lista de abandonos).
      const leftEntry = !studentIdentity && token ? (game.leftPlayers || []).find((l) => l.token === token) : null;
      const lockedByLeave = !!leftEntry && !players.getPlayers(game.hostId).some((p) => p.name === leftEntry.name);
      const safeName = lockedByLeave
        ? leftEntry.name
        : (studentIdentity ? normalizePlayerName(studentIdentity.public_code) : normalizeSoloName(params.name));
      // Nombre escrito a mano: regla de public/js/nameRules.js (con las restricciones elegidas por el anfitrión).
      if (!studentIdentity && !lockedByLeave && !game.randomNames && !isValidTypedName(String(params.name || '').trim(), game.gameData && game.gameData.options)) {
        rejectJoin(game, { code: 'invalidName' });
        return;
      }
      if (lockedByLeave) {
        game.leftPlayers = game.leftPlayers.filter((l) => l !== leftEntry);
      }
      if (isKicked(game, { name: safeName })) {
        rejectJoin(game, { code: 'kicked' });
        return;
      }
      // Con nombres aleatorios no se admite un nombre escrito a mano (feature 12).
      if (game.randomNames && !studentIdentity && !lockedByLeave && !isRandomName(safeName)) {
        rejectJoin(game, { code: 'randomNameRequired' });
        return;
      }

      // El token no llegó o no resolvió (p. ej. tras un corte de wifi que
      // provocó una reconexión sin el token persistido). Si ya había una fila
      // con el mismo nombre pero su conexión anterior ya no está viva, es la
      // misma persona reconectando, no un alumnado distinto con el mismo
      // nombre: reutilizamos la fila en vez de duplicarla y dejar un
      // "fantasma" visible hasta los 40s de margen de reconexión.
      const stale = players.getPlayers(hostId).find((p) => p.name === safeName && !io.sockets.sockets.has(p.playerId));
      if (stale) {
        if (stale.token) {
          players.tokens.delete(stale.token);
        }
        stale.playerId = socket.id;
        stale.token = token || '';
        if (studentIdentity && studentIdentity.avatar_icon) {
          stale.icon = studentIdentity.avatar_icon;
        } else if (params.icon) {
          stale.icon = params.icon;
        }
        stale.gameData.identity = studentIdentity || stale.gameData.identity;
        if (token) {
          players.tokens.set(token, { hostId, playerId: socket.id });
        }
        emitJoinUpdate({ event: 'playerRejoin', payload: { ok: true } });
        logger.warn('Jugador reconectado sin token resolt, fila reutilitzada pel nom', { tag: 'player-rejoin-stale', pin: game.pin, hostId, playerId: socket.id, name: safeName, ...quizFields(game) });
        return;
      }

      // Issue #28: un nom no es pot repetir en la mateixa partida. (La
      // reconnexió de qui ja tenia eixe nom s'ha resolt just abans.)
      if (players.findByName(hostId, safeName, socket.id)) {
        logger.info('Nom ja en ús en la partida', { tag: 'player-join', pin: game.pin, hostId, name: safeName, ...quizFields(game) });
        rejectJoin(game, { code: 'nameTaken', error: 'Ese nombre ya está en uso en esta partida. Elige otro.' });
        return;
      }

      const added = players.addPlayer(hostId, socket.id, safeName, {
        score: 0,
        answer: 0,
        correctCount: 0,
        wrongCount: 0,
        streak: 0,
        bestStreak: 0,
        answerHistory: [],
        identity: studentIdentity || null
      }, studentIdentity && studentIdentity.avatar_icon ? studentIdentity.avatar_icon : (params.icon || ''), token);
      // Quien vuelve tras el margen recupera su resultado, pero no la respuesta de una pregunta anterior:
      // si se quedara, la actual constaría como ya respondida.
      const data = game.gameData || {};
      const inLiveMode = !(data.options && data.options.mode === 'selfPaced');
      if (inLiveMode && added.gameData.answeredQuestion !== data.question) added.gameData.answer = 0;
      emitJoinUpdate();
      logger.info('Jugador unit a la partida', { tag: 'player-join', pin: game.pin, hostId, playerId: socket.id, name: safeName, ...quizFields(game) });
    });

    socket.on('player-join-game', (data) => {
      markJoined(socket);
      // El playerId lo recibe toda la clase: por sí solo no identifica a nadie. Con testigo de reconexión,
      // la fila es de quien lo tiene (o de esta misma conexión); el id solo vale para filas sin testigo.
      let player = players.getPlayer(data.id);
      if (player && player.token && player.token !== data.token && player.playerId !== socket.id) player = null;
      if (!player && data.token) {
        player = players.getByToken(data.token);
      }
      if (player) {
        const game = games.getGame(player.hostId);
        if (!game) {
          socket.emit('noGameFound');
          return;
        }
        socket.join(game.pin);
        players.updatePlayerId(player, socket.id);
        socket.emit('playerGracePeriod', { ms: timingsFor(game.hostId).playerReconnectMs });

        const playerData = players.getPlayers(game.hostId);
        socket.emit('playerGameData', playerData);
        socket.emit('quizInfo', { quizName: quizNameOf(game), quizLanguage: quizLanguageOf(game) });
        // Autoritme: cada alumno retoma su pregunta, con el tiempo que le quedaba.
        if (game.gameData.options && game.gameData.options.mode === 'selfPaced') {
          selfPaced.resume(socket, game, player);
          return;
        }
        // Partida terminada: quien recarga vuelve a ver el final.
        if (game.gameData.finalPayload) {
          socket.emit('GameOver', game.gameData.finalPayload);
          return;
        }
        const questions = game.gameData.questions || [];
        const current = questions[game.gameData.question - 1];
        if (current) {
          // Fase del vídeo: l'alumnat espera; la pregunta arriba quan el profesorat tanca el vídeo.
          if (game.gameData.questionLearning) {
            socket.emit('videoLearnWait', {
              questionNumber: game.gameData.question,
              totalQuestions: game.gameData.totalQuestions || questions.length
            });
            return;
          }
          if (game.gameData.questionPending) {
            socket.emit('questionCountdown', {
              seconds: Math.max(0, Math.ceil(((game.gameData.questionCountdownEndsAt || Date.now()) - Date.now()) / 1000)),
              questionNumber: game.gameData.question,
              totalQuestions: game.gameData.totalQuestions || questions.length,
              preview: countdownPreviewOf(game)
            });
            return;
          }
          const answered = player.gameData.answeredQuestion === game.gameData.question;
          // Igual que al lanzar la pregunta: a ciegas si el anfitrión lo ha elegido y,
          // en una correspondencia, con sus columnas.
          socket.emit('playerQuestion', { ...buildStudentPlayerPayload({
            question: current.question,
            answers: current.answers,
            type: current.type || 'quiz',
            image: current.image || '',
            video: '', // En directo l'alumnat no veu el vídeo.
            pointsMultiplier: Number(current.pointsMultiplier) > 1 ? 2 : 1,
            time: remainingSecondsOf(game),
            ...(current.type === 'matching' ? { matchLeft: current.matchLeft, matchRight: current.matchRight } : {}),
            ...(current.type === 'order' ? { orderItems: orderDisplayOf(getQuestionMeta(current)), layout: getQuestionMeta(current).layout } : {})
          }, game.gameData.options), answered });
          if (game.paused) socket.emit('timerSync', { time: remainingSecondsOf(game), paused: true });
          if (answered) socket.emit('answerResult', storedResultOf(game, player, current));
          socket.emit('questionMedia', { image: current.image || '', video: '' });
          // Si la pregunta ya cerró, informar al jugador reconectado
          if (game.gameData.questionLive === false) {
            const meta = getQuestionMeta(current);
            meta.showScores = game.gameData.options ? game.gameData.options.showScoresBetween !== false : true;
            const allPlayers = players.getPlayers(game.hostId);
            socket.emit('questionOver', studentPlayersOf(game, allPlayers), studentMetaOf(game, meta));
          }
        }
      } else {
        socket.emit('noGameFound');
      }
    });

    socket.on('raiseHand', (data) => {
      const player = players.getPlayer(socket.id);
      const game = player ? games.getGame(player.hostId) : null;
      if (!game || !game.gameData) return;
      player.gameData.handRaisedQuestion = data && data.raised ? game.gameData.question : null;
      emitAnswerStatus(player.hostId, game);
    });

    socket.on('tabState', (data) => {
      const player = players.getPlayer(socket.id);
      const game = player ? games.getGame(player.hostId) : null;
      if (!game || !game.gameData) return;
      player.gameData.tabAway = !!(data && data.away);
      emitAnswerStatus(player.hostId, game);
    });

    socket.on('playerAnswer', async (num) => {
      const player = players.getPlayer(socket.id);
      if (!player) {
        // Respondió sin conexión: al entrar recibirá otra vez la pregunta y podrá responderla.
        rejectWithoutGame(socket, 'answerRejected', { reason: 'not-joined' });
        return;
      }
      const hostId = player.hostId;
      if (!allowAnswer(socket, hostId)) {
        socket.emit('tooManyAnswers');
        return;
      }
      const game = games.getGame(hostId);
      if (!game || !game.gameData) {
        socket.emit('noGameFound');
        return;
      }

      // Partida pausada por el anfitrión: no se admiten respuestas.
      if (game.paused) {
        socket.emit('answerRejected', { reason: 'paused' });
        return;
      }

      if (game.gameData.questionLive !== true) {
        if (game.gameData.questionPending) {
          socket.emit('answerRejected', { reason: 'countdown' });
          return;
        }
        socket.emit('answerRejected', { reason: 'question-not-live' });
        return;
      }

      // Evitar doble respuesta: si el jugador ya respondió (tras reconexión), rechazar
      if (player.gameData.answer !== undefined && player.gameData.answer !== 0) {
        socket.emit('answerRejected', { reason: 'already-answered' });
        return;
      }

      if (game.gameData.questionLive === true) {
        const gameQuestion = game.gameData.question;
        try {
          const questions = game.gameData.questions || [];
          const current = questions[gameQuestion - 1];
          if (!current) {
            socket.emit('noGameFound');
            return;
          }

          const meta = getQuestionMeta(current);
            const normalizedSubmission = normalizeSubmission(meta, num);
            player.gameData.answer = normalizedSubmission;
            player.gameData.answeredQuestion = game.gameData.question;
            emitAnswerStatus(hostId, game);

            const isPoll = meta.type === 'poll';
            const scoreRatio = getSubmissionScoreRatio(meta, normalizedSubmission);
            const isCorrect = !isPoll && scoreRatio === 1;
            if (scoreRatio > 0) {
              player.gameData.score += Math.round(calculateQuestionScore(game) * scoreRatio);
            }
            // Racha de aciertos (feature 11): solo cuenta si la partida la tiene activada.
            const streakOn = isStreakEnabled(game);
            let bonus = 0;
            if (streakOn && !isPoll) {
              player.gameData.streak = nextStreak(player.gameData.streak, isCorrect);
              player.gameData.bestStreak = Math.max(Number(player.gameData.bestStreak) || 0, player.gameData.streak);
              if (isCorrect) {
                bonus = streakBonus(player.gameData.streak);
                player.gameData.score += bonus;
              }
              emitAnswerStatus(hostId, game);
            }
            const streakNow = streakOn ? (Number(player.gameData.streak) || 0) : 0;
            if (isCorrect) {
              player.gameData.correctCount = (Number(player.gameData.correctCount) || 0) + 1;
              socket.emit('answerResult', { outcome: 'correct', streak: streakNow, bonus });
            } else if (scoreRatio > 0) {
              socket.emit('answerResult', { outcome: 'partial', ratio: scoreRatio, streak: streakNow });
            } else if (isPoll) {
              socket.emit('answerResult', { outcome: 'poll' });
            } else {
              player.gameData.wrongCount = (Number(player.gameData.wrongCount) || 0) + 1;
              socket.emit('answerResult', { outcome: 'incorrect', streak: streakNow });
            }
            recordPlayerAnswerHistory(player, game, gameQuestion, normalizedSubmission, isCorrect, scoreRatio);

          updateAnsweredCount(game);
          scheduleGameCleanup(hostId, timingsFor(hostId).inactivityMs);
        } catch (err) {
          logger.error('playerAnswer error', { tag: 'playerAnswer', ...errFields(err) });
          socket.emit('noGameFound');
        }
      }
    });
  };
};
