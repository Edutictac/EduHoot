const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const catalog = require(path.join(__dirname, '..', '..', 'public', 'js', 'catalogPrefs.js'));

const quizzes = [
  { id: 'a', name: 'Banco', createdAt: '2026-01-02', playsCount: 5, ratingAvg: 4, ratingCount: 2 },
  { id: 'b', name: 'albaricoque', createdAt: '2026-03-01', playsCount: 9, ratingAvg: 5, ratingCount: 1 },
  { id: 'c', name: 'Cereza', createdAt: '2026-02-01', playsCount: 1, ratingAvg: 4, ratingCount: 7 }
];
const ids = (list) => list.map((q) => q.id);

test('la ordenación compartida cubre las seis opciones de la biblioteca (NT23)', () => {
  assert.deepEqual(catalog.SORTS, ['newest', 'oldest', 'rating', 'played', 'alpha-asc', 'alpha-desc']);
  assert.deepEqual(ids(catalog.sortQuizzes(quizzes, 'newest')), ['b', 'c', 'a']);
  assert.deepEqual(ids(catalog.sortQuizzes(quizzes, 'oldest')), ['a', 'c', 'b']);
  assert.deepEqual(ids(catalog.sortQuizzes(quizzes, 'rating')), ['b', 'c', 'a']);
  assert.deepEqual(ids(catalog.sortQuizzes(quizzes, 'played')), ['b', 'a', 'c']);
  assert.deepEqual(ids(catalog.sortQuizzes(quizzes, 'alpha-asc')), ['b', 'a', 'c']);
  assert.deepEqual(ids(catalog.sortQuizzes(quizzes, 'alpha-desc')), ['c', 'a', 'b']);
});

test('los valores antiguos de Solo y Multijugador se traducen y los desconocidos caen en «newest»', () => {
  assert.equal(catalog.normalizeSort('plays'), 'played');
  assert.equal(catalog.normalizeSort('recent'), 'newest');
  assert.equal(catalog.normalizeSort('alpha'), 'alpha-asc');
  assert.equal(catalog.normalizeSort('nope'), 'newest');
});

test('sortQuizzes no modifica la lista original', () => {
  const copy = quizzes.slice();
  catalog.sortQuizzes(quizzes, 'alpha-desc');
  assert.deepEqual(quizzes, copy);
});
