const { getGamesCollection } = require('../data/repositories');
const { errFields } = require('../logging/events');
const { logger, quizFields } = require('../logger');
const { normalizeAutoAdvance } = require('../services/autoAdvance');
// El lobby mostra l'inici del vídeo només si alguna pregunta en té.
const hasVideoQuestion = (list) => (Array.isArray(list) ? list : []).some((q) => !!(q && q.video));
const { hasMatchingQuestion, hasCompositeQuestion, isCompositeType, normalizeMatchingBlindStyle, normalizeMatchingExtraTime } = require('../questionUtils');
const { markJoined, rejectWithoutGame } = require('./joined');
const { ghostStartInfo } = require('../services/ghostMark');

// host-join, host-join-game, startGame, nextQuestion, skipQuestion, newQuiz.
// ¿Puede este socket quedarse como anfitrión de la partida? Sirve para todo acceso por PIN (host-join-game y startGame).
// Con propietario con cuenta: solo él, siempre. Sin propietario (anónima): quien conoce el id del anfitrión anterior
// (el que abrió la partida) o cuando el anfitrión no está conectado (recuperada o caída).
function mayTakeHost(socket, game, { knowsHostId }) {
  const ownerId = game && game.gameData && game.gameData.ownerUserId;
  if (ownerId) return !!(socket.user && String(socket.user.id) === String(ownerId));
  return !!(knowsHostId || game.restored || game.hostDisconnectedAt);
}

const { reportNoticeOf } = require('../services/sessionReport');
const { cleanMetaText } = require('../services/quizNormalize');
// Mínimo de caracteres del nombre al crear un quiz (NT32).
const MIN_NEW_QUIZ_NAME = 3;

