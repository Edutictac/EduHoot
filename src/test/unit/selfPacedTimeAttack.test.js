const test = require('node:test');
const assert = require('node:assert/strict');
const sp = require('../../server/services/selfPaced');

const T0 = 1_000_000;
const MIN = 60000;
function makeGame(options) {
  return {
    gameData: {
      options: Object.assign({ mode: 'selfPaced', timePerQuestion: 20, timeAttack: true }, options),
      questions: [
        { question: 'a', type: 'quiz', answers: ['1', '2', '3', '4'], correct: 2 },
        { question: 'b', type: 'quiz', answers: ['1', '2', '3', '4'], correct: 1 }
      ]
    }
  };
}
const makePlayer = () => ({ gameData: { score: 0, streak: 0, bestStreak: 0, correctCount: 0, wrongCount: 0 } });

test('los minutos se limitan a 1–180 y por defecto son 10', () => {
  assert.equal(sp.normalizeMinutes(0), 1);
  assert.equal(sp.normalizeMinutes(999), 180);
  assert.equal(sp.normalizeMinutes('abc'), 10);
  assert.equal(sp.normalizeMinutes(5.4), 5);
});

test('el cronómetro arranca una sola vez y es por alumno', () => {
  const game = makeGame();
  const a = makePlayer();
  const b = makePlayer();
  sp.startTimeAttack(game, a, 5, T0);
  sp.startTimeAttack(game, a, 30, T0 + 1000); // no se puede cambiar después
  sp.startTimeAttack(game, b, 20, T0);
  assert.equal(sp.timeAttackOf(a).minutes, 5);
  assert.equal(sp.timeAttackOf(b).minutes, 20);
});

test('sin Time Attack no hay cronómetro', () => {
  const game = makeGame({ timeAttack: false });
  assert.equal(sp.startTimeAttack(game, makePlayer(), 5, T0), null);
});

test('acierto = 1000 puntos fijos, aunque se tarde', () => {
  const game = makeGame();
  const p = makePlayer();
  sp.startTimeAttack(game, p, 5, T0);
  sp.beginNext(game, p, T0);
  const res = sp.submitAnswer(game, p, 2, T0 + 90 * 1000); // 90 s > tiempo por pregunta
  assert.equal(res.ok, true);
  assert.equal(res.points, 1000);
  assert.equal(p.gameData.score, 1000);
});

test('la pregunta no caduca por sí sola; el reloj restante es el global', () => {
  const game = makeGame();
  const p = makePlayer();
  sp.startTimeAttack(game, p, 5, T0);
  sp.beginNext(game, p, T0);
  assert.equal(sp.expireQuestion(game, p, T0 + 4 * MIN), false);
  assert.equal(sp.remainingMs(game, p, T0 + MIN), 4 * MIN);
});

test('al vencer el plazo el alumno termina y la pregunta en pantalla no cuenta', () => {
  const game = makeGame();
  const p = makePlayer();
  sp.startTimeAttack(game, p, 1, T0);
  sp.beginNext(game, p, T0);
  assert.equal(sp.expireTimeAttack(game, p, T0 + MIN - 1), false);
  assert.equal(sp.expireTimeAttack(game, p, T0 + MIN), true);
  assert.equal(sp.ensureState(p).finished, true);
  assert.equal(p.gameData.wrongCount, 0);
  assert.equal(sp.expireTimeAttack(game, p, T0 + 2 * MIN), false); // ya había terminado
});

test('una respuesta que llega después del plazo (más el margen) se rechaza', () => {
  const game = makeGame();
  const p = makePlayer();
  sp.startTimeAttack(game, p, 1, T0);
  sp.beginNext(game, p, T0);
  const res = sp.submitAnswer(game, p, 2, T0 + MIN + sp.SELF_PACED_GRACE_MS + 1);
  assert.deepEqual(res, { ok: false, reason: 'timeout' });
});

test('el progreso del anfitrión incluye los minutos de cada alumno', () => {
  const game = makeGame();
  const p = makePlayer();
  assert.equal(sp.progressOf(game, p).taMinutes, undefined);
  sp.startTimeAttack(game, p, 7, T0);
  assert.equal(sp.progressOf(game, p).taMinutes, 7);
});
