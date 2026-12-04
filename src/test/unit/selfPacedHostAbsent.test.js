const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const createGameHelpers = require('../../server/sockets/gameHelpers');
const { LiveGames } = require('../../server/utils/liveGames');
const { Players } = require('../../server/utils/players');

function setup(mode) {
  const games = new LiveGames();
  const players = new Players();
  const emitted = [];
  const io = { to: () => ({ emit: (name) => emitted.push(name) }) };
  const helpers = createGameHelpers({ io, games, players, cleanImportedText: (s) => s });
  const game = games.addGame(11111, 'h1', true, { options: { mode } });
  game.gameOver = false;
  return { games, helpers, game, emitted };
}

test('«A su ritmo» lanzada sigue viva cuando el anfitrión se va', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { games, helpers, game, emitted } = setup('selfPaced');
    assert.equal(helpers.isSelfPacedRunning(game), true);
    helpers.scheduleHostReconnectCleanup(game, 'h1');
    mock.timers.tick(60 * 60 * 1000);
    assert.ok(games.getGameByPin(11111), 'la partida no se borra');
    assert.equal(emitted.includes('hostDisconnect'), false);
  } finally { mock.timers.reset(); }
});

test('una partida en directo sí se borra pasado el margen de reconexión', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { games, helpers, game, emitted } = setup('live');
    assert.equal(helpers.isSelfPacedRunning(game), false);
    helpers.scheduleHostReconnectCleanup(game, 'h1');
    mock.timers.tick(10 * 60 * 1000);
    assert.equal(games.getGameByPin(11111), undefined);
    assert.ok(emitted.includes('hostDisconnect'));
  } finally { mock.timers.reset(); }
});

test('«A su ritmo» terminada o en el lobby no cuenta como en curso', () => {
  const { helpers, game } = setup('selfPaced');
  game.gameOver = true;
  assert.equal(helpers.isSelfPacedRunning(game), false);
  game.gameOver = false; game.gameLive = false;
  assert.equal(helpers.isSelfPacedRunning(game), false);
});
