const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ObjectId } = require('mongodb');
const createGameHistoryService = require('../../server/services/gameHistory');

// Colección simulada con updateOne (upsert), insertOne, find y findOne; admite {$ne} en los filtros.
function fakeCollection() {
  const docs = [];
  const eq = (v, f) => (f && typeof f === 'object' && '$ne' in f ? String(v) !== String(f.$ne) : String(v) === String(f));
  const matches = (d, filter) => Object.keys(filter).every((k) => eq(d[k], filter[k]));
  return {
    docs, matches,
    async insertOne(doc) { const full = { _id: new ObjectId(), ...doc }; docs.push(full); return { insertedId: full._id }; },
    async updateOne(filter, update, opts) {
      let doc = docs.find((d) => matches(d, filter));
      if (!doc) {
        if (!(opts && opts.upsert)) return { matchedCount: 0 };
        doc = { _id: filter._id };
        docs.push(doc);
      }
      Object.assign(doc, update.$set || {});
      for (const k of Object.keys(update.$unset || {})) delete doc[k];
      return { matchedCount: 1 };
    },
    find(filter) {
      const list = docs.filter((d) => matches(d, filter)).map((d) => ({ ...d }));
      const chain = { sort: () => chain, limit: () => chain, toArray: async () => list };
      return chain;
    },
    async findOne(filter) { return docs.find((d) => matches(d, filter)) || null; }
  };
}

const mkGame = () => ({ pin: 24680, gameData: { gameid: 3, quizName: 'Mates', ownerUserId: 'u1', totalQuestions: 10, options: { mode: 'selfPaced' } } });
const mkPlayers = () => [
  { name: 'Ana', gameData: { sp: { finished: true } } },
  { name: 'Biel', gameData: { sp: { finished: false } } }
];

test('una partida en curso aparece en el listado con su avance y sin caducidad', async () => {
  const col = fakeCollection();
  const svc = createGameHistoryService({ getGameHistoryCollection: async () => col });
  const game = mkGame();
  assert.equal(await svc.recordRunningGame({ game, players: mkPlayers() }), true);
  assert.ok(game.gameData.historyId, 'la partida recuerda el id de su registro');
  const [item] = await svc.listForOwner('u1');
  assert.equal(item.status, 'running');
  assert.equal(item.finishedAt, null);
  assert.equal(item.expiresAt, null);
  assert.deepEqual(item.progress, { players: 2, finished: 1, total: 10 });
});

test('actualizar el avance no duplica el registro', async () => {
  const col = fakeCollection();
  const svc = createGameHistoryService({ getGameHistoryCollection: async () => col });
  const game = mkGame();
  await svc.recordRunningGame({ game, players: mkPlayers() });
  await svc.recordRunningGame({ game, players: mkPlayers().concat([{ name: 'Cris', gameData: {} }]) });
  assert.equal(col.docs.length, 1);
  assert.equal(col.docs[0].playersCount, 3);
});

test('al acabar se completa el mismo registro (terminada, con informe y caducidad)', async () => {
  const col = fakeCollection();
  const svc = createGameHistoryService({ getGameHistoryCollection: async () => col });
  const game = mkGame();
  await svc.recordRunningGame({ game, players: mkPlayers() });
  await svc.recordFinishedGame({ game, csv: 'RESUMEN FINAL\n', playersCount: 2, icons: { Ana: '🐱' } });
  assert.equal(col.docs.length, 1);
  const [item] = await svc.listForOwner('u1');
  assert.equal(item.status, 'finished');
  assert.ok(item.finishedAt && item.expiresAt);
  assert.equal(col.docs[0].progress, undefined);
});

test('las en curso van primero y no tienen informe', async () => {
  const col = fakeCollection();
  const svc = createGameHistoryService({ getGameHistoryCollection: async () => col });
  await svc.recordFinishedGame({ game: { pin: 1, gameData: { gameid: 1, quizName: 'Vieja', ownerUserId: 'u1', options: { mode: 'live' } } }, csv: 'x', playersCount: 1, icons: {} });
  const running = mkGame();
  await svc.recordRunningGame({ game: running, players: mkPlayers() });
  const list = await svc.listForOwner('u1');
  assert.deepEqual(list.map((i) => i.status), ['running', 'finished']);
  assert.equal(await svc.csvForOwner('u1', list[0].id), null);
  const res = await svc.resultsForOwner('u1', list[0].id);
  assert.equal(res.status, 'running');
  assert.deepEqual(res.players, []);
});

test('una partida de un usuario anónimo no se registra en curso', async () => {
  const col = fakeCollection();
  const svc = createGameHistoryService({ getGameHistoryCollection: async () => col });
  const game = mkGame(); game.gameData.ownerUserId = '';
  assert.equal(await svc.recordRunningGame({ game, players: [] }), false);
  assert.equal(col.docs.length, 0);
});

