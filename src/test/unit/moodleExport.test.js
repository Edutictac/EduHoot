const { test } = require('node:test');
const assert = require('node:assert/strict');

const { quizToMoodleXml } = require('../../server/services/moodleExport');

test('quizToMoodleXml exporta una pregunta multichoice de índice único', () => {
  const xml = quizToMoodleXml({
    name: 'Mi quiz',
    questions: [
      { type: 'quiz', question: '¿Capital de Francia?', answers: ['París', 'Londres', 'Roma', 'Berlín'], correctAnswers: [1] }
    ]
  });
  assert.match(xml, /<quiz>/);
  assert.match(xml, /<question type="multichoice">/);
  assert.match(xml, /<single>true<\/single>/);
  assert.match(xml, /París/);
  assert.match(xml, /fraction="100"/);
});

test('quizToMoodleXml exporta multichoice con varias respuestas correctas repartiendo la fracción', () => {
  const xml = quizToMoodleXml({
    name: 'Mi quiz',
    questions: [
      { type: 'multiple', question: 'Instrumentos de cuerda', answers: ['Violín', 'Flauta', 'Guitarra', 'Trompeta'], correctAnswers: [1, 3] }
    ]
  });
  assert.match(xml, /<single>false<\/single>/);
  // Dos respuestas correctas sobre 100%: 50% cada una.
  assert.match(xml, /fraction="50"/);
});

test('quizToMoodleXml exporta short-answer con las respuestas aceptadas', () => {
  const xml = quizToMoodleXml({
    name: 'Mi quiz',
    questions: [
      { type: 'short-answer', question: '¿Capital de España?', acceptedAnswers: ['Madrid', 'madrid'] }
    ]
  });
  assert.match(xml, /<question type="shortanswer">/);
  assert.match(xml, /<usecase>0<\/usecase>/);
  assert.match(xml, /Madrid/);
});

test('quizToMoodleXml exporta numeric con tolerancia', () => {
  const xml = quizToMoodleXml({
    name: 'Mi quiz',
    questions: [
      { type: 'numeric', question: '¿Cuánto es 2+2?', numericAnswer: 4, tolerance: 0.5 }
    ]
  });
  assert.match(xml, /<question type="numerical">/);
  assert.match(xml, /<tolerance>/);
});

test('quizToMoodleXml exporta true-false marcando la respuesta correcta', () => {
  const xml = quizToMoodleXml({
    name: 'Mi quiz',
    questions: [
      { type: 'true-false', question: 'El cielo es azul', correctAnswers: [1] }
    ]
  });
  assert.match(xml, /<question type="truefalse">/);
  // Moodle espera los textos «true» y «false», no los de la interfaz (#40-7).
  assert.match(xml, /<answer fraction="100" format="html">\s*<text><!\[CDATA\[true\]\]><\/text>/);
  assert.match(xml, /<answer fraction="0" format="html">\s*<text><!\[CDATA\[false\]\]><\/text>/);
  assert.doesNotMatch(xml, /Verdadero|Falso/);
});

test('quizToMoodleXml: cuando la correcta es «falso», la fracción 100 va en «false»', () => {
  const xml = quizToMoodleXml({
    name: 'Mi quiz',
    questions: [{ type: 'true-false', question: 'Las aves tienen plumas', answers: ['Verdadero', 'Falso'], correctAnswers: [2] }]
  });
  assert.match(xml, /<answer fraction="0" format="html">\s*<text><!\[CDATA\[true\]\]><\/text>/);
  assert.match(xml, /<answer fraction="100" format="html">\s*<text><!\[CDATA\[false\]\]><\/text>/);
});

test('quizToMoodleXml exporta las encuestas como opción múltiple sin puntuación (#40-6)', () => {
  const xml = quizToMoodleXml({
    name: 'Mi quiz',
    questions: [
      { type: 'poll', question: '¿Te gusta?', answers: ['Sí', 'No'] },
      { type: 'quiz', question: 'Dos y dos', answers: ['4', '5'], correctAnswers: [1] }
    ]
  });
  const [poll, quiz] = xml.split('<question type="multichoice">').slice(1);
  assert.match(poll, /<defaultgrade>0<\/defaultgrade>/);
  assert.doesNotMatch(poll, /fraction="[1-9]/);
  assert.equal((poll.match(/<answer fraction="0"/g) || []).length, 2);
  assert.match(quiz, /<defaultgrade>1<\/defaultgrade>/);
  assert.match(quiz, /<answer fraction="100"/);
});

test('quizToMoodleXml escapa HTML y envuelve en CDATA sin romper la estructura', () => {
  const xml = quizToMoodleXml({
    name: 'Mi quiz',
    questions: [
      { type: 'quiz', question: '<script>alert(1)</script> & "comillas"', answers: ['a', 'b'], correctAnswers: [1] }
    ]
  });
  assert.doesNotMatch(xml, /<script>/);
  assert.match(xml, /&lt;script&gt;/);
});

test('quizToMoodleXml usa un título genérico si el quiz no tiene nombre', () => {
  const xml = quizToMoodleXml({ questions: [] });
  assert.match(xml, /<quiz>/);
  assert.match(xml, /<\/quiz>/);
});