module.exports = function createHostEvents({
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
}) {
  const {
    timingsFor,
    stopAutoAdvance,
    emitAutoAdvanceState,
    onAutoAdvanceStepDone,
    setAutoAdvancePaused,
    markHostConnected,
    scheduleGameCleanup,
    getCurrentQuestionPayload,
    buildQuestions,
    scheduleQuestionCountdown,
    logGames,
    finishVideoLearning,
    countdownPreviewOf,
    answeredCountOf,
    setGamePaused,
    remainingSecondsOf,
    setTimerClock,
    cancelPendingQuestion,
    resendQuestionOverToHost
  } = helpers;

  // En reconnectar l'anfitrió, la partida torna a estar oberta… excepte l'autoritme ja acabat (no es reobri).
  function reopenUnlessEnded(game) {
    if (game.gameData && (game.gameData.selfPacedEnded || game.gameData.finalPayload)) return;
    game.gameOver = false;
  }

  // Qui demana la partida: l'usuari del socket i el token del dispositiu (cookie), per als quizzes privats.
  function viewerOfSocket(socket) {
    const cookies = parseCookies((socket.handshake && socket.handshake.headers && socket.handshake.headers.cookie) || '');
    return { ...(socket.user || {}), ownerToken: cookies.eduh_owner || '' };
  }

  return function registerHostEvents(socket) {
    socket.on('host-join', async (data) => {
      markJoined(socket);
      try {
        const pinParam = data && data.pin ? data.pin.toString() : '';
        const existingByPin = pinParam ? games.getGameByPin(pinParam) : null;
        if (existingByPin && existingByPin.gameData && String(existingByPin.gameData.gameid) === String(data.id)) {
          // Partida con propietario con cuenta (también la recuperada tras un reinicio): solo su dueño puede volver a ser el anfitrión;
          // el PIN y el id del cuestionario los conoce el alumnado.
          if (existingByPin.gameData.ownerUserId && !mayTakeHost(socket, existingByPin, { knowsHostId: false })) {
            socket.emit('noGameFound');
            return;
          }
          const previousHostId = existingByPin.hostId;
          markHostConnected(existingByPin);
          existingByPin.hostId = socket.id;
          // Volver a la sala de una partida terminada la prepara para jugarla otra vez.
          existingByPin.gameData.finalPayload = null;
          reopenUnlessEnded(existingByPin);
          scheduleGameCleanup(socket.id, timingsFor(socket.id).inactivityMs);
          socket.join(existingByPin.pin);

          for (let i = 0; i < Object.keys(players.players).length; i++) {
            if (players.players[i].hostId === previousHostId) {
              players.players[i].hostId = socket.id;
            }
          }
          players.moveDeparted(previousHostId, socket.id);

          const playersInGame = players.getPlayers(socket.id);
          socket.emit('showGamePin', {
            pin: existingByPin.pin,
            quizName: (existingByPin.gameData && existingByPin.gameData.quizName) || '',
            hasMatching: hasMatchingQuestion(existingByPin.gameData && existingByPin.gameData.originalQuestions),
            hasVideo: hasVideoQuestion(existingByPin.gameData && existingByPin.gameData.originalQuestions),
            hasComposite: hasCompositeQuestion(existingByPin.gameData && existingByPin.gameData.originalQuestions),
            ...reportNoticeOf(existingByPin)
          });
          socket.emit('updatePlayerLobby', playersInGame);
          io.to(existingByPin.pin).emit('hostReconnected');
          return;
        }

        const kahoot = await findGameById(data.id);

        if (kahoot && canUseQuiz(kahoot, viewerOfSocket(socket))) {
          let gamePin = null;
          for (let attempt = 0; attempt < 30; attempt++) {
            const candidate = Math.floor(Math.random() * 90000) + 10000;
            if (!games.getGameByPin(candidate)) {
              gamePin = candidate;
              break;
            }
          }
          if (!gamePin) {
            socket.emit('hostError', {
              error: 'No se pudo generar un PIN único. Inténtalo de nuevo.'
            });
            return;
          }

          const originalQuestions = Array.isArray(kahoot.questions) ? kahoot.questions : [];

          games.addGame(gamePin, socket.id, false, {
            playersAnswered: 0,
            questionLive: false,
            gameid: data.id,
            // Usuari amb compte que crea la partida (per al registre); buit si és anònim.
            ownerUserId: socket.user && socket.user.id ? String(socket.user.id) : '',
            quizName: cleanImportedText(kahoot.name || ''),
            // Idioma del contenido (campo libre del quiz), para que el navegador del alumnado ofrezca traducir.
            quizLanguage: cleanImportedText(kahoot.language || '').slice(0, 40),
            question: 1,
            questions: [],
            originalQuestions: originalQuestions,
            totalQuestions: originalQuestions.length,
            options: {
              randomQuestions: false,
              randomAnswers: true,
              sendToStudents: true,
              showScoresBetween: true
            }
          });

          const game = games.getGame(socket.id);
          game.gameOver = false;
          scheduleGameCleanup(socket.id, timingsFor(socket.id).inactivityMs);

          socket.join(game.pin);

          logger.info('Partida creada', { tag: 'host-join', pin: game.pin, hostId: game.hostId, loggedIn: !!game.gameData.ownerUserId, ...quizFields(game) });
          logGames('host-join');

          // hasMatching: el lobby ofrece cómo responder a ciegas las correspondencias.
          socket.emit('showGamePin', {
            pin: game.pin,
            quizName: game.gameData.quizName || '',
            hasMatching: hasMatchingQuestion(originalQuestions),
            hasVideo: hasVideoQuestion(originalQuestions),
            hasComposite: hasCompositeQuestion(originalQuestions),
            ...reportNoticeOf(game)
          });
        } else {
          socket.emit('noGameFound');
        }
      } catch (err) {
        logger.error('host-join error', { tag: 'host-join', ...errFields(err) });
        socket.emit('noGameFound');
      }
    });

    socket.on('host-join-game', async (data) => {
      markJoined(socket);
      const oldHostId = data.id;
      const pinParam = data.pin ? data.pin.toString() : '';
      const game = games.getGame(oldHostId) || (pinParam ? games.getGameByPin(pinParam) : null);
      // Volver a una partida sin anfitrión (recuperada o con el anfitrión ausente): solo su dueño.
      if (game && !mayTakeHost(socket, game, { knowsHostId: games.getGame(oldHostId) === game })) {
        socket.emit('noGameFound');
        return;
      }
      if (game) {
        const previousHostId = game.hostId;
        markHostConnected(game);
        game.hostId = socket.id;
        reopenUnlessEnded(game);
        scheduleGameCleanup(socket.id, timingsFor(socket.id).inactivityMs);
        socket.join(game.pin);
        const playerData = players.getPlayers(previousHostId);
        for (let i = 0; i < Object.keys(players.players).length; i++) {
          if (players.players[i].hostId === previousHostId) {
            players.players[i].hostId = socket.id;
          }
        }
        players.moveDeparted(previousHostId, socket.id);
        const gameid = game.gameData.gameid;
        try {
          const kahootQuestions = game.gameData.questions || game.gameData.originalQuestions || [];
          if (kahootQuestions.length === 0) {
            socket.emit('noGameFound');
            return;
          }

          // Autoritme: no hay pregunta común; el anfitrión solo vuelve a ver el progreso.
          if (game.gameData.options && game.gameData.options.mode === 'selfPaced') {
            socket.emit('gamePin', {
              pin: game.pin,
              quizName: game.gameData.quizName || '',
              ghostMode: !!(game.gameData.options && game.gameData.options.ghostMode),
              timeAttack: !!(game.gameData.options && game.gameData.options.timeAttack),
              hasMatching: false,
              matchingExtraTime: normalizeMatchingExtraTime(game.gameData.options.matchingExtraTime)
            });
            socket.emit('hostSession', { hostId: game.hostId, pin: game.pin });
            io.to(game.pin).emit('hostReconnected');
            selfPaced.emitProgress(game);
            if (game.gameData.selfPacedEnded) socket.emit('GameOver', selfPaced.podiumOf(game));
            return;
          }
          const currentIdx = Math.max(0, Math.min((game.gameData.question || 1) - 1, kahootQuestions.length - 1));
          const currentQuestion = kahootQuestions[currentIdx];
          const countdownRemaining = game.gameData.questionPending
            ? Math.max(0, Math.ceil(((game.gameData.questionCountdownEndsAt || Date.now()) - Date.now()) / 1000))
            : 0;

          // Fase del vídeo (feature 24): l'anfitrió torna a veure el vídeo; l'alumnat no rep ni pregunta ni vídeo.
          const learning = !!game.gameData.questionLearning;
          const finalPayload = game.gameData.finalPayload || null;
          const questionOver = !finalPayload && !learning && !game.gameData.questionPending && game.gameData.questionLive === false;
          // La pantalla del anfitrión vuelve sin pausa: la partida se reanuda con el tiempo que quedaba.
          if (game.paused) {
            const time = remainingSecondsOf(game);
            setGamePaused(game, false);
            setTimerClock(game, time);
            io.to(game.pin).emit('timerSync', { time, paused: false });
          }
          if (finalPayload) {
            // Partida terminada: el final se reenvía más abajo, después de gamePin y hostSession.
          } else if (learning) {
            socket.emit('videoLearn', {
              questionNumber: game.gameData.question,
              video: currentQuestion.video || '',
              image: currentQuestion.image || '',
              startAt: Number(game.gameData.options && game.gameData.options.videoStartSec) || 0
            });
          } else if (game.gameData.questionPending) {
            socket.emit('questionCountdown', {
              seconds: countdownRemaining,
              questionNumber: game.gameData.question,
              totalQuestions: game.gameData.totalQuestions || kahootQuestions.length || 0,
              preview: countdownPreviewOf(game)
            });
          } else {
            const payload = getCurrentQuestionPayload(game);
            if (payload) {
              socket.emit('gameQuestions', {
                ...payload.hostPayload,
                // Lo que queda de verdad, no el tiempo entero (los puntos ya cuentan desde el inicio real).
                time: Math.max(1, remainingSecondsOf(game)),
                playersInGame: playerData.length
              });
              if (game.gameData.questionLive) {
                socket.emit('updatePlayersAnswered', { playersInGame: playerData.length, playersAnswered: answeredCountOf(game) });
              }
            }
          }
          // Título del quiz y, si hay correspondencias, el margen de tiempo (se puede cambiar).
          socket.emit('gamePin', {
            pin: game.pin,
            quizName: game.gameData.quizName || '',
            ghostMode: !!(game.gameData.options && game.gameData.options.ghostMode),
            timeAttack: !!(game.gameData.options && game.gameData.options.timeAttack),
            projectionOnly: !!(game.gameData.options && game.gameData.options.projectionOnly),
            hasMatching: (game.gameData.questions || []).some((q) => q && q.type === 'matching'),
            hasVideo: hasVideoQuestion(game.gameData.questions),
            hasComposite: (game.gameData.questions || []).some((q) => q && isCompositeType(q.type)),
            matchingExtraTime: normalizeMatchingExtraTime(game.gameData.options && game.gameData.options.matchingExtraTime)
          });
          socket.emit('hostSession', { hostId: game.hostId, pin: game.pin });
          if (finalPayload) {
            socket.emit('GameOver', finalPayload);
            return;
          }
          // La pregunta no se reenvía al alumnado: cada uno la recibió al abrirse (o al reconectar, en
          // player-join-game). Repetirla borraba lo ya respondido y volvía a abrir una pregunta cerrada.
          io.to(game.pin).emit('hostReconnected');
          if (questionOver) resendQuestionOverToHost(game);
        } catch (err) {
          logger.error('host-join-game error', { tag: 'host-join-game', ...errFields(err) });
          socket.emit('noGameFound');
        }

        io.to(game.pin).emit('gameStartedPlayer', { mode: (game.gameData.options && game.gameData.options.mode) || 'live' });
      } else {
        socket.emit('noGameFound');
      }
    });

    // Avance automático: el servidor pide un paso de resultados y el anfitrión responde.
    socket.on('autoAdvanceStepDone', (data) => {
      const game = games.getGame(socket.id);
      if (!game) return;
      onAutoAdvanceStepDone(game, data && data.stage);
    });

    // Pausar o reanudar también durante los resultados (cuenta del avance automático).
    socket.on('autoAdvancePause', (data) => {
      const game = games.getGame(socket.id);
      if (!game || !game.gameData) return;
      setAutoAdvancePaused(game, !!(data && data.paused));
    });

    // Modo fantasma en la sala de espera: el anfitrión lo activa o lo desactiva antes de empezar y el alumnado lo ve
    // (icono 👻 junto al título). Al empezar manda la opción de startGame.
    // Reglas de los nombres de jugador elegidas en el lobby (sin símbolos / sin números): rigen ya para quien
    // entra o está a punto de entrar; al empezar se vuelven a fijar con el resto de opciones.
    socket.on('setNameRules', (data) => {
      const game = games.getGame(socket.id);
      if (!game || !game.gameData || game.gameLive) return;
      game.gameData.options = game.gameData.options || {};
      // NT20: con nombres aleatorios o solo proyección no hay nombres escritos; las restricciones quedan inactivas.
      const typedNames = !game.randomNames && !game.gameData.lobbyProjection;
      game.gameData.options.restrictSymbols = typedNames && !!(data && data.restrictSymbols);
      game.gameData.options.restrictNumbers = typedNames && !!(data && data.restrictNumbers);
    });

    // Modo de partida elegido en el lobby: el alumnado lo ve en la pantalla de unión y en la sala de espera.
    socket.on('setLobbyMode', (data) => {
      const game = games.getGame(socket.id);
      if (!game || !game.gameData || game.gameLive) return;
      game.gameData.options = game.gameData.options || {};
      game.gameData.options.mode = data && data.mode === 'selfPaced' ? 'selfPaced' : 'live';
      game.gameData.options.autoAdvanceSec = normalizeAutoAdvance(data && data.autoAdvanceSec);
      io.to(game.pin).emit('lobbyMode', { mode: game.gameData.options.mode, autoAdvanceSec: game.gameData.options.autoAdvanceSec });
    });

    // Solo proyección (feature 31): el anfitrión proyecta el quiz sin alumnado; mientras esté marcado nadie puede unirse.
    socket.on('setLobbyProjection', (data) => {
      const game = games.getGame(socket.id);
      if (!game || !game.gameData || game.gameLive) return;
      game.gameData.lobbyProjection = !!(data && data.enabled);
    });

    socket.on('setLobbyGhost', (data) => {
      const game = games.getGame(socket.id);
      if (!game || !game.gameData || game.gameLive) return;
      game.gameData.lobbyGhost = !!(data && data.enabled);
      io.to(game.pin).emit('lobbyGhost', { enabled: game.gameData.lobbyGhost });
    });

    // Puntuaciones y ranking durante la partida: cambia la opción de la partida (podio y resultados siguientes).
    socket.on('setShowScores', (data) => {
      const game = games.getGame(socket.id);
      if (!game || !game.gameData) return;
      game.gameData.options = game.gameData.options || {};
      game.gameData.options.showScoresBetween = !!(data && data.enabled);
    });

    // Cambiar el avance automático durante la partida: se aplica desde la siguiente pregunta.
    socket.on('setAutoAdvance', (data) => {
      const game = games.getGame(socket.id);
      if (!game || !game.gameData) return;
      game.gameData.options = game.gameData.options || {};
      game.gameData.options.autoAdvanceSec = normalizeAutoAdvance(data && data.seconds);
      emitAutoAdvanceState(game);
    });

    // Más tiempo en las correspondencias durante la partida: se aplica desde la siguiente pregunta.
    socket.on('setMatchingExtraTime', (data) => {
      const game = games.getGame(socket.id);
      if (!game || !game.gameData) return;
      game.gameData.options = game.gameData.options || {};
      game.gameData.options.matchingExtraTime = normalizeMatchingExtraTime(data && data.percent);
    });

    socket.on('nextQuestion', async () => {
      const pausedGame = games.getGame(socket.id);
      if (pausedGame && pausedGame.paused) {
        socket.emit('gamePaused');
        return;
      }
      if (!pausedGame || !pausedGame.gameData) {
        rejectWithoutGame(socket);
        return;
      }
      // Repetido (doble clic, o avance automático a la vez que el botón): la siguiente ya está en marcha.
      if (pausedGame.gameData.questionPending || pausedGame.gameData.finalPayload) return;
      // Avance manual o automático: se para la cuenta de resultados en curso.
      stopAutoAdvance(pausedGame);
      for (let i = 0; i < Object.keys(players.players).length; i++) {
        if (players.players[i].hostId === socket.id) {
          players.players[i].gameData.answer = 0;
        }
      }

      const game = games.getGame(socket.id);
      game.gameData.playersAnswered = 0;
      game.gameData.questionLive = false;
      game.gameData.question += 1;
      game.gameData.questionStartedAt = null;

      try {
        const questions = game.gameData.questions || [];

        if (questions.length >= game.gameData.question) {
          io.to(game.pin).emit('nextQuestionPlayer');
          scheduleQuestionCountdown(game);
          scheduleGameCleanup(socket.id, timingsFor(socket.id).inactivityMs);
          return;
        } else {
          const playersInGame = players.getPlayers(game.hostId);
          const first = { name: '', score: 0 };
          const second = { name: '', score: 0 };
          const third = { name: '', score: 0 };
          const fourth = { name: '', score: 0 };
          const fifth = { name: '', score: 0 };

          for (let i = 0; i < playersInGame.length; i++) {
            if (playersInGame[i].gameData.score > fifth.score) {
              if (playersInGame[i].gameData.score > fourth.score) {
                if (playersInGame[i].gameData.score > third.score) {
                  if (playersInGame[i].gameData.score > second.score) {
                    if (playersInGame[i].gameData.score > first.score) {
                      fifth.name = fourth.name;
                      fifth.score = fourth.score;

                      fourth.name = third.name;
                      fourth.score = third.score;

                      third.name = second.name;
                      third.score = second.score;

                      second.name = first.name;
                      second.score = first.score;

                      first.name = playersInGame[i].name;
                      first.score = playersInGame[i].gameData.score;
                    } else {
                      fifth.name = fourth.name;
                      fifth.score = fourth.score;

                      fourth.name = third.name;
                      fourth.score = third.score;

                      third.name = second.name;
                      third.score = second.score;

                      second.name = playersInGame[i].name;
                      second.score = playersInGame[i].gameData.score;
                    }
                  } else {
                    fifth.name = fourth.name;
                    fifth.score = fourth.score;

                    fourth.name = third.name;
                    fourth.score = third.score;

                    third.name = playersInGame[i].name;
                    third.score = playersInGame[i].gameData.score;
                  }
                } else {
                  fifth.name = fourth.name;
                  fifth.score = fourth.score;

                  fourth.name = playersInGame[i].name;
                  fourth.score = playersInGame[i].gameData.score;
                }
              } else {
                fifth.name = playersInGame[i].name;
                fifth.score = playersInGame[i].gameData.score;
              }
            }
          }

          const projection = !!(game.gameData.options && game.gameData.options.projectionOnly);
          game.gameData.finalPayload = {
            num1: first.name,
            num2: second.name,
            num3: third.name,
            num4: fourth.name,
            num5: fifth.name,
            showPodium: game.gameData.options ? game.gameData.options.showScoresBetween !== false : true,
            ...(projection ? { projectionOnly: true, reportTtlHours: 0, reportSaved: false } : reportNoticeOf(game))
          };
          io.to(game.pin).emit('GameOver', game.gameData.finalPayload);
          game.gameLive = false;
          game.gameOver = true;
          logger.info('Partida finalitzada', { tag: 'game-end', pin: game.pin, hostId: game.hostId, playersCount: Array.isArray(playersInGame) ? playersInGame.length : 0, ...quizFields(game) });
          // Congelamos el informe con la foto de jugadores de este instante: si esperamos a los
          // await de abajo, los alumnos ya han recibido "GameOver" y sus dispositivos pueden
          // desconectarse (bloqueo de pantalla, cierre de pestaña...), vaciando players.getPlayers()
          // antes de generar el CSV y dejando solo a quien siga conectado como "ganador".
          // Proyección sin alumnado: no hay resultados que guardar ni informe que caduque.
          if (!projection) cacheFinishedSessionReport(game, playersInGame);
          const uniquePlayers = Array.isArray(playersInGame) ? playersInGame.length : 0;
          await incrementQuizStats(game.gameData.gameid, uniquePlayers);
          if (!projection) await commons.reportCommonsScores(game, playersInGame);
          scheduleGameCleanup(socket.id);
        }
      } catch (err) {
        logger.error('nextQuestion error', { tag: 'nextQuestion', ...errFields(err) });
        socket.emit('noGameFound');
      }
    });

    // El profesorat tanca la fase del vídeo (botó «Finalitzar vídeo» o el final del vídeo): comencen les respostes.
    socket.on('finishVideoLearning', () => {
      const game = games.getGame(socket.id);
      if (!game) {
        rejectWithoutGame(socket);
        return;
      }
      finishVideoLearning(game);
    });

    socket.on('skipQuestion', async () => {
      const game = games.getGame(socket.id);
      if (game && game.paused) {
        socket.emit('gamePaused');
        return;
      }
      if (!game) {
        rejectWithoutGame(socket);
        return;
      }
      cancelPendingQuestion(game);
      game.gameData.questionLive = false;
      const gameQuestion = game.gameData.question;
      try {
        const questions = game.gameData.questions || [];
        const current = questions[gameQuestion - 1];
        if (!current) {
          socket.emit('noGameFound');
          return;
        }
        io.to(game.pin).emit('hostSkipped');
        helpers.emitQuestionOverPayloadDeferred(game);
        scheduleGameCleanup(socket.id, timingsFor(socket.id).inactivityMs);
      } catch (err) {
        logger.error('skipQuestion error', { tag: 'skipQuestion', ...errFields(err) });
        socket.emit('noGameFound');
      }
    });

    socket.on('startGame', (opts) => {
      markJoined(socket);
      let game = games.getGame(socket.id);
      if ((!game || !game.gameData) && opts && opts.pin) {
        const fallbackByPin = games.getGameByPin(opts.pin);
        if (fallbackByPin && fallbackByPin.gameData && mayTakeHost(socket, fallbackByPin, { knowsHostId: false })) {
          const previousHostId = fallbackByPin.hostId;
          markHostConnected(fallbackByPin);
          fallbackByPin.hostId = socket.id;
          for (let i = 0; i < Object.keys(players.players).length; i++) {
            if (players.players[i].hostId === previousHostId) {
              players.players[i].hostId = socket.id;
            }
          }
          players.moveDeparted(previousHostId, socket.id);
          socket.join(fallbackByPin.pin);
          game = fallbackByPin;
        }
      }
      if (!game || !game.gameData) {
        socket.emit('noGameFound');
        return;
      }
      const options = Object.assign({
        randomQuestions: false,
        randomAnswers: true,
        sendToStudents: true,
        showScoresBetween: true,
        showCorrectAnswers: true,
        streak: true,
        autoAdvanceSec: 0
      }, opts || {});
      // Avance automático entre preguntas: 0 = manual; si no, entero de 5 a 20 s.
      options.autoAdvanceSec = normalizeAutoAdvance(options.autoAdvanceSec);
      // Correspondencia a ciegas: desplegables, toques con códigos (por defecto) o paso a paso.
      options.matchingBlindStyle = normalizeMatchingBlindStyle(options.matchingBlindStyle);
      // Más tiempo en las correspondencias: 25, 50, 75 o 100 % (50 % por defecto).
      options.matchingExtraTime = normalizeMatchingExtraTime(options.matchingExtraTime);
      // Modo de la partida: en vivo (por defecto) o autoritme (cada alumno a su ritmo).
      options.mode = options.mode === 'selfPaced' ? 'selfPaced' : 'live';
      // Solo proyección: partida en vivo sin alumnado ni puntuaciones (el papel lo corrige quien lo reparte).
      options.projectionOnly = options.mode === 'live' && (options.projectionOnly === true || options.projectionOnly === 'true');
      if (options.projectionOnly) {
        options.showScoresBetween = false;
        options.streak = false;
        options.sendToStudents = false;
        options.randomQuestions = false;
        options.randomAnswers = false;
        options.ghostMode = false;
      }
      game.gameData.lobbyProjection = options.projectionOnly;
      // Mode fantasma en aula: opcional (desactivat per defecte); la marca és al navegador de cada alumne.
      options.ghostMode = options.ghostMode === true || options.ghostMode === 'true';
      // Time Attack en aula: solo en «A su ritmo»; cada alumno elige sus minutos.
      options.timeAttack = options.mode === 'selfPaced' && (options.timeAttack === true || options.timeAttack === 'true');
      // Nombres de jugador: restringir los símbolos (. - _) y/o los números (desactivado por defecto).
      // NT20: solo se aplican si el alumnado escribe su nombre (no con nombres aleatorios ni solo proyección).
      const typedNames = !game.randomNames && !options.projectionOnly;
      options.restrictSymbols = typedNames && (options.restrictSymbols === true || options.restrictSymbols === 'true');
      options.restrictNumbers = typedNames && (options.restrictNumbers === true || options.restrictNumbers === 'true');
      // Opció «Mostrar pregunta durante la cuenta atrás»: la pregunta es veu durant els 3-2-1 (per defecte, sí des del lobby).
      options.showQuestionDuringCountdown = options.showQuestionDuringCountdown === true || options.showQuestionDuringCountdown === 'true';
      // Fase del vídeo (feature 24): segon d'inici del vídeo, de 0 a 3600 (0 = des del principi).
      options.videoStartSec = Math.max(0, Math.min(3600, parseInt(options.videoStartSec, 10) || 0));
      if (options.timePerQuestion !== undefined && options.timePerQuestion !== null && String(options.timePerQuestion).trim() !== '') {
        const parsedTime = parseInt(options.timePerQuestion, 10);
        if (Number.isNaN(parsedTime)) {
          delete options.timePerQuestion;
        } else {
          options.timePerQuestion = Math.max(5, Math.min(120, parsedTime));
        }
      } else {
        delete options.timePerQuestion;
      }
      game.gameData.options = options;
      const originalQuestions = Array.isArray(game.gameData.originalQuestions) ? game.gameData.originalQuestions : [];
      // build question set based on options (incluye filtrado de tipos libres)
      game.gameData.questions = buildQuestions(originalQuestions, options);
      if (!game.gameData.questions || game.gameData.questions.length === 0) {
        socket.emit('hostError', {
          error: 'Este quiz no tiene preguntas compatibles con multijugador (se omiten las de escribir: respuesta corta/numérica).'
        });
        return;
      }
      game.gameData.totalQuestions = (game.gameData.questions || []).length;
      game.gameData.scoredQuestionsCount = (game.gameData.questions || []).filter((q) => q.type !== 'poll').length;
      game.gameData.question = 1;
      game.gameData.playersAnswered = 0;
      game.gameData.questionLive = false;
      game.gameData.questionStartedAt = null;
      stopAutoAdvance(game);
      setGamePaused(game, false);
      // Partida que se vuelve a jugar: quien salió en la anterior no debe volver con aquellos puntos.
      if (game.gameLive || game.gameData.finalPayload) players.clearDeparted(socket.id);
      game.gameData.finalPayload = null;
      const gamePlayers = players.getPlayers(socket.id);
      for (let i = 0; i < gamePlayers.length; i++) {
        gamePlayers[i].gameData.answer = 0;
        gamePlayers[i].gameData.score = 0;
        gamePlayers[i].gameData.correctCount = 0;
        gamePlayers[i].gameData.wrongCount = 0;
        gamePlayers[i].gameData.answeredQuestion = null;
        gamePlayers[i].gameData.handRaisedQuestion = null;
        gamePlayers[i].gameData.streak = 0;
        gamePlayers[i].gameData.bestStreak = 0;
        gamePlayers[i].gameData.answerHistory = [];
      }
      game.gameLive = true;
      game.gameOver = false;
      logger.info('Partida iniciada', { tag: 'game-start', pin: game.pin, hostId: game.hostId, playersCount: gamePlayers.length, questionsCount: game.gameData.questions.length, ...quizFields(game) });
      scheduleGameCleanup(socket.id, timingsFor(socket.id).inactivityMs);
      io.to(game.pin).emit('gameStartedPlayer', { mode: options.mode, ...ghostStartInfo(game) });
      socket.emit('gameStarted', game.hostId);
      // Autoritme: no hay pregunta común; cada alumno pide la suya.
      if (options.mode === 'selfPaced') {
        selfPaced.startPlayers(game);
        selfPaced.emitProgress(game); // primera copia guardada de la partida
        game.gameData.questionPending = false;
        return;
      }
      scheduleQuestionCountdown(game);
    });

    socket.on('newQuiz', async (data) => {
      try {
        const sent = Array.isArray(data && data.questions) ? data.questions : [];
        const questions = normalizeQuestions(sent);
        const tags = normalizeTags((data && data.tags) || []);
        const rawName = String((data && data.name) || '').trim();
        // Nombre vacío: «Quiz N» (N es el id). Si se escribe, al menos 3 caracteres (NT32).
        if (rawName && rawName.length < MIN_NEW_QUIZ_NAME) {
          socket.emit('quizValidationError', { error: 'El nombre debe tener al menos 3 caracteres.' });
          return;
        }
        if (!tags.length) {
          socket.emit('quizValidationError', { error: 'Añade al menos una etiqueta.' });
          return;
        }
        if (questions.length === 0) {
          socket.emit('quizValidationError', { error: 'Añade preguntas.' });
          return;
        }
        // Las preguntas sin texto se descartaban en silencio (NT34): ahora se avisa.
        if (questions.length < sent.length) {
          socket.emit('quizValidationError', { error: 'Hay preguntas sin texto.' });
          return;
        }
        const collection = await getGamesCollection();
        const newId = await nextGameId(collection);
        const quiz = {
          id: newId,
          name: rawName || `Quiz ${newId}`,
          questions,
          tags,
          // Idioma, licencia y descripción también se guardan al crear (NT33), como en editar.
          language: cleanMetaText(data.language, 40),
          license: cleanMetaText(data.license, 120),
          description: cleanMetaText(data.description, 1000),
          playsCount: 0,
          playersCount: 0,
          visibility: normalizeVisibility(data.visibility),
          allowClone: normalizeAllowClone(data.allowClone),
          ownerId: (socket.user && socket.user.id) || GLOBAL_OWNER_ID,
          ownerEmail: (socket.user && socket.user.email) || GLOBAL_OWNER_EMAIL,
          ownerNickname: (socket.user && socket.user.nickname) || '',
          createdAt: new Date(),
          updatedAt: new Date()
        };
        await collection.insertOne(quiz);
        socket.emit('startGameFromCreator', newId);
      } catch (err) {
        logger.error('newQuiz error', { tag: 'newQuiz', ...errFields(err) });
        socket.emit('quizValidationError', { error: 'No se pudo guardar el quiz.' });
      }
    });
  };
};
