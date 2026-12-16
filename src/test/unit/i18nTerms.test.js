// Terminologia de la interfície en valencià (#41): les formes descartades no han de tornar a aparéixer.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const JS = path.join(__dirname, '..', '..', 'public', 'js');
const files = fs.readdirSync(JS).filter((f) => f.endsWith('.js')).map((f) => [f, fs.readFileSync(path.join(JS, f), 'utf8')]);

// [forma descartada, forma correcta, punt de la #41]
const RETIRED = [
  [/Següent pregunta|la següent pregunta/, 'Pregunta següent', '#41-3'],
  [/Editar al creador/, 'Editar en el creador', '#41-5']
];

for (const [pattern, good, ref] of RETIRED) {
  test(`${ref}: no queda «${pattern.source}»; s'usa «${good}»`, () => {
    const hits = files.filter(([, src]) => pattern.test(src)).map(([f]) => f);
    assert.deepEqual(hits, []);
  });
}

test('#41-6: el text de la llista buida de deures nomena el botó 📑, no 📚', () => {
  const src = fs.readFileSync(path.join(JS, 'homeworkManage.js'), 'utf8');
  assert.ok(!src.includes('📚'));
  assert.ok((src.match(/📑/g) || []).length >= 9);
});
