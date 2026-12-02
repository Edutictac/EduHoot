// Persistencia de las partidas «A su ritmo» en curso (fase 1 de W16): el estado de la partida y de cada
// alumno se guarda en MongoDB para que sobreviva a un reinicio del servidor (los despliegues del VPS lo
// reinician) y, más adelante, a la ausencia del anfitrión. En memoria sigue mandando `games`/`players`;
// la base de datos es solo una copia que se recarga al arrancar.
// El estado va como cadena JSON: así los nombres de campo del contenido no chocan con las reglas de Mongo.
const SAVE_DEBOUNCE_MS = 2000;

// Partida «A su ritmo» ya lanzada (en el lobby aún no hay nada que guardar).
function isPersistable(game) {
  return !!(game && game.gameLive && game.gameData && game.gameData.options && game.gameData.options.mode === 'selfPaced');
}

function snapshotOf(game, gamePlayers) {
  const { autoAdvance, ...gameData } = game.gameData; // temporizadores: no se serializan
  return {
    pin: game.pin,
    gameOver: !!game.gameOver,
    timingOverrides: game.timingOverrides || {}, // tiempos elegidos por el anfitrión (p. ej. inactividad)
    gameData,
    players: gamePlayers.map((p) => ({ name: p.name, icon: p.icon || '', token: p.token || '', gameData: p.gameData || {} }))
  };
}

// Reconstruye la partida en `games`/`players`. El anfitrión no está: hostId provisional hasta que vuelva
// (host-join-game reasigna el hostId de la partida y de sus jugadores buscándola por PIN).
function restoreSnapshot(snap, games, players) {
  const hostId = 'restored-' + snap.pin;
  const game = games.addGame(snap.pin, hostId, true, snap.gameData);
  game.gameOver = !!snap.gameOver;
  game.timingOverrides = snap.timingOverrides && typeof snap.timingOverrides === 'object' ? snap.timingOverrides : {};
  game.restored = true;
  game.hostDisconnectedAt = Date.now(); // el anfitrión no está
  snap.players.forEach((p, i) => players.addPlayer(hostId, 'restored-' + snap.pin + '-' + i, p.name, p.gameData, p.icon, p.token));
  return game;
}

function createLiveGameStore({ games, players, getCollection, logger, debounceMs = SAVE_DEBOUNCE_MS, onSaved }) {
  const timers = new Map(); // pin -> temporizador del guardado pendiente

  async function saveNow(game) {
    if (!isPersistable(game)) return false;
    // Registro en «Partidas» (antes de la copia: guarda el id del registro dentro de la partida).
    if (onSaved) {
      try { await onSaved(game, players.getPlayers(game.hostId)); } catch (err) {
        if (logger) logger.error('liveGameStore: no se pudo registrar en Partidas', { tag: 'live-store', pin: String(game.pin), error: err && err.message ? err.message : String(err) });
      }
    }
    const snap = snapshotOf(game, players.getPlayers(game.hostId));
    const collection = await getCollection();
    await collection.updateOne(
      { pin: String(game.pin) },
      { $set: {
        pin: String(game.pin),
        ownerUserId: String(game.gameData.ownerUserId || ''),
        savedAt: new Date(),
        state: JSON.stringify(snap)
      } },
      { upsert: true }
    );
    return true;
  }

  // Guarda sin bloquear el juego: varias llamadas seguidas se funden en un solo guardado.
  function touch(game) {
    if (!isPersistable(game)) return;
    const key = String(game.pin);
    if (timers.has(key)) return;
    const timer = setTimeout(() => {
      timers.delete(key);
      const current = games.getGameByPin(key);
      if (!current) return;
      saveNow(current).catch((err) => logger && logger.error('liveGameStore: no se pudo guardar', { tag: 'live-store', pin: key, error: err && err.message ? err.message : String(err) }));
    }, debounceMs);
    if (timer.unref) timer.unref();
    timers.set(key, timer);
  }

  async function forget(pin) {
    const key = String(pin);
    if (timers.has(key)) { clearTimeout(timers.get(key)); timers.delete(key); }
    const collection = await getCollection();
    await collection.deleteOne({ pin: key });
  }

  // Al arrancar: recarga las partidas guardadas. `onRestored(game)` deja programar su limpieza.
  async function restoreAll(onRestored) {
    const collection = await getCollection();
    const docs = await collection.find({}).toArray();
    let restored = 0;
    for (const doc of docs) {
      try {
        const snap = JSON.parse(doc.state);
        if (games.getGameByPin(snap.pin)) continue;
        const game = restoreSnapshot(snap, games, players);
        if (onRestored) onRestored(game);
        restored += 1;
      } catch (err) {
        if (logger) logger.error('liveGameStore: partida guardada ilegible', { tag: 'live-store', pin: doc && doc.pin, error: err && err.message ? err.message : String(err) });
      }
    }
    return restored;
  }

  return { touch, saveNow, forget, restoreAll };
}

module.exports = { createLiveGameStore, isPersistable, snapshotOf, restoreSnapshot, SAVE_DEBOUNCE_MS };
