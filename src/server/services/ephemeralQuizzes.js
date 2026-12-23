const crypto = require('crypto');
const { logEvent, errFields } = require('../logging/events');

// Factoria del subsistema de quizzes efímers ("local-*"): es creen sense
// compte (p. ex. invitats) i caduquen als 24h. Mou el contingut de
// server.js, sense canviar comportament.
module.exports = function createEphemeralQuizzesService({
  getEphemeralCollection,
  coerceDate,
  cleanImportedText,
  cleanMetaText,
  normalizeQuestions,
  normalizeTags,
  normalizeVisibility,
  normalizeAllowClone
}) {
  const ephemeralQuizzes = new Map();

  function isEphemeralExpired(quiz) {
    if (!quiz || !quiz.expires) return false;
    const exp = coerceDate(quiz.expires);
    if (!exp) return false;
    return exp.getTime() < Date.now();
  }

  function normalizeEphemeralQuiz(raw) {
    if (!raw) return null;
    return {
      ...raw,
      createdAt: coerceDate(raw.createdAt, new Date()),
      updatedAt: coerceDate(raw.updatedAt, new Date()),
      expires: coerceDate(raw.expires, null)
    };
  }

  async function persistEphemeralQuiz(quiz) {
    if (!quiz || !quiz.id) return;
    ephemeralQuizzes.set(quiz.id, quiz);
    try {
      const collection = await getEphemeralCollection();
      await collection.replaceOne({ id: quiz.id }, quiz, { upsert: true });
    } catch (err) {
      logEvent('ephemeral-quiz', { op: 'persist', quizId: quiz.id, ...errFields(err) }, 'error');
    }
  }

  async function deleteEphemeralQuiz(id) {
    if (!id) return;
    ephemeralQuizzes.delete(id);
    try {
      const collection = await getEphemeralCollection();
      await collection.deleteOne({ id });
    } catch (err) {
      logEvent('ephemeral-quiz', { op: 'delete', quizId: id, ...errFields(err) }, 'error');
    }
  }

  async function saveEphemeralQuiz(quiz) {
    const id = `local-${crypto.randomBytes(6).toString('hex')}`;
    const visibility = normalizeVisibility(quiz.visibility, 'public');
    const allowClone = normalizeAllowClone(quiz.allowClone, false);
    // Si se usa para invitados, caduca en 24h
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const ownerToken = (quiz.ownerToken || '').toString().trim();
    const sanitized = {
      id,
      name: cleanImportedText(quiz.name || 'Quiz local'),
      questions: normalizeQuestions(quiz.questions || []),
      tags: normalizeTags(quiz.tags || []),
      language: cleanMetaText(quiz.language, 40),
      license: cleanMetaText(quiz.license, 120),
      description: cleanMetaText(quiz.description, 1000),
      playsCount: 0,
      playersCount: 0,
      visibility,
      allowClone,
      sourceQuizId: quiz.sourceQuizId,
      createdAt: new Date(),
      updatedAt: new Date(),
      expires
    };
    if (ownerToken) {
      sanitized.ownerToken = ownerToken;
    }
    await persistEphemeralQuiz(sanitized);
    return sanitized;
  }

  async function getEphemeralQuiz(id) {
    if (!id) return null;
    const cached = ephemeralQuizzes.get(id);
    if (cached) {
      if (isEphemeralExpired(cached)) {
        await deleteEphemeralQuiz(id);
        return null;
      }
      return cached;
    }
    try {
      const collection = await getEphemeralCollection();
      const doc = await collection.findOne({ id });
      if (!doc) return null;
      const normalized = normalizeEphemeralQuiz(doc);
      if (!normalized || isEphemeralExpired(normalized)) {
        await deleteEphemeralQuiz(id);
        return null;
      }
      ephemeralQuizzes.set(id, normalized);
      return normalized;
    } catch (err) {
      logEvent('ephemeral-quiz', { op: 'get', quizId: id, ...errFields(err) }, 'error');
      return null;
    }
  }

  function isLocalQuizId(id) {
    return typeof id === 'string' && id.startsWith('local-');
  }

  return {
    isEphemeralExpired,
    normalizeEphemeralQuiz,
    persistEphemeralQuiz,
    deleteEphemeralQuiz,
    saveEphemeralQuiz,
    getEphemeralQuiz,
    isLocalQuizId
  };
};
