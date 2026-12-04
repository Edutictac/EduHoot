const test = require('node:test');
const assert = require('node:assert/strict');
const { quizFields } = require('../../server/logger');

test('quizFields: partida en directo por defecto', () => {
  assert.deepEqual(quizFields({ gameData: { gameid: 7, quizName: 'Q' } }), {
    quizId: 7, quizName: 'Q', gameMode: 'live', ghostMode: false, timeAttack: false, autoAdvanceSec: 0
  });
});

test('quizFields: «A su ritmo» con fantasma, Time Attack y avance', () => {
  const out = quizFields({ gameData: { gameid: 1, quizName: 'Q', options: { mode: 'selfPaced', ghostMode: true, timeAttack: true, autoAdvanceSec: 15 } } });
  assert.equal(out.gameMode, 'selfPaced');
  assert.equal(out.ghostMode, true);
  assert.equal(out.timeAttack, true);
  assert.equal(out.autoAdvanceSec, 15);
});

test('quizFields: sin partida devuelve vacío', () => {
  assert.deepEqual(quizFields(null), {});
  assert.deepEqual(quizFields({}), {});
});
