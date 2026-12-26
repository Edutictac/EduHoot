const { test } = require('node:test');
const assert = require('node:assert/strict');
const { LiveGames } = require('../../server/utils/liveGames');
const { Players } = require('../../server/utils/players');
const { createLiveGameStore, isPersistable, snapshotOf } = require('../../server/services/liveGameStore');

// Colección falsa de Mongo: guarda documentos por pin.
function fakeCollection() {
  const docs = new Map();
  return {
    docs,
    updateOne: async (filter, update) => { docs.set(filter.pin, { ...(docs.get(filter.pin) || {}), ...update.$set }); },
    deleteOne: async (filter) => { docs.delete(filter.pin); },
    find: () => ({ toArray: async () => [...docs.values()] })
  };
}

function setup() {
  const games = new LiveGames();
  const players = new Players();
  const col = fakeCollection();
  const store = createLiveGameStore({ games, players, getCollection: async () => col, debounceMs: 5 });
  const game = games.addGame(12345, 'host1', true, {
    gameid: 7, ownerUserId: 'u1', quizName: 'Quiz', question: 1, questions: [{ question: 'q', answers: ['a', 'b'] }],
    options: { mode: 'selfPaced', timeAttack: true }, autoAdvance: { timer: setTimeout(() => {}, 0) }
  });
  players.addPlayer('host1', 'sock1', 'Ana', { score: 1000, sp: { index: 1, answered: true, ta: { minutes: 5, deadline: 99 } } }, '🐱', 'tokA');
  return { games, players, col, store, game };
}

test('solo se guardan las partidas «A su ritmo» ya lanzadas', () => {
  const { game } = setup();
  assert.equal(isPersistable(game), true);
  assert.equal(isPersistable({ ...game, gameLive: false }), false);
  assert.equal(isPersistable({ ...game, gameData: { options: { mode: 'live' } } }), false);
  assert.equal(isPersistable(null), false);
});

test('la copia no incluye temporizadores y recoge a los alumnos', () => {
  const { game, players } = setup();
  const snap = snapshotOf(game, players.getPlayers('host1'));
  assert.equal('autoAdvance' in snap.gameData, false);
  assert.deepEqual(snap.players.map((p) => [p.name, p.token, p.icon]), [['Ana', 'tokA', '🐱']]);
  JSON.stringify(snap); // serializable
});

test('guardar, recuperar tras un reinicio y olvidar', async () => {
  const { game, col, store } = setup();
  await store.saveNow(game);
  assert.equal(col.docs.size, 1);
  assert.equal(col.docs.get('12345').ownerUserId, 'u1');

  // «Reinicio»: memoria nueva, misma base de datos.
  const games2 = new LiveGames();
  const players2 = new Players();
  const store2 = createLiveGameStore({ games: games2, players: players2, getCollection: async () => col });
  const restoredGames = [];
  assert.equal(await store2.restoreAll((g) => restoredGames.push(g)), 1);
  const g = games2.getGameByPin('12345');
  assert.equal(g.restored, true);
  assert.equal(g.gameLive, true);
  assert.equal(g.gameData.quizName, 'Quiz');
  assert.equal(restoredGames.length, 1);
  const p = players2.getByToken('tokA');
  assert.equal(p.name, 'Ana');
  assert.equal(p.hostId, g.hostId, 'el alumno cuelga del anfitrión provisional');
  assert.ok(!g.hostId.includes('12345'), 'el hostId provisional no se puede deducir del PIN');
  assert.deepEqual(p.gameData.sp.ta, { minutes: 5, deadline: 99 });

  await store2.forget(12345);
  assert.equal(col.docs.size, 0);
});

test('los tiempos elegidos por el anfitrión sobreviven a un reinicio', async () => {
  const { game, col, store } = setup();
  game.timingOverrides = { inactivityMin: 45 };
  await store.saveNow(game);
  const games2 = new LiveGames();
  const store2 = createLiveGameStore({ games: games2, players: new Players(), getCollection: async () => col });
  await store2.restoreAll();
  assert.deepEqual(games2.getGameByPin('12345').timingOverrides, { inactivityMin: 45 });
});

test('touch funde varias llamadas en un guardado y no guarda partidas en vivo', async () => {
  const { game, col, store, games } = setup();
  let saves = 0;
  const orig = col.updateOne;
  col.updateOne = async (...a) => { saves += 1; return orig(...a); };
  store.touch(game); store.touch(game); store.touch(game);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(saves, 1);
  const live = games.addGame(99999, 'h2', true, { options: { mode: 'live' } });
  store.touch(live);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(saves, 1);
});

test('LiveGames avisa al quitar una partida (para borrar su copia)', () => {
  const { games, game } = setup();
  const removed = [];
  games.onRemove = (g) => removed.push(g.pin);
  games.removeGame('host1');
  assert.deepEqual(removed, [game.pin]);
});

// ---- Revisión de Copilot (PR #2): persistencia más robusta ----

test('las partidas anónimas (sin cuenta) no se guardan', async () => {
  const { game, col, store } = setup();
  game.gameData.ownerUserId = '';
  assert.equal(isPersistable(game), false);
  assert.equal(await store.saveNow(game), false);
  assert.equal(col.docs.size, 0);
});

