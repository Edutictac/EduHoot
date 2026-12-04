// Verdadero/Falso: las etiquetas se traducen por su contenido, no por su posición.
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
global.navigator = { language: 'es' };
require('../../public/js/tfLabels.js');
const Tf = global.window.EduhootTf;

test('«true»/«false» se traducen al idioma de la interfaz', () => {
  assert.deepEqual(Tf.localize('true-false', ['true', 'false'], 'es'), ['Verdadero', 'Falso']);
  assert.deepEqual(Tf.localize('true-false', ['True', 'False'], 'ca'), ['Vertader', 'Fals']);
});

test('con las respuestas barajadas o guardadas al revés también se traducen', () => {
  assert.deepEqual(Tf.localize('true-false', ['false', 'true'], 'es'), ['Falso', 'Verdadero']);
  assert.deepEqual(Tf.localize('true-false', ['False', 'True'], 'en'), ['False', 'True']);
});

test('vacío: se usa la posición; un texto propio se respeta; otros tipos no se tocan', () => {
  assert.deepEqual(Tf.localize('true-false', ['', ''], 'es'), ['Verdadero', 'Falso']);
  assert.deepEqual(Tf.localize('true-false', ['Sí', 'No'], 'es'), ['Sí', 'No']);
  assert.deepEqual(Tf.localize('quiz', ['true', 'false'], 'es'), ['true', 'false']);
});
