const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCsv, diagnoseCsv, toQuestion } = require('../../server/importCsv');

const HEADER = 'tipo;pregunta;r1;r2;r3;r4;tiempo;correcta;imagen;video;texto;numero;tolerancia';
const ROW = 'quiz;Capital de Francia?;París;Roma;Madrid;Lisboa;20;1;;;;;';

test('CSV normal: sigue leyéndose igual', () => {
  const rows = parseCsv([HEADER, ROW].join('\n'));
  assert.equal(rows.length, 1);
  assert.equal(toQuestion(rows[0]).question, 'Capital de Francia?');
});

test('la IA envuelve el CSV en un bloque de código: se ignoran las vallas', () => {
  const rows = parseCsv(['```csv', HEADER, ROW, '```'].join('\n'));
  assert.equal(rows.length, 1);
});

test('la IA usa comas en vez de punto y coma: se detecta por la cabecera', () => {
  const comma = (l) => l.replace(/;/g, ',');
  const rows = parseCsv([comma(HEADER), comma(ROW)].join('\n'));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].r1, 'París');
});

test('con tabuladores también', () => {
  const tab = (l) => l.replace(/;/g, '\t');
  assert.equal(parseCsv([tab(HEADER), tab(ROW)].join('\n')).length, 1);
});

test('una coma dentro de un texto no cambia el separador «;»', () => {
  const rows = parseCsv([HEADER, 'quiz;¿Hola, qué tal?;a;b;c;d;20;1;;;;;'].join('\n'));
  assert.equal(rows[0].pregunta, '¿Hola, qué tal?');
});

test('BOM y saltos de línea de Windows', () => {
  assert.equal(parseCsv('﻿' + [HEADER, ROW].join('\r\n')).length, 1);
});

test('diagnoseCsv: filas con pocas columnas se descartan y el resumen lo muestra', () => {
  const short = 'true-false;Cielo azul?;Verdadero;Falso;20;1'; // 6 columnas: la IA se saltó r3 y r4
  assert.equal(parseCsv([HEADER, short].join('\n')).length, 0);
  const d = diagnoseCsv([HEADER, short].join('\n'));
  assert.equal(d.delimiter, ';');
  assert.equal(d.rows, 2);
  assert.deepEqual(d.columns, { 13: 1, 6: 1 });
});
