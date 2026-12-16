// Marca cada elemento de una lista (partidas, deberes) con `quizViewable`: si quien consulta puede ver el quiz
// (existe y es público, no listado o suyo). Una sola consulta por quiz distinto.
async function markViewableQuizzes(items, { findGameById, canUseQuiz }, viewer) {
  const cache = new Map();
  const check = (quizId) => {
    const key = String(quizId == null ? '' : quizId);
    if (!key) return Promise.resolve(false);
    if (!cache.has(key)) {
      cache.set(key, findGameById(key).then((quiz) => !!quiz && canUseQuiz(quiz, viewer)).catch(() => false));
    }
    return cache.get(key);
  };
  return Promise.all(items.map(async (item) => ({ ...item, quizViewable: await check(item.quizId) })));
}

module.exports = { markViewableQuizzes };