test('borrar una partida en curso no la recrea con el siguiente avance', async () => {
  const collection = fakeCollection();
  collection.deleteOne = async (filter) => {
    const k = collection.docs.findIndex((d) => collection.matches(d, filter));
    if (k >= 0) collection.docs.splice(k, 1);
    return { deletedCount: k >= 0 ? 1 : 0 };
  };
  const svc = createGameHistoryService({ getGameHistoryCollection: async () => collection });
  const game = mkGame();
  await svc.recordRunningGame({ game, players: mkPlayers() });
  assert.equal(collection.docs.length, 1);
  assert.equal(await svc.deleteForOwner('u1', game.gameData.historyId), true);
  assert.equal(collection.docs.length, 0);
  // El alumnado sigue avanzando: el registro borrado no reaparece.
  await svc.recordRunningGame({ game, players: mkPlayers() });
  assert.equal(collection.docs.length, 0);
});

test('administración: listForOwner con all trae las partidas de todos con el nombre del propietario', async () => {
  const collection = fakeCollection();
  const users = {
    find: () => ({ toArray: async () => [{ _id: new ObjectId('64b7f0c2a1b2c3d4e5f60718'), nickname: 'Marta' }] })
  };
  const svc = createGameHistoryService({ getGameHistoryCollection: async () => collection, getUsersCollection: async () => users });
  const ownerA = '64b7f0c2a1b2c3d4e5f60718';
  collection.docs.push(
    { _id: new ObjectId(), ownerId: ownerA, pin: '1', quizName: 'A', mode: 'live', status: 'finished', playersCount: 1, finishedAt: new Date('2026-12-01') },
    { _id: new ObjectId(), ownerId: 'otro', pin: '2', quizName: 'B', mode: 'live', status: 'finished', playersCount: 1, finishedAt: new Date('2026-12-02') }
  );
  const mine = await svc.listForOwner('otro');
  assert.deepEqual(mine.map((g) => g.quizName), ['B']);
  assert.equal('ownerName' in mine[0], false);
  const all = await svc.listForOwner('otro', { all: true });
  assert.deepEqual(all.map((g) => g.quizName).sort(), ['A', 'B']);
  assert.equal(all.find((g) => g.quizName === 'A').ownerName, 'Marta');
  // Borrado con ownerId null (administración): sin filtro de propietario; un usuario normal no puede borrar lo ajeno.
  collection.deleteOne = async (filter) => {
    const k = collection.docs.findIndex((d) => collection.matches(d, filter));
    if (k >= 0) collection.docs.splice(k, 1);
    return { deletedCount: k >= 0 ? 1 : 0 };
  };
  const id = String(collection.docs[0]._id);
  assert.equal(await svc.deleteForOwner('otro', id), false);
  assert.equal(await svc.deleteForOwner(null, id), true);
});

test('una partida borrada desde «Partidas» no se recrea ni al terminar', async () => {
  const collection = fakeCollection();
  const svc = createGameHistoryService({ getGameHistoryCollection: async () => collection });
  const game = mkGame();
  await svc.recordRunningGame({ game, players: mkPlayers() });
  collection.docs.length = 0; // borrada
  game.gameData.historyDeleted = true; // la ruta de borrado lo marca en la partida en memoria
  assert.equal(await svc.recordRunningGame({ game, players: mkPlayers() }), false);
  assert.equal(await svc.recordFinishedGame({ game, csv: 'x', playersCount: 2, icons: {} }), false);
  assert.equal(collection.docs.length, 0);
});

test('una escritura en vuelo que termina tras el borrado no deja la partida recreada', async () => {
  const collection = fakeCollection();
  collection.deleteOne = async (filter) => {
    const k = collection.docs.findIndex((d) => collection.matches(d, filter));
    if (k >= 0) collection.docs.splice(k, 1);
    return { deletedCount: k >= 0 ? 1 : 0 };
  };
  const game = mkGame();
  // El primer registro entra y, mientras su updateOne está en vuelo, «Partidas» marca la partida como borrada.
  const realUpdate = collection.updateOne.bind(collection);
  collection.updateOne = async (...args) => {
    const out = await realUpdate(...args); // el documento se crea...
    game.gameData.historyDeleted = true;    // ...y la marca llega después, justo antes de volver
    return out;
  };
  const saved = await createGameHistoryService({ getGameHistoryCollection: async () => collection }).recordRunningGame({ game, players: mkPlayers() });
  assert.equal(saved, false);
  assert.equal(collection.docs.length, 0, 'el documento recreado se vuelve a borrar');
});

test('si el primer guardado falla por un error transitorio, el reintento sigue creando el registro', async () => {
  const collection = fakeCollection();
  const realUpdate = collection.updateOne.bind(collection);
  let fail = true;
  collection.updateOne = async (...args) => { if (fail) { fail = false; throw new Error('Mongo transitorio'); } return realUpdate(...args); };
  const svc = createGameHistoryService({ getGameHistoryCollection: async () => collection });
  const game = mkGame();
  await assert.rejects(() => svc.recordRunningGame({ game, players: mkPlayers() }), /transitorio/);
  assert.equal(game.gameData.historyId, undefined, 'el id no se fija hasta que el upsert termina bien');
  assert.equal(await svc.recordRunningGame({ game, players: mkPlayers() }), true);
  assert.equal(collection.docs.length, 1);
  assert.equal(String(collection.docs[0]._id), game.gameData.historyId);
});
