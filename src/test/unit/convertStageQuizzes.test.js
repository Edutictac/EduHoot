const { test } = require('node:test');
const assert = require('node:assert/strict');

const { convert, uploadsOf } = require('../../scripts/convert-stage-quizzes');

const Q = (text) => [{ question: text, answers: ['a', 'b', 'c', 'd'], correct: 1, type: 'quiz', time: 20, image: '', video: '' }];
const quiz = (over) => ({ id: 1, name: 'Quiz', tags: [], visibility: 'public', playsCount: 5, playersCount: 9, ownerId: 'stage-user', ownerEmail: 'ana@x.es', ownerNickname: '', questions: Q('q'), ...over });

const PROD = { quizzes: [quiz({ id: 10, name: 'Existent', ownerId: 'prod-ana', ownerEmail: 'ana@x.es', ownerNickname: 'Ana', questions: Q('existent') }), quiz({ id: 145, name: 'Altre', ownerId: 'prod-bru', ownerEmail: 'bru@x.es', questions: Q('altre') })] };

test('id nou a continuació del més alt de producció i propietari de producció pel correu', () => {
  const { file, report, idMap } = convert({ quizzes: [quiz({ id: 3, name: 'Nou', questions: Q('nou') })] }, PROD);
  assert.equal(file.count, 1);
  const out = file.quizzes[0];
  assert.equal(out.id, 146);
  assert.equal(out.ownerId, 'prod-ana');
  assert.equal(out.ownerNickname, 'Ana');
  assert.deepEqual(idMap, { 3: 146 });
  assert.equal(report[0].action, 'inclòs');
});

test('descarta els de prova, els ja existents i els propietaris sense compte; posa a zero les estadístiques', () => {
  const stage = { quizzes: [
    quiz({ id: 1, name: 'Prova', devSeedKey: 'eduhoot-seed-stage-1', ownerId: 'global-anon-owner', ownerEmail: 'anon@local' }),
    quiz({ id: 2, name: 'Existent', questions: Q('existent') }),
    quiz({ id: 3, name: 'Sense compte', ownerEmail: 'nou@x.es', questions: Q('x') }),
    quiz({ id: 4, name: 'Bo', ownerToken: 'secret', questions: Q('bo') })
  ] };
  const { file, report } = convert(stage, PROD);
  assert.deepEqual(report.map((r) => r.action), ['omès', 'omès', 'omès', 'inclòs']);
  const out = file.quizzes[0];
  assert.equal(out.playsCount, 0);
  assert.equal(out.playersCount, 0);
  assert.equal('ownerToken' in out, false);
  assert.equal('devSeedKey' in out, false);
});

test('--owners afig propietaris, --unmapped anon els deixa anònims i --keep-stats conserva les estadístiques', () => {
  const stage = { quizzes: [quiz({ id: 3, name: 'A', ownerEmail: 'nou@x.es', questions: Q('a') }), quiz({ id: 4, name: 'B', ownerEmail: 'altre@x.es', questions: Q('b') })] };
  const a = convert(stage, PROD, { ownersFile: { 'Nou@x.es': { id: 'prod-nou', nickname: 'Nou' } }, unmapped: 'anon', keepStats: true });
  assert.equal(a.file.quizzes[0].ownerId, 'prod-nou');
  assert.equal(a.file.quizzes[1].ownerId, 'global-anon-owner');
  assert.equal(a.file.quizzes[1].ownerEmail, 'anon@local');
  assert.equal(a.file.quizzes[0].playsCount, 5);
});

test('--only i --owner trien quins; --visibility força la visibilitat; no repeteix un quiz idèntic', () => {
  const stage = { quizzes: [quiz({ id: 3, name: 'A', questions: Q('a') }), quiz({ id: 4, name: 'B', questions: Q('b') }), quiz({ id: 5, name: 'B', questions: Q('b') })] };
  const r = convert(stage, PROD, { onlyIds: ['4', '5'], visibility: 'private' });
  assert.equal(r.file.count, 1, 'el segon B és idèntic al primer');
  assert.equal(r.file.quizzes[0].visibility, 'private');
  assert.equal(convert(stage, PROD, { onlyOwners: ['ningu@x.es'] }).file.count, 0);
});

test('detecta els fitxers pujats al servidor que cal copiar a part', () => {
  const q = quiz({ questions: [{ ...Q('a')[0], image: '/uploads/quiz-images/abc.png' }, { ...Q('b')[0], image: 'https://exemple.org/x.png' }, { ...Q('c')[0], image: 'data:image/png;base64,AAA' }] });
  assert.deepEqual(uploadsOf(q), ['abc.png']);
  assert.deepEqual(convert({ quizzes: [q] }, PROD).uploads, ['abc.png']);
});
