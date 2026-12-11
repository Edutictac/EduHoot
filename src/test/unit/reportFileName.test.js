const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildReportFileName } = require('../../server/services/reportFileName');

const ms = Date.UTC(2026, 11, 11, 10, 30, 45);

test('el nom del CSV porta prefix, quiz, data i codi (NT27)', () => {
  assert.equal(buildReportFileName({ quizName: 'Repàs de Mates', pin: 'AB12', timestampMs: ms }), 'informe-repas-de-mates-20261211-103045-AB12.csv');
  assert.equal(buildReportFileName({ quizName: 'Repàs de Mates', pin: '12345', timestampMs: ms, prefix: 'partida' }), 'partida-repas-de-mates-20261211-103045-12345.csv');
  assert.equal(buildReportFileName({ quizName: 'Repàs de Mates', pin: 'AB12', timestampMs: ms, prefix: 'deure' }), 'deure-repas-de-mates-20261211-103045-AB12.csv');
  assert.equal(buildReportFileName({ quizName: '', pin: 'AB12', timestampMs: ms, prefix: 'intents' }), 'intents-20261211-103045-AB12.csv');
});
