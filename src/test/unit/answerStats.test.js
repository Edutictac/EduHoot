const test = require('node:test');
const assert = require('node:assert/strict');
const { avgSecondsOf } = require('../../server/services/answerStats');
const createHomework = require('../../server/services/homework');

test('el tiempo medio sale en segundos con un decimal y null sin respuestas con tiempo', () => {
  assert.equal(avgSecondsOf([{ elapsedMs: 3000 }, { elapsedMs: 4500 }]), 3.8);
  assert.equal(avgSecondsOf([]), null);
  assert.equal(avgSecondsOf([{ isCorrect: true }]), null);
});

test('el CSV de intentos sale un renglón por intento con los campos de W28', () => {
  const svc = createHomework({ getHomeworksCollection: () => null, getHomeworkAttemptsCollection: () => null, buildQuestions: () => [] });
  const csv = svc.attemptsCsvOf([{ name: 'Ana;B', attemptList: [
    { attemptNo: 1, finished: true, score: 1200.4, correctCount: 2, wrongCount: 1, unanswered: 0, streak: 2, avgSeconds: 3.4, finishedAt: null }
  ] }]);
  const [header, row] = csv.trim().split('\n');
  assert.equal(header, 'alumno;intento;terminado;puntuacion;aciertos;fallos;sinResponder;rachaMaxima;tiempoMedioSegundos;sumaTiempoSegundos;duracionRealSegundos;fecha');
  assert.equal(row, '"Ana;B";1;si;1200;2;1;0;2;3.4;;;');
});
