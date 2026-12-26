// Persistencia de las partidas «A su ritmo» en curso (fase 1 de W16): el estado de la partida y de cada
// alumno se guarda en MongoDB para que sobreviva a un reinicio del servidor (los despliegues del VPS lo
// reinician) y, más adelante, a la ausencia del anfitrión. En memoria sigue mandando `games`/`players`;
// la base de datos es solo una copia que se recarga al arrancar.
// El estado va como cadena JSON: así los nombres de campo del contenido no chocan con las reglas de Mongo.
const { randomUUID } = require('crypto');
const { errFields } = require('../logging/events');
const SAVE_DEBOUNCE_MS = 2000;

// Partida «A su ritmo» ya lanzada, con propietario con cuenta (en el lobby aún no hay nada que guardar).
// Las anónimas no se guardan: tras un reinicio no habría forma de comprobar quién es el anfitrión legítimo
// (el PIN lo conoce todo el alumnado). Una partida terminada o ya olvidada tampoco se vuelve a guardar.
function isPersistable(game) {
  return !!(game && game.gameLive && !game.gameOver && !game.liveStoreClosed && game.gameData
    && game.gameData.ownerUserId && game.gameData.options && game.gameData.options.mode === 'selfPaced');
}

function snapshotOf(game, gamePlayers, players = {}) {
  const { autoAdvance, ...gameData } = game.gameData; // temporizadores: no se serializan
  return {
    pin: game.pin,
    gameOver: !!game.gameOver,
    timingOverrides: game.timingOverrides || {}, // tiempos elegidos por el anfitrión (p. ej. inactividad)
    kicked: Array.isArray(game.kicked) ? game.kicked : [], // expulsados: no pueden volver tras un reinicio
    leftPlayers: Array.isArray(game.leftPlayers) ? game.leftPlayers : [], // quien salió: su nombre sigue bloqueado
    randomNames: !!game.randomNames, // nombres aleatorios: sin esto, tras un reinicio se admitirían nombres libres
    // Alumnado que salió o fue expulsado: sus resultados siguen contando en el informe final.
    departed: typeof players.departedOf === 'function' ? players.departedOf(game.hostId) : [],
    gameData,
    players: gamePlayers.map((p) => ({ name: p.name, icon: p.icon || '', token: p.token || '', gameData: p.gameData || {} }))
  };
}

// Reconstruye la partida en `games`/`players`. El anfitrión no está: hostId provisional hasta que vuelva
// (host-join-game reasigna el hostId de la partida y de sus jugadores buscándola por PIN).
function restoreSnapshot(snap, games, players) {
  // Al azar: con el hostId se descarga el informe, y el PIN lo conoce todo el alumnado.
  const hostId = 'restored-' + randomUUID();
  const game = games.addGame(snap.pin, hostId, true, snap.gameData);
  game.gameOver = !!snap.gameOver;
  game.timingOverrides = snap.timingOverrides && typeof snap.timingOverrides === 'object' ? snap.timingOverrides : {};
  if (Array.isArray(snap.kicked)) game.kicked = snap.kicked;
  if (Array.isArray(snap.leftPlayers)) game.leftPlayers = snap.leftPlayers;
  if (snap.randomNames) game.randomNames = true;
  if (Array.isArray(snap.departed) && snap.departed.length && players.departed) {
    players.departed.set(hostId, snap.departed.map((d) => ({ ...d, hostId })));
  }
  game.restored = true;
  game.hostDisconnectedAt = Date.now(); // el anfitrión no está
  snap.players.forEach((p, i) => players.addPlayer(hostId, 'restored-' + snap.pin + '-' + i, p.name, p.gameData, p.icon, p.token));
  return game;
}

function createLiveGameStore({ games, players, getCollection, logger, debounceMs = SAVE_DEBOUNCE_MS, onSaved }) {
  const timers = new Map(); // pin -> temporizador del guardado pendiente
  const chains = new Map(); // pin -> cola de operaciones (guardados y borrado) para que no se pisen

  // Guardados y borrado de una misma partida se ejecutan uno tras otro: un guardado lento no puede
  // sobrescribir uno más nuevo ni resucitar un documento borrado después.
  function enqueue(key, task) {
    const previous = chains.get(key) || Promise.resolve();
    const next = previous.catch(() => {}).then(task);
    chains.set(key, next);
    next.catch(() => {}).then(() => { if (chains.get(key) === next) chains.delete(key); });
    return next;
  }

  function saveNow(game) {
    if (!isPersistable(game)) return Promise.resolve(false);
    return enqueue(String(game.pin), () => save(game));
  }

  async function save(game) {
    if (!isPersistable(game)) return false; // pudo cerrarse mientras esperaba su turno
    // Registro en «Partidas» (antes de la copia: guarda el id del registro dentro de la partida).
    if (onSaved) {
      try { await onSaved(game, players.getPlayers(game.hostId)); } catch (err) {
        if (logger) logger.error('liveGameStore: no se pudo registrar en Partidas', { tag: 'live-store', pin: String(game.pin), ...errFields(err) });
      }
    }
    if (!isPersistable(game)) return false; // se cerró durante el registro en «Partidas»
    const snap = snapshotOf(game, players.getPlayers(game.hostId), players);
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
      saveNow(current).catch((err) => logger && logger.error('liveGameStore: no se pudo guardar', { tag: 'live-store', pin: key, ...errFields(err) }));
    }, debounceMs);
    if (timer.unref) timer.unref();
    timers.set(key, timer);
  }

  // `closedGame`: el objeto de la partida cuando ya no está en `games` (removeGame avisa tras quitarla).
  function forget(pin, closedGame) {
    const key = String(pin);
    if (timers.has(key)) { clearTimeout(timers.get(key)); timers.delete(key); }
    // Marca la partida en memoria como cerrada: ningún guardado pendiente puede recrear el documento.
    const game = closedGame || games.getGameByPin(key);
    if (game) game.liveStoreClosed = true;
    return enqueue(key, async () => {
      const collection = await getCollection();
      await collection.deleteOne({ pin: key });
    });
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
        // Una partida que ya había terminado no se reabre: se descarta su copia.
        if (snap.gameOver) { await collection.deleteOne({ pin: String(snap.pin) }); continue; }
        const game = restoreSnapshot(snap, games, players);
        if (onRestored) onRestored(game);
        restored += 1;
      } catch (err) {
        if (logger) logger.error('liveGameStore: partida guardada ilegible', { tag: 'live-store', pin: doc && doc.pin, ...errFields(err) });
      }
    }
    return restored;
  }

  // Parada del servidor: guarda ya las partidas persistibles, sin esperar al debounce (un despliegue reinicia el proceso).
  async function flushAll() {
    for (const [key, timer] of timers) { clearTimeout(timer); timers.delete(key); }
    const list = (games.games || []).filter(isPersistable);
    const results = await Promise.allSettled(list.map((g) => saveNow(g)));
    results.forEach((r, i) => {
      if (r.status === 'rejected' && logger) logger.error('liveGameStore: no se pudo guardar al parar', { tag: 'live-store', pin: String(list[i].pin), ...errFields(r.reason) });
    });
    return results.filter((r) => r.status === 'fulfilled' && r.value).length;
  }

  return { touch, saveNow, forget, restoreAll, flushAll };
}

module.exports = { createLiveGameStore, isPersistable, snapshotOf, restoreSnapshot, SAVE_DEBOUNCE_MS };
