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
