const { test } = require('node:test');
const assert = require('node:assert/strict');
const { FILES, CATALANISMS, loadDictionaries } = require('../../scripts/i18n-va-missing');

// Paraules que només poden ser valencià/català: si ixen en `es`, algú ha apegat el text en l'idioma equivocat.
const VALENCIAN = /\b(amb|millor|nova|perquè|només|teua|seua|qüestionari|enllaç|següent|resposta)\b/i;
// «Apareix» i «apareixen» també són formes valencianes (verb aparéixer).
const VALID = /\bapareix(en)?\b/gi;
const text = (value) => (typeof value === 'string' ? value.replace(/<[^>]+>/g, '') : '');

FILES.forEach((file) => {
  const dict = loadDictionaries(file);
  test(`${file}: «es» no té textos en valencià`, () => {
    assert.deepEqual(Object.keys(dict.es).filter((k) => VALENCIAN.test(text(dict.es[k]))), []);
  });
  test(`${file}: «va» no té formes catalanes`, () => {
    assert.deepEqual(Object.keys(dict.va || {}).filter((k) => CATALANISMS.test(text(dict.va[k]).replace(VALID, ''))), []);
  });
});
