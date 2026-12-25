const { getGamesCollection } = require('../data/repositories');
const { errFields } = require('../logging/events');
const { logger, quizFields } = require('../logger');
const { buildAnswerStatus, leftListOf } = require('./answerStatus');
const { recordKick, listKicked, unkick } = require('./kick');
const { rejectWithoutGame } = require('./joined');
const { normalizeTimings } = require('../services/gameTimings');

// disconnect, getScore, time, timeUp, requestDbNames — esdeveniments de
// socket que no són específics ni d'amfitrió ni d'alumnat.
module.exports = function createCommonEvents({ io, games, players, helpers, selectQuizzesForUser }) {
  const { scheduleHostReconnectCleanup, isSelfPacedRunning, timingsFor, scheduleGameCleanup, emitQuestionOverPayloadDeferred, logGames, stopAutoAdvance, updateAnsweredCount, setGamePaused, setTimerClock } = helpers;

  return function registerCommonEvents(socket) {
    socket.on('disconnect', (reason) => {
      const game = games.getGame(socket.id);
      if (game) {
        // Motivo de socket.io (transport close, ping timeout, client namespace disconnect…): clave para diagnosticar redes.
        logger.info('Anfitrión desconectado', {
          tag: 'host-disconnect', pin: game.pin, hostId: socket.id, reason,
          selfPaced: isSelfPacedRunning(game), graceMs: isSelfPacedRunning(game) ? null : timingsFor(socket.id).hostReconnectMs, ...quizFields(game)
        });
        if (isSelfPacedRunning(game)) {
          // Sin avisar al alumnado: la partida sigue sin el anfitrión.
          scheduleHostReconnectCleanup(game, socket.id);
        } else if (game.gameData && game.gameData.finalPayload) {
          // Partida terminada: el alumnado está viendo su resultado; no hay nada que esperar.
          scheduleHostReconnectCleanup(game, socket.id);
        } else {
          scheduleHostReconnectCleanup(game, socket.id);
          io.to(game.pin).emit('hostReconnecting', {
            reconnectGraceMs: timingsFor(socket.id).hostReconnectMs
          });
        }
      } else {
        const player = players.getPlayer(socket.id);
        if (player) {
          const hostId = player.hostId;
          const hostGame = games.getGame(hostId);
          if (hostGame) {
            const pin = hostGame.pin;
            logger.debug('Alumno desconectado', { tag: 'socket-disconnect', pin, hostId, playerId: socket.id, reason });
            // gracia: no expulsar al instante, esperar unos segundos por si reanuda.
            // El cliente ya usa el valor por defecto y lo recibe en join/rejoin.
            setTimeout(() => {
              const stillMissing = players.getPlayer(socket.id);
              if (stillMissing) {
                // El anfitrión puede haber reconectado con otro socket durante el margen: vale el id actual.
                const hostId = stillMissing.hostId;
                players.removePlayer(socket.id);
                logger.info('Jugador eliminat tras el marge de reconnexió', { tag: 'player-leave', pin, hostId, playerId: socket.id });
                const playersInGame = players.getPlayers(hostId);
                io.to(pin).emit('updatePlayerLobby', playersInGame);
                io.to(hostId).emit('updatePlayerLobby', playersInGame);
                io.to(pin).emit('playersUpdated', playersInGame.length);
                // Si la pregunta sigue activa y ya respondieron todos los restantes, avanzar
                updateAnsweredCount(games.getGame(hostId));
              }
            }, timingsFor(hostId).playerReconnectMs);
            socket.leave(pin);
          }
        }
      }
      logGames('disconnect');
    });

    socket.on('getScore', () => {
      const player = players.getPlayer(socket.id);
      if (!player) {
        rejectWithoutGame(socket);
        return;
      }
      socket.emit('newScore', player.gameData.score);
    });

    socket.on('time', () => {
      // Scoring is computed on playerAnswer using server time.
    });

    // Solo el anfitrión (su socket es el id de la partida): pide el estado de respuesta de la pregunta actual.
    socket.on('getAnswerStatus', () => {
      const game = games.getGame(socket.id);
      if (!game || !game.gameData) return;
      socket.emit('answerStatus', buildAnswerStatus(players.getPlayers(socket.id), game.gameData.question, leftListOf(game, players.getPlayers(socket.id))));
    });

    // Solo el anfitrión: pausa o tiempo restante del temporizador, para que los alumnos lo sigan.
    socket.on('timerSync', (data) => {
      const game = games.getGame(socket.id);
      if (!game || !game.gameData) return;
      // Partida pausada: no se aceptan respuestas ni avance mientras dure la pausa.
      setGamePaused(game, !!(data && data.paused));
      const time = Math.max(0, Math.min(600, Math.round(Number(data && data.time) || 0)));
      setTimerClock(game, time);
      io.to(game.pin).emit('timerSync', { time, paused: !!(data && data.paused) });
      // Durante la pausa puede haber salido quien faltaba por responder.
      if (!game.paused) updateAnsweredCount(game);
    });

    // Solo el anfitrión de la partida puede expulsar a un alumno (issue #29).
    // Se bloquea su token y su nombre, y se le avisa solo a él.
    socket.on('kick-player', (data) => {
      const game = games.getGame(socket.id);
      const target = players.getPlayer(data && data.playerId);
      if (!game || !target || target.hostId !== socket.id) return;
      recordKick(game, target);
      players.removePlayer(target.playerId);
      const targetSocket = io.sockets.sockets.get(target.playerId);
      if (targetSocket) targetSocket.leave(game.pin);
      io.to(target.playerId).emit('kicked');
      const playersInGame = players.getPlayers(socket.id);
      io.to(game.pin).emit('updatePlayerLobby', playersInGame);
      io.to(socket.id).emit('updatePlayerLobby', playersInGame);
      io.to(game.pin).emit('playersUpdated', playersInGame.length);
      if (game.gameData) {
        io.to(socket.id).emit('answerStatus', buildAnswerStatus(playersInGame, game.gameData.question, leftListOf(game, playersInGame)));
      }
      io.to(socket.id).emit('kickedList', listKicked(game));
      updateAnsweredCount(game);
      logger.info('Jugador expulsat per l\'amfitrió', { tag: 'player-kick', pin: game.pin, hostId: socket.id, playerId: target.playerId, ...quizFields(game) });
    });

    // Solo el anfitrión: lista de expulsados (sin tokens) y desbloqueo de uno de ellos.
    // Solo el anfitrión: cancela la partida (tras confirmar en la pantalla). Se cierra para todos.
    socket.on('cancelGame', () => {
      const game = games.getGame(socket.id);
      if (!game) return;
      const pin = game.pin;
      stopAutoAdvance(game);
      if (game.cleanupTimer) clearTimeout(game.cleanupTimer);
      games.removeGame(socket.id);
      players.getPlayers(socket.id).forEach((p) => players.removePlayer(p.playerId));
      io.to(pin).emit('hostDisconnect');
      socket.emit('gameCancelled');
      logger.info('Partida cancel·lada per l\'amfitrió', { tag: 'game-cancel', pin, hostId: socket.id, ...quizFields(game) });
    });

    // Solo el anfitrión: ampliación de tiempos de esta partida (issue #13). Vacío = mínimos.
    // Solo afecta a temporizadores que se programen después.
    socket.on('setGameTimings', (data) => {
      const game = games.getGame(socket.id);
      if (!game) return;
      game.timingOverrides = normalizeTimings(data);
    });

    // Solo el anfitrión: nombres aleatorios para el alumnado (feature 12). Se puede cambiar en el lobby
    // mientras no haya ningún alumno unido.
    socket.on('setRandomNames', (data) => {
      const game = games.getGame(socket.id);
      if (!game) return;
      if (players.getPlayers(socket.id).length > 0) return;
      game.randomNames = !!(data && data.enabled);
    });

    socket.on('getKickedList', () => {
      const game = games.getGame(socket.id);
      if (!game) return;
      socket.emit('kickedList', listKicked(game));
    });

    // El alumnado sale de la partida (con confirmación en su pantalla): se le quita de la lista del anfitrión.
    socket.on('playerLeave', () => {
      const player = players.getPlayer(socket.id);
      if (!player) return;
      const hostId = player.hostId;
      const hostGame = games.getGame(hostId);
      if (hostGame) {
        // Lista de abandonos del anfitrión (aparte de los expulsados). Sin tokens.
        hostGame.leftPlayers = (hostGame.leftPlayers || []).filter((l) => l.id !== socket.id);
        hostGame.leftPlayers.push({ id: socket.id, name: player.name, icon: player.icon || '', token: player.token || '' });
      }
      if (player.token) players.tokens.delete(player.token);
      players.removePlayer(socket.id);
      socket.leave(hostGame ? hostGame.pin : '');
      if (hostGame) {
        const playersInGame = players.getPlayers(hostId);
        io.to(hostGame.pin).emit('updatePlayerLobby', playersInGame);
        io.to(hostId).emit('updatePlayerLobby', playersInGame);
        io.to(hostId).emit('answerStatus', buildAnswerStatus(playersInGame, hostGame.gameData ? hostGame.gameData.question : 0, leftListOf(hostGame, playersInGame)));
        updateAnsweredCount(hostGame);
        logger.info('Alumne ha sortit de la partida', { tag: 'player-leave', pin: hostGame.pin, hostId, playerId: socket.id, ...quizFields(hostGame) });
      }
      socket.emit('playerLeft');
    });

    socket.on('unkick-player', (data) => {
      const game = games.getGame(socket.id);
      if (!game) return;
      if (unkick(game, data && data.id)) {
        logger.info('Expulsió retirada per l\'amfitrió', { tag: 'player-unkick', pin: game.pin, hostId: socket.id, ...quizFields(game) });
      }
      socket.emit('kickedList', listKicked(game));
    });

    socket.on('timeUp', async () => {
      const game = games.getGame(socket.id);
      if (!game) {
        rejectWithoutGame(socket);
        return;
      }
      // Aviso tardío de la pregunta anterior: la siguiente aún está en la cuenta atrás o en el vídeo.
      if (game.gameData.questionPending || game.gameData.questionLearning) return;
      game.gameData.questionLive = false;
      const gameQuestion = game.gameData.question;

      try {
        const questions = game.gameData.questions || [];
        const current = questions[gameQuestion - 1];
        if (!current) {
          socket.emit('noGameFound');
          return;
        }
        emitQuestionOverPayloadDeferred(game);
        scheduleGameCleanup(socket.id, timingsFor(socket.id).inactivityMs);
      } catch (err) {
        logger.error('timeUp error', { tag: 'timeUp', ...errFields(err) });
        socket.emit('noGameFound');
      }
    });

    socket.on('requestDbNames', async () => {
      try {
        const collection = await getGamesCollection();
        const res = await collection.find().project({ questions: 0 }).toArray();
        const filtered = selectQuizzesForUser(res, socket.user);
        socket.emit('gameNamesData', filtered);
      } catch (err) {
        logger.error('requestDbNames error', { tag: 'requestDbNames', ...errFields(err) });
        socket.emit('gameNamesData', []);
      }
    });
  };
};