test('expulsados y quien salió sobreviven a un reinicio', async () => {
  const { game, col, store } = setup();
  game.kicked = [{ id: 'x', token: 'tokK', name: 'Pepe' }];
  game.leftPlayers = [{ id: 'y', name: 'Luis', icon: '', token: 'tokL' }];
  await store.saveNow(game);
  const games2 = new LiveGames();
  const store2 = createLiveGameStore({ games: games2, players: new Players(), getCollection: async () => col });
  await store2.restoreAll();
  const g = games2.getGameByPin('12345');
  assert.deepEqual(g.kicked, [{ id: 'x', token: 'tokK', name: 'Pepe' }]);
  assert.deepEqual(g.leftPlayers.map((l) => l.name), ['Luis']);
});

test('los guardados de una partida no se solapan: el último estado es el que queda', async () => {
  const { game, col, store } = setup();
  const orig = col.updateOne;
  let running = 0;
  let maxRunning = 0;
  col.updateOne = async (filter, update, opts) => {
    running += 1; maxRunning = Math.max(maxRunning, running);
    await new Promise((r) => setTimeout(r, 30));
    await orig(filter, update, opts);
    running -= 1;
  };
  game.gameData.question = 1;
  const a = store.saveNow(game);
  game.gameData.question = 2;
  const b = store.saveNow(game);
  await Promise.all([a, b]);
  assert.equal(maxRunning, 1, 'nunca dos escrituras a la vez');
  assert.equal(JSON.parse(col.docs.get('12345').state).gameData.question, 2);
});

test('olvidar con un guardado en curso no resucita el documento', async () => {
  const { game, col, store } = setup();
  const orig = col.updateOne;
  col.updateOne = async (...a) => { await new Promise((r) => setTimeout(r, 40)); return orig(...a); };
  const saving = store.saveNow(game);
  const forgetting = store.forget(12345);
  await Promise.all([saving, forgetting]);
  assert.equal(col.docs.size, 0);
  // Y una vez olvidada, ya no vuelve a guardarse.
  assert.equal(await store.saveNow(game), false);
  assert.equal(col.docs.size, 0);
});

test('una copia de una partida terminada se descarta al arrancar', async () => {
  const { game, col, store } = setup();
  await store.saveNow(game);
  const doc = col.docs.get('12345');
  col.docs.set('12345', { ...doc, state: JSON.stringify({ ...JSON.parse(doc.state), gameOver: true }) });
  const games2 = new LiveGames();
  const store2 = createLiveGameStore({ games: games2, players: new Players(), getCollection: async () => col });
  assert.equal(await store2.restoreAll(), 0);
  assert.equal(games2.getGameByPin('12345'), undefined);
  assert.equal(col.docs.size, 0);
});

test('una partida terminada ya no es persistible', () => {
  const { game } = setup();
  game.gameOver = true;
  assert.equal(isPersistable(game), false);
});

test('nombres aleatorios y alumnado que salió sobreviven a un reinicio', async () => {
  const { game, col, store, players } = setup();
  game.randomNames = true;
  players.addPlayer('host1', 'sockX', 'Luis', { score: 500, sp: { index: 2 } }, '🐶', 'tokL');
  players.removePlayer('sockX'); // pasa a «departed»
  await store.saveNow(game);
  const games2 = new LiveGames();
  const players2 = new Players();
  const store2 = createLiveGameStore({ games: games2, players: players2, getCollection: async () => col });
  await store2.restoreAll();
  const g = games2.getGameByPin('12345');
  assert.equal(g.randomNames, true);
  const departed = players2.departedOf(g.hostId);
  assert.deepEqual(departed.map((d) => [d.name, d.gameData.score]), [['Luis', 500]]);
  assert.equal(departed[0].hostId, g.hostId);
});

test('forget con la partida ya fuera de `games` la marca cerrada y un guardado tardío no recrea el documento', async () => {
  const { games, col, store, game } = setup();
  await store.saveNow(game);
  assert.equal(col.docs.size, 1);
  games.removeGame('host1'); // como hace la limpieza: la quita y después avisa
  await store.forget(game.pin, game);
  assert.equal(game.liveStoreClosed, true);
  assert.equal(col.docs.size, 0);
  assert.equal(await store.saveNow(game), false, 'un evento tardío no puede volver a guardarla');
  assert.equal(col.docs.size, 0);
});

test('flushAll guarda ya las partidas persistibles sin esperar al debounce', async () => {
  const { col, store, game } = setup();
  const slow = createLiveGameStore({ games: setup().games, players: new Players(), getCollection: async () => col, debounceMs: 60000 });
  store.touch(game); // guardado pendiente tras 5 ms
  assert.equal(col.docs.size, 0);
  assert.equal(await store.flushAll(), 1);
  assert.equal(col.docs.size, 1);
  assert.ok(slow.flushAll, 'flushAll existe en el store');
});

test('flushAll con una partida anónima o ya cerrada no guarda nada', async () => {
  const { games, col, store, game } = setup();
  game.liveStoreClosed = true;
  games.addGame(999, 'hostX', true, { gameid: 1, ownerUserId: '', options: { mode: 'selfPaced' } });
  assert.equal(await store.flushAll(), 0);
  assert.equal(col.docs.size, 0);
});
