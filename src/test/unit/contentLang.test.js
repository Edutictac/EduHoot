const { test } = require('node:test');
const assert = require('node:assert/strict');

// languages.js es un script de navegador (IIFE sobre window): se carga con un window mínimo.
global.window = { localStorage: { getItem: () => null, setItem: () => {} }, location: { search: '', href: 'http://localhost/' } };
global.document = { querySelectorAll: () => [], addEventListener: () => {}, documentElement: { setAttribute: () => {} } };
global.navigator = { language: 'es' };
global.localStorage = window.localStorage;
require('../../public/js/languages.js');
const { contentLang } = window.EduhootLang;

test('contentLang reconoce códigos y nombres del idioma del contenido (campo libre del quiz)', () => {
  assert.equal(contentLang('es'), 'es');
  assert.equal(contentLang('español'), 'es');
  assert.equal(contentLang('Castellano'), 'es');
  assert.equal(contentLang('English'), 'en');
  assert.equal(contentLang('inglés'), 'en');
  assert.equal(contentLang('Català'), 'ca');
  assert.equal(contentLang('Deutsch'), 'de');
  assert.equal(contentLang('Francais'), 'fr');
  assert.equal(contentLang('العربية'), 'ar');
  assert.equal(contentLang('pt-BR'), 'pt-br');
});

test('el valenciano se marca como ca-ES-valencia', () => {
  assert.equal(contentLang('va'), 'ca-ES-valencia');
  assert.equal(contentLang('Valencià'), 'ca-ES-valencia');
  assert.equal(contentLang('valenciano'), 'ca-ES-valencia');
  assert.equal(contentLang('ca-ES-valencia'), 'ca-ES-valencia');
});

test('si no se reconoce, devuelve cadena vacía (la página conserva el idioma de la interfaz)', () => {
  assert.equal(contentLang(''), '');
  assert.equal(contentLang(undefined), '');
  assert.equal(contentLang('klingon'), '');
  assert.equal(contentLang('xx'), '');
});
