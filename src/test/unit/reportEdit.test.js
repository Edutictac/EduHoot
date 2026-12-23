const test = require('node:test');
const assert = require('node:assert/strict');
const { renameInCsv, removeFromCsv, namesIn } = require('../../server/services/reportEdit');
const { parseReportResults } = require('../../server/services/reportResults');

const head = 'pin;quizId;quizNombre;preguntasTotales;posicion;alumno;puntuacionFinal;aciertos;fallos;sinResponder';
const CSV = [
  'RESUMEN FINAL', head + ';rachaMaxima;tiempoMedioSegundos;sumaTiempoSegundos',
  '1;7;"Quiz; con punto y coma";1;1;Ana;100;1;0;0;1;2;2', '1;7;"Quiz; con punto y coma";1;2;"Bru;no";0;0;1;0;0;3;3',
  '', head + ';preguntaNumero;tipo;enunciado;tiempoLimiteSegundos;respuestaJugador;respuestaCorrecta;resultado;tiempoRespuestaMs',
  '1;7;"Quiz; con punto y coma";1;1;Ana;100;1;0;0;1;quiz;"¿Qué ""es""?";20;B;B;correcta;2000',
  '1;7;"Quiz; con punto y coma";1;2;"Bru;no";0;0;1;0;1;quiz;"¿Qué ""es""?";20;A;B;incorrecta;3000'
].join('\n');

test('renombrar cambia el nombre en el resumen y en el detalle y respeta las comillas', () => {
  const out = renameInCsv(CSV, 'Bru;no', 'Berta');
  assert.deepEqual(parseReportResults(out.csv).players.map((p) => p.name), ['Ana', 'Berta']);
  assert.equal(parseReportResults(out.csv).players[1].answers.length, 1);
  assert.ok(out.csv.includes('"¿Qué ""es""?"'));
  assert.ok(!namesIn(out.csv).has('Bru;no'));
});

test('renombrar: nombre ocupado o inexistente', () => {
  assert.equal(renameInCsv(CSV, 'Ana', 'Bru;no').error, 'name-taken');
  assert.equal(renameInCsv(CSV, 'Zoe', 'X').error, 'not-found');
});

test('quitar a un participante renumera las posiciones y no toca al resto', () => {
  const out = removeFromCsv(CSV, 'Ana');
  const parsed = parseReportResults(out.csv);
  assert.deepEqual(parsed.players.map((p) => [p.position, p.name]), [[1, 'Bru;no']]);
  assert.equal(parsed.questions[0].correct, 0);
  assert.equal(out.remaining, 1);
  assert.equal(removeFromCsv(CSV, 'Zoe').error, 'not-found');
});

test('con un nombre repetido en un informe antiguo, la posición distingue a quién se cambia o se quita', () => {
  const dup = CSV.split('"Bru;no"').join('Ana');
  assert.equal(parseReportResults(dup).players.filter((p) => p.name === 'Ana').length, 2);
  const renamed = renameInCsv(dup, 'Ana', 'Ana B', 2);
  assert.deepEqual(parseReportResults(renamed.csv).players.map((p) => [p.position, p.name]), [[1, 'Ana'], [2, 'Ana B']]);
  assert.equal(parseReportResults(renamed.csv).players[1].answers.length, 1);
  // Sin posición se cambian las dos filas con ese nombre; con una posición que no existe, no se encuentra.
  assert.deepEqual(parseReportResults(renameInCsv(dup, 'Ana', 'Zoe').csv).players.map((p) => p.name), ['Zoe', 'Zoe']);
  assert.equal(renameInCsv(dup, 'Ana', 'Zoe', 9).error, 'not-found');
  const removed = removeFromCsv(dup, 'Ana', 1);
  assert.deepEqual(parseReportResults(removed.csv).players.map((p) => [p.position, p.name]), [[1, 'Ana']]);
  assert.equal(removed.remaining, 1);
});

test('el recuento de participantes son las filas del resumen, también con nombres repetidos', () => {
  const { countParticipants } = require('../../server/services/reportEdit');
  const dup = CSV.split('"Bru;no"').join('Ana');
  assert.equal(countParticipants(dup), 2);
  assert.equal(countParticipants(removeFromCsv(dup, 'Ana', 1).csv), 1);
  assert.equal(countParticipants(''), 0);
});
