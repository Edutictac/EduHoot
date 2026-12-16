const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Players } = require('../../server/utils/players');
const { closeInactiveGame } = require('../../server/services/liveClose');

function setup(extraGameData = {}) {
  const players = new Players();
  players.addPlayer('h1', 'a', 'Ana', { score: 5 }, '', 'tA');
  players.addPlayer('h1', 'b', 'Biel', { score: 9 }, '', 'tB');
  players.removePlayer('b'); // Biel se desconectó antes del cierre
  const game = { pin: 1, hostId: 'h1', gameData: { historyId: 'abc', ...extraGameData } };
  const calls = [];
  return { players, game, calls, cache: (g, list) => calls.push(list.map((p) => p.name)) };
}

test('el informe por inactividad incluye a quien se desconectó antes y limpia sus instantáneas', () => {
  const { players, game, calls, cache } = setup();
  assert.equal(closeInactiveGame({ game, players, cacheFinishedSessionReport: cache }), true);
  assert.deepEqual(calls, [['Ana', 'Biel']]);
  assert.equal(players.departedOf('h1').length, 0);
});

test('no duplica a quien volvió a entrar con el mismo id', () => {
  const { players, game, calls, cache } = setup();
  players.addPlayer('h1', 'b', 'Biel', { score: 12 }, '', 'tB2'); // vuelve con el mismo playerId
  closeInactiveGame({ game, players, cacheFinishedSessionReport: cache });
  assert.deepEqual(calls[0].slice().sort(), ['Ana', 'Biel']);
});

test('no cierra nada si la partida no tiene registro o ya terminó', () => {
  const a = setup(); delete a.game.gameData.historyId;
  assert.equal(closeInactiveGame({ game: a.game, players: a.players, cacheFinishedSessionReport: a.cache }), false);
  const b = setup({ selfPacedEnded: true });
  assert.equal(closeInactiveGame({ game: b.game, players: b.players, cacheFinishedSessionReport: b.cache }), false);
  assert.equal(a.calls.length + b.calls.length, 0);
});

test('la partida cerrada por inactividad también suma a las estadísticas de la biblioteca, con quien salió antes', () => {
  const { players, game, cache } = setup({ gameid: 146 });
  const stats = [];
  closeInactiveGame({ game, players, cacheFinishedSessionReport: cache, incrementQuizStats: (id, n) => stats.push([id, n]) });
  assert.deepEqual(stats, [[146, 2]]);
});
