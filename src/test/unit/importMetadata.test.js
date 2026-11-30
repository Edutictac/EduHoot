const { test } = require('node:test');
const assert = require('node:assert/strict');

const createQuizzesService = require('../../server/services/quizzes');

const { sanitizeImportedQuiz } = createQuizzesService({ getEphemeralQuiz: () => null });

const RAW = {
  id: 7, name: 'Quiz', visibility: 'public',
  language: 'va', license: 'CC BY-SA 4.0', description: 'Una descripció',
  questions: [{ question: 'Q1', answers: ['a', 'b', 'c', 'd'], correct: 1, type: 'quiz', time: 20 }]
};

test('la importació conserva l\'idioma, la llicència i la descripció (si no, es perden en passar de stage a producció)', () => {
  const { ok, quiz } = sanitizeImportedQuiz(RAW);
  assert.equal(ok, true);
  assert.equal(quiz.language, 'va');
  assert.equal(quiz.license, 'CC BY-SA 4.0');
  assert.equal(quiz.description, 'Una descripció');
});

test('sense metadades no n\'afig camps buits', () => {
  const { quiz } = sanitizeImportedQuiz({ ...RAW, language: undefined, license: undefined, description: undefined });
  assert.equal('language' in quiz, false);
  assert.equal('license' in quiz, false);
  assert.equal('description' in quiz, false);
});
