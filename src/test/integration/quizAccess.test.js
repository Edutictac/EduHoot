const test = require('node:test');
const assert = require('node:assert/strict');
const { markViewableQuizzes } = require('../../server/utils/quizAccess');

test('markViewableQuizzes marca los quizzes visibles, los ocultos, los borrados y los que fallan', async () => {
  const quizzes = { 1: { visibility: 'public' }, 2: { visibility: 'private' }, 4: null };
  let lookups = 0;
  const deps = {
    findGameById: async (id) => { lookups += 1; if (id === '5') throw new Error('db'); return quizzes[id] || null; },
    canUseQuiz: (quiz) => quiz.visibility === 'public'
  };
  const items = [{ quizId: 1 }, { quizId: 1 }, { quizId: 2 }, { quizId: 4 }, { quizId: 5 }, {}];
  const out = await markViewableQuizzes(items, deps, { id: 'u' });
  assert.deepEqual(out.map((i) => i.quizViewable), [true, true, false, false, false, false]);
  assert.equal(lookups, 4);
});
