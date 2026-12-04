const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isValidTypedName, cleanTypedName } = require('../../public/js/nameRules');

test('nombre escrito: letras, números y . - _, de 3 a 20, sin espacios, y al principio solo _ (no . ni -)', () => {
  for (const ok of ['Ana', 'Ana2', 'ñandú', '1ana', '12345', 'a.b', 'ana-lu', 'ana_lu', 'a..b', 'ab_', '_ana', '___', 'a'.repeat(20)]) {
    assert.equal(isValidTypedName(ok), true, ok);
  }
  for (const bad of ['An', 'a'.repeat(21), 'Ana Maria', 'Ana!', 'Ana@', '.ana', '-ana', '.', '', 'a<b>']) {
    assert.equal(isValidTypedName(bad), false, bad);
  }
  assert.equal(isValidTypedName(undefined), false);
});

test('restrictSymbols: sin . - _ ; restrictNumbers: sin números', () => {
  assert.equal(isValidTypedName('ana_lu', { restrictSymbols: true }), false);
  assert.equal(isValidTypedName('ana12', { restrictSymbols: true }), true);
  assert.equal(isValidTypedName('ana12', { restrictNumbers: true }), false);
  assert.equal(isValidTypedName('ana_lu', { restrictNumbers: true }), true);
  assert.equal(isValidTypedName('anaLu', { restrictSymbols: true, restrictNumbers: true }), true);
});

test('cleanTypedName filtra al escribir', () => {
  assert.equal(cleanTypedName('.-_a b!c.d'), '_abc.d');
  assert.equal(cleanTypedName('a1.b', { restrictSymbols: true, restrictNumbers: true }), 'ab');
  assert.equal(cleanTypedName('a'.repeat(30)).length, 20);
});
