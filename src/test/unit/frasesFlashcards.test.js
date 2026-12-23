const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', '..', 'public', 'data', 'frases-flashcards');
const LANGS = ['ar', 'bg', 'ca', 'de', 'en', 'es', 'fr', 'it', 'pt', 'va'];

// Cada idioma té el seu propi conjunt (expressions pròpies, no traduccions): 30 frases d'encert i 30 d'error.
test('hi ha 30 mini-frases d\'encert i 30 d\'error per idioma, úniques i curtes', () => {
  ['encerts', 'errors'].forEach((kind) => {
    LANGS.forEach((code) => {
      const lines = fs.readFileSync(path.join(DIR, kind, code + '.txt'), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
      assert.equal(lines.length, 30, kind + '/' + code);
      assert.equal(new Set(lines).size, 30, kind + '/' + code + ': frases repetides');
      lines.forEach((l) => assert.ok(l.length <= 34, kind + '/' + code + ': massa llarga: ' + l));
    });
  });
});
