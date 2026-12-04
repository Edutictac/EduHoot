const { test } = require('node:test');
const assert = require('node:assert/strict');
const { foldText, searchTerms, matchesSearch } = require('../../public/js/searchText');

test('foldText quita tildes, mayúsculas y espacios sobrantes', () => {
  assert.equal(foldText('  BÁDMINTON   Ñu  '), 'badminton nu');
  assert.equal(foldText(null), '');
  assert.equal(foldText(undefined), '');
});

test('«badminton» encuentra «BÁDMINTON» y al revés', () => {
  assert.ok(matchesSearch(['BÁDMINTON'], 'badminton'));
  assert.ok(matchesSearch(['Badminton'], 'BÁDMINTON'));
  assert.ok(!matchesSearch(['Tenis'], 'badminton'));
});

test('todas las palabras deben aparecer, en cualquier orden y en cualquier campo', () => {
  const fields = ['Mates navideñas', ['4º ESO', 'Navidad'], 'Operaciones básicas', 'Prof Ana'];
  assert.ok(matchesSearch(fields, 'navidenas mates'));
  assert.ok(matchesSearch(fields, 'ana eso'));
  assert.ok(!matchesSearch(fields, 'mates historia'));
});

test('la frase conserva la búsqueda por trozos y las palabras exigen inicio de palabra', () => {
  assert.ok(matchesSearch(['BÁDMINTON'], 'minton'));
  assert.ok(matchesSearch(['Quiz 10'], 'quiz 1'));
  assert.ok(!matchesSearch(['Quiz 01'], 'quiz 1'));
});

test('consulta vacía no filtra y los campos vacíos no rompen', () => {
  assert.ok(matchesSearch(['x'], ''));
  assert.ok(matchesSearch(['x'], '   '));
  assert.ok(!matchesSearch([undefined, null, ''], 'a'));
  assert.deepEqual(searchTerms('  Ábc  dEf '), ['abc', 'def']);
});

test('acepta términos ya plegados (como en las bibliotecas)', () => {
  assert.ok(matchesSearch(['Lengua castellana'], searchTerms('LENGUA')));
});
