// Deures asíncrons (feature 1): un quiz amb data límit que l'alumnat fa al seu ritme, sense
// professorat present. Reutilitza el motor d'autoritme (services/selfPaced.js): el «game» i el
// «player» es construïxen des de MongoDB en cada petició i es guarden en acabar l'acció.
// El servidor mana: temps, puntuació i resposta correcta. Vore HOMEWORK_HOWTO.md.
const crypto = require('crypto');
const sp = require('./selfPaced');
const { avgSecondsOf, sumSecondsOf, realSecondsOf } = require('./answerStats');
const payloads = require('./selfPacedPayloads');
const { getQuestionMeta, normalizeSubmission } = require('../questionUtils');
const { isValidTypedName } = require('../../public/js/nameRules');

// Sense caràcters ambigus (0/O, 1/I/L).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
const RECOVERY_LENGTH = 6;
const MAX_STUDENTS = 500;
const MAX_ATTEMPTS_LIMIT = 20;
const MIN_LEAD_MS = 60 * 1000;
const MAX_LEAD_MS = 30 * 24 * 60 * 60 * 1000;
// Una resposta enviada just abans de la data límit s'accepta (retard de la xarxa).
const DEADLINE_GRACE_MS = sp.SELF_PACED_GRACE_MS;

function randomString(length) {
  let out = '';
  for (let i = 0; i < length; i += 1) out += ALPHABET.charAt(crypto.randomInt(ALPHABET.length));
  return out;
}

function normalizeCode(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function hashRecovery(recovery) {
  return crypto.createHash('sha256').update(normalizeCode(recovery)).digest('hex');
}

function safeEqualHex(a, b) {
  const x = Buffer.from(String(a || ''), 'hex');
  const y = Buffer.from(String(b || ''), 'hex');
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}

function studentKeyOf(name) {
  return String(name || '').normalize('NFC').trim().toLowerCase();
}

function emptyGameData() {
  return { score: 0, answer: 0, correctCount: 0, wrongCount: 0, streak: 0, bestStreak: 0, answerHistory: [] };
}

// Opcions del deure: només les que afecten el joc. El mode és sempre autoritme.
// Tiempo máximo por pregunta en un deber: 3 minutos.
const MAX_TIME_PER_QUESTION = 180;

function normalizeOptions(raw) {
  const o = raw || {};
  const out = { mode: 'selfPaced', sendToStudents: true, streak: o.streak !== false, showCorrectAnswers: o.showCorrectAnswers !== false };
  // Time Attack: un único cronómetro por alumno (lo elige al empezar); excluye el tiempo por pregunta.
  if (o.timeAttack === true) out.timeAttack = true;
  const time = parseInt(o.timePerQuestion, 10);
  if (!out.timeAttack && Number.isFinite(time) && time > 0) out.timePerQuestion = Math.max(5, Math.min(MAX_TIME_PER_QUESTION, time));
  // Con varios intentos: cuenta el mejor (por defecto) o la media.
  out.attemptScoring = ['average', 'first', 'last'].includes(o.attemptScoring) ? o.attemptScoring : 'best';
  // Tiempo extra en correspondencias y ordenar: 25, 50, 75 o 100 % (por defecto, 50).
  if (o.matchingExtraTime !== undefined) out.matchingExtraTime = [25, 50, 75, 100].includes(parseInt(o.matchingExtraTime, 10)) ? parseInt(o.matchingExtraTime, 10) : 50;
  out.randomQuestions = o.randomQuestions === true;
  // Restricciones del nombre escrito por el alumnado (como en la sala del anfitrión): siempre hay nombre escrito.
  out.restrictSymbols = o.restrictSymbols === true;
  out.restrictNumbers = o.restrictNumbers === true;
  return out;
}

class ConflictError extends Error {}

// CSV de intentos (un renglón por intento), separado por «;» como el resto de informes.
function attemptsCsvOf(rows) {
  const esc = (v) => {
    const str = String(v === undefined || v === null ? '' : v);
    return /[;"\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const header = 'alumno;intento;terminado;puntuacion;aciertos;fallos;sinResponder;rachaMaxima;tiempoMedioSegundos;sumaTiempoSegundos;duracionRealSegundos;fecha';
  const lines = [header];
  rows.forEach((r) => {
    (r.attemptList || []).forEach((a) => {
      lines.push([
        esc(r.name), esc(a.attemptNo), esc(a.finished ? 'si' : 'no'), esc(Math.round(a.score)),
        esc(a.correctCount), esc(a.wrongCount), esc(a.unanswered), esc(a.streak),
        esc(a.avgSeconds ?? ''), esc(a.sumSeconds ?? ''), esc(a.realSeconds ?? ''), esc(a.finishedAt ? new Date(a.finishedAt).toISOString() : '')
      ].join(';'));
    });
  });
  return lines.join('\n') + '\n';
}

// Aciertos con las respuestas parciales por su valor (0-1): { weighted, partial } de un intento.
function weightedOf(gameData) {
  let weighted = 0;
  let partial = 0;
  ((gameData && gameData.answerHistory) || []).forEach((h) => {
    const ratio = Number(h && h.scoreRatio);
    if (h && h.isCorrect) weighted += 1;
    else if (ratio > 0 && ratio < 1) { weighted += ratio; partial += 1; }
  });
  return { weighted, partial };
}

function totalQuestionsOf(hw) {
  return Number(hw.totalQuestions) || (Array.isArray(hw.questions) ? hw.questions.length : 0);
}

// Datos de la pantalla «elige tus minutos» (Time Attack) o null si el deber no lo usa.
function idleDataOf(game) {
  return sp.isTimeAttack(game) ? { timeAttack: true, min: sp.TA_MIN, max: sp.TA_MAX, def: sp.TA_DEFAULT } : null;
}

// Los minutos llegan como número o como { minutes } desde el cliente.
function minutesOf(value) {
  return value && typeof value === 'object' ? value.minutes : value;
}

module.exports = function createHomeworkService({ getHomeworksCollection, getHomeworkAttemptsCollection, buildQuestions }) {
  const identity = (full) => full;

  // ----- Docent -----

  async function createHomework({ ownerId, ownerNickname, quiz, title, deadline, maxAttempts, options }, now = Date.now()) {
    const deadlineMs = Number(deadline);
    if (!Number.isFinite(deadlineMs) || deadlineMs < now + MIN_LEAD_MS) return { error: 'deadline-too-soon' };
    if (deadlineMs > now + MAX_LEAD_MS) return { error: 'deadline-too-far' };
    const attempts = maxAttempts === undefined || maxAttempts === null || maxAttempts === '' ? 1 : parseInt(maxAttempts, 10);
    if (!Number.isInteger(attempts) || attempts < 0 || attempts > MAX_ATTEMPTS_LIMIT) return { error: 'bad-attempts' };
    const opts = normalizeOptions(options);
    // Còpia de les preguntes: si el docent edita el quiz després, el deure no canvia.
    const questions = buildQuestions(Array.isArray(quiz.questions) ? quiz.questions : [], {
      // El orden se fija al crear el deber: es el mismo para todo el alumnado.
      randomQuestions: opts.randomQuestions,
      randomAnswers: !(options && options.randomAnswers === false),
      timePerQuestion: opts.timePerQuestion
    });
    if (!questions || !questions.length) return { error: 'no-questions' };
    const collection = await getHomeworksCollection();
    const cleanTitle = String(title || quiz.name || '').trim().slice(0, 80);
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const doc = {
        code: randomString(CODE_LENGTH),
        ownerId: String(ownerId || ''),
        ownerNickname: String(ownerNickname || ''),
        quizId: quiz.id !== undefined ? quiz.id : String(quiz._id || ''),
        quizName: String(quiz.name || ''),
        // Idioma del contenido (campo libre del quiz): el navegador del alumnado lo usa para ofrecer traducir.
        language: String(quiz.language || '').slice(0, 40),
        title: cleanTitle || String(quiz.name || ''),
        questions,
        totalQuestions: questions.length,
        scoredQuestionsCount: questions.filter((q) => q.type !== 'poll').length,
        options: opts,
        deadline: deadlineMs,
        maxAttempts: attempts,
        status: 'open',
        createdAt: now
      };
      try {
        await collection.insertOne(doc);
        return { homework: doc };
      } catch (err) {
        if (!(err && err.code === 11000)) throw err; // código repetido: otro intento
      }
    }
    return { error: 'code-unavailable' };
  }

  async function getByCode(code) {
    const c = normalizeCode(code);
    if (c.length !== CODE_LENGTH) return null;
    const collection = await getHomeworksCollection();
    return collection.findOne({ code: c });
  }

  // Con `all` (solo administración): los deberes de todos los usuarios.
  async function listForOwner(ownerId, { all = false, quizId = '' } = {}) {
    const collection = await getHomeworksCollection();
    const attempts = await getHomeworkAttemptsCollection();
    const qid = String(quizId === undefined || quizId === null ? '' : quizId).trim();
    const byQuiz = qid ? { quizId: { $in: /^\d+$/.test(qid) ? [Number(qid), qid] : [qid] } } : {};
    const list = await collection.find({ ...(all ? {} : { ownerId: String(ownerId) }), ...byQuiz }, { projection: { questions: 0 } }).sort({ createdAt: -1 }).toArray();
    const counts = await attempts.aggregate([
      { $match: { code: { $in: list.map((h) => h.code) } } },
      { $group: { _id: '$code', students: { $addToSet: '$studentKey' }, finished: { $sum: { $cond: ['$finished', 1, 0] } } } }
    ]).toArray();
    const byCode = new Map(counts.map((c) => [c._id, c]));
    return list.map((h) => ({ ...h, students: (byCode.get(h.code) || { students: [] }).students.length, finishedAttempts: (byCode.get(h.code) || { finished: 0 }).finished }));
  }

  async function setStatus(hw, status) {
    const collection = await getHomeworksCollection();
    await collection.updateOne({ code: hw.code }, { $set: { status } });
  }

  async function extendDeadline(hw, deadline, now = Date.now()) {
    const ms = Number(deadline);
    if (!Number.isFinite(ms) || ms < now + MIN_LEAD_MS || ms > now + MAX_LEAD_MS) return false;
    const collection = await getHomeworksCollection();
    await collection.updateOne({ code: hw.code }, { $set: { deadline: ms, status: 'open' } });
    return true;
  }

  async function remove(hw) {
    const collection = await getHomeworksCollection();
    const attempts = await getHomeworkAttemptsCollection();
    await attempts.deleteMany({ code: hw.code });
    await collection.deleteOne({ code: hw.code });
  }

  // ----- Correcciones de administración sobre los registros del deber -----

  // Nombre que puede poner la administración: texto sin caracteres de control, de 1 a 30 caracteres.
  function cleanAdminName(value) {
    const name = String(value === undefined || value === null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, '').trim();
    return name.length >= 1 && name.length <= 30 ? name : '';
  }

  // Cambia el nombre de un alumno en todos sus intentos. { ok } o { error: 'bad-name' | 'not-found' | 'name-taken' }.
  async function renameStudent(hw, from, to) {
    const name = cleanAdminName(to);
    if (!name) return { error: 'bad-name' };
    const collection = await getHomeworkAttemptsCollection();
    const fromKey = studentKeyOf(from);
    const toKey = studentKeyOf(name);
    if (!(await collection.countDocuments({ code: hw.code, studentKey: fromKey }))) return { error: 'not-found' };
    if (toKey !== fromKey && await collection.countDocuments({ code: hw.code, studentKey: toKey })) return { error: 'name-taken' };
    try {
      await collection.updateMany({ code: hw.code, studentKey: fromKey }, { $set: { name, studentKey: toKey } });
    } catch (err) {
      if (err && err.code === 11000) return { error: 'name-taken' };
      throw err;
    }
    return { ok: true, name };
  }

  // Quita a un alumno con todos sus intentos. { ok, removed } o { error: 'not-found' }.
  async function removeStudent(hw, name) {
    const collection = await getHomeworkAttemptsCollection();
    const res = await collection.deleteMany({ code: hw.code, studentKey: studentKeyOf(name) });
    return res.deletedCount ? { ok: true, removed: res.deletedCount } : { error: 'not-found' };
  }

  // Quita un intento de un alumno y vuelve a numerar los que quedan (1, 2, 3…). { ok, left } o { error: 'not-found' }.
  async function removeAttempt(hw, name, attemptNo) {
    const collection = await getHomeworkAttemptsCollection();
    const key = studentKeyOf(name);
    const res = await collection.deleteOne({ code: hw.code, studentKey: key, attemptNo: Number(attemptNo) });
    if (!res.deletedCount) return { error: 'not-found' };
    const rest = await collection.find({ code: hw.code, studentKey: key }).sort({ attemptNo: 1 }).toArray();
    for (let i = 0; i < rest.length; i += 1) {
      if (rest[i].attemptNo !== i + 1) await collection.updateOne({ _id: rest[i]._id }, { $set: { attemptNo: i + 1 } });
    }
    return { ok: true, left: rest.length };
  }

  function isOpen(hw, now) {
    return hw.status === 'open' && now <= hw.deadline;
  }

  function scoringOf(hw) {
    const mode = hw && hw.options && hw.options.attemptScoring;
    return ['average', 'first', 'last'].includes(mode) ? mode : 'best';
  }

  // Puntuación que cuenta del alumno según la opción del deber: el mejor intento, la media de los
  // intentos contados (los acabados; si el deber está cerrado, también los que quedaron a medias),
  // el primero o el último. `scores` va en orden de intento.
  function countedScore(hw, scores) {
    if (!scores.length) return 0;
    const mode = scoringOf(hw);
    if (mode === 'first') return scores[0];
    if (mode === 'last') return scores[scores.length - 1];
    if (mode === 'average') return Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length);
    return Math.max(...scores);
  }

  function publicInfo(hw, now = Date.now()) {
    return {
      code: hw.code,
      title: hw.title,
      quizId: hw.quizId,
      quizName: hw.quizName,
      totalQuestions: hw.totalQuestions,
      maxAttempts: hw.maxAttempts,
      scoring: scoringOf(hw),
      restrictSymbols: !!(hw.options && hw.options.restrictSymbols),
      restrictNumbers: !!(hw.options && hw.options.restrictNumbers),
      deadline: hw.deadline,
      open: isOpen(hw, now)
    };
  }

  // ----- Alumnat -----

  async function attemptsOf(code, studentKey) {
    const collection = await getHomeworkAttemptsCollection();
    return collection.find({ code, studentKey }).sort({ attemptNo: 1 }).toArray();
  }

  async function authenticate(hw, name, recovery) {
    const key = studentKeyOf(name);
    if (!key || !recovery) return { ok: false };
    const attempts = await attemptsOf(hw.code, key);
    if (!attempts.length || !safeEqualHex(attempts[0].recoveryHash, hashRecovery(recovery))) return { ok: false };
    return { ok: true, key, attempts };
  }

  function summaryOf(hw, attempts) {
    return attempts.map((a) => ({ attemptNo: a.attemptNo, finished: !!a.finished, score: Number(a.gameData && a.gameData.score) || 0 }));
  }

  // Alta (sin código de recuperación) o reentrada (con nombre y código).
  async function join(hw, { name, icon, recovery }, now = Date.now()) {
    const typed = String(name || '').trim();
    const key = studentKeyOf(typed);
    if (recovery) {
      const auth = await authenticate(hw, typed, recovery);
      if (!auth.ok) return { error: 'bad-recovery' };
      return { student: { name: auth.attempts[0].name, recovery: normalizeCode(recovery) }, attempts: summaryOf(hw, auth.attempts), maxAttempts: hw.maxAttempts, open: isOpen(hw, now) };
    }
    if (!isValidTypedName(typed, hw.options)) return { error: 'bad-name' };
    if (!isOpen(hw, now)) return { error: 'closed' };
    const collection = await getHomeworkAttemptsCollection();
    if (await collection.countDocuments({ code: hw.code, studentKey: key })) return { error: 'name-taken' };
    if (await collection.countDocuments({ code: hw.code, attemptNo: 1 }) >= MAX_STUDENTS) return { error: 'full' };
    const code = randomString(RECOVERY_LENGTH);
    const doc = {
      code: hw.code, studentKey: key, name: typed, icon: String(icon || '').slice(0, 8), attemptNo: 1,
      recoveryHash: hashRecovery(code), gameData: emptyGameData(), finished: false, version: 0, startedAt: now, updatedAt: now
    };
    try {
      await collection.insertOne(doc);
    } catch (err) {
      if (err && err.code === 11000) return { error: 'name-taken' }; // dos altas a la vez con el mismo nombre
      throw err;
    }
    return { student: { name: typed, recovery: code }, attempts: summaryOf(hw, [doc]), maxAttempts: hw.maxAttempts, open: true };
  }

  function gameOf(hw) {
    return { gameData: { questions: hw.questions, options: hw.options, totalQuestions: hw.totalQuestions, scoredQuestionsCount: hw.scoredQuestionsCount, quizName: hw.quizName } };
  }

  async function save(attempt, player) {
    const collection = await getHomeworkAttemptsCollection();
    const res = await collection.updateOne(
      { _id: attempt._id, version: attempt.version },
      { $set: { gameData: player.gameData, finished: !!attempt.finished, finishedAt: attempt.finishedAt || null, updatedAt: attempt.updatedAt }, $inc: { version: 1 } }
    );
    if (!res.matchedCount) throw new ConflictError('conflict');
    attempt.version += 1;
  }

  function finishedEvent(hw, attempts, attempt, player, extra = {}) {
    const all = attempts.map((a) => (a._id === attempt._id ? { ...a, gameData: player.gameData, finished: true } : a));
    const scoreOf = (a) => Number(a.gameData && a.gameData.score) || 0;
    const best = all.reduce((m, a) => Math.max(m, scoreOf(a)), 0);
    const counted = all.filter((a) => a.finished || a._id === attempt._id);
    return {
      name: 'spFinished',
      data: {
        ...payloads.finishedPayload(gameOf(hw), player),
        homework: true,
        attemptNo: attempt.attemptNo,
        maxAttempts: hw.maxAttempts,
        bestScore: best,
        scoring: scoringOf(hw),
        averageScore: countedScore({ options: { attemptScoring: 'average' } }, counted.map(scoreOf)),
        // La puntuación que cuenta con la opción del deber (mejor, media, primero o último intento).
        countedScore: countedScore(hw, scoringOf(hw) === 'first' ? all.map(scoreOf) : counted.map(scoreOf)),
        canRetry: false,
        ...extra
      }
    };
  }

  function questionEvents(game, player, now) {
    const q = sp.currentQuestion(game, player);
    return [
      { name: 'spQuestion', data: payloads.questionPayload(game, player, now, identity) },
      { name: 'questionMedia', data: { image: q.image || '', video: q.video || '' } }
    ];
  }

  // Una acción del alumno sobre su intento más reciente. Devuelve { events } o { error }.
  async function actOnce(hw, { name, recovery }, op, value, now, ctx) {
    const auth = await authenticate(hw, name, recovery);
    if (!auth.ok) return { error: 'bad-recovery' };
    let attempts = auth.attempts;
    let attempt = attempts[attempts.length - 1];
    const game = gameOf(hw);
    const open = isOpen(hw, op === 'answer' ? now - DEADLINE_GRACE_MS : now);

    if (op === 'newAttempt') {
      if (!open) return { error: 'closed' };
      if (!attempt.finished) return { error: 'attempt-running' };
      if (hw.maxAttempts !== 0 && attempt.attemptNo >= hw.maxAttempts) return { error: 'no-attempts-left' };
      const fresh = {
        code: hw.code, studentKey: attempt.studentKey, name: attempt.name, icon: attempt.icon, attemptNo: attempt.attemptNo + 1,
        recoveryHash: attempt.recoveryHash, gameData: emptyGameData(), finished: false, version: 0, startedAt: now, updatedAt: now
      };
      const collection = await getHomeworkAttemptsCollection();
      try { await collection.insertOne(fresh); } catch (err) {
        if (err && err.code === 11000) throw new ConflictError('conflict');
        throw err;
      }
      return { events: [{ name: 'spIdle', data: idleDataOf(game) }], attemptNo: fresh.attemptNo };
    }

    const player = { name: attempt.name, gameData: attempt.gameData };
    ctx.player = player;
    const state = sp.ensureState(player);
    attempt.updatedAt = now;

    // Cerrado (fecha límite o cierre del docente): el intento a medias termina con sus puntos.
    if (!attempt.finished && !open) {
      sp.finishPlayer(player);
      attempt.finished = true;
      attempt.finishedAt = Math.min(now, hw.deadline);
      await save(attempt, player);
    }
    // Time Attack: si venció el plazo global del alumno, el intento termina con lo respondido.
    if (!attempt.finished && sp.expireTimeAttack(game, player, now)) {
      attempt.finished = true;
      attempt.finishedAt = now;
      await save(attempt, player);
    }
    if (attempt.finished) {
      return { events: [finishedEvent(hw, attempts, attempt, player, { canRetry: open && (hw.maxAttempts === 0 || attempt.attemptNo < hw.maxAttempts), closed: !open })] };
    }

    if (op === 'resume') {
      if (state.index === 0) return { events: [{ name: 'spIdle', data: idleDataOf(game) }] };
      if (!state.answered && sp.remainingMs(game, player, now) === 0 && sp.expireQuestion(game, player, now)) await save(attempt, player);
      if (state.answered) return { events: [{ name: 'spAnswered', data: { questionNumber: state.index, totalQuestions: hw.totalQuestions } }] };
      return { events: questionEvents(game, player, now) };
    }

    if (op === 'next') {
      // Time Attack: el cronómetro arranca al pedir la primera pregunta, con los minutos elegidos.
      if (state.index === 0 && sp.isTimeAttack(game)) sp.startTimeAttack(game, player, minutesOf(value), now);
      // No se salta una pregunta en curso: si aún hay tiempo se reenvía la misma.
      if (state.index > 0 && !state.answered && !sp.expireQuestion(game, player, now)) return { events: questionEvents(game, player, now) };
      if (!sp.beginNext(game, player, now)) {
        attempt.finished = true;
        attempt.finishedAt = now;
        await save(attempt, player);
        return { events: [finishedEvent(hw, attempts, attempt, player, { canRetry: open && (hw.maxAttempts === 0 || attempt.attemptNo < hw.maxAttempts) })] };
      }
      await save(attempt, player);
      return { events: questionEvents(game, player, now) };
    }

    if (op === 'answer') {
      const q = sp.currentQuestion(game, player);
      if (!q) return { events: [{ name: 'answerRejected', data: { reason: 'no-question' } }] };
      const res = sp.submitAnswer(game, player, normalizeSubmission(getQuestionMeta(q), value), now);
      if (!res.ok) return { events: [{ name: 'answerRejected', data: { reason: res.reason } }] };
      await save(attempt, player);
      return { events: [{ name: 'spResult', data: payloads.resultPayload(game, player, res) }] };
    }

    if (op === 'timeUp') {
      if (!sp.expireQuestion(game, player, now)) return { events: [] };
      await save(attempt, player);
      return { events: [{ name: 'spResult', data: payloads.resultPayload(game, player, { outcome: 'timeout', scoreRatio: 0, points: 0, bonus: 0 }) }] };
    }

    return { error: 'bad-op' };
  }

  // Dos dispositivos a la vez: si otro guardó antes, se vuelve a cargar y se reintenta una vez.
  async function act(hw, who, op, value, now = Date.now()) {
    let out;
    const ctx = {};
    try {
      out = await actOnce(hw, who, op, value, now, ctx);
    } catch (err) {
      if (!(err instanceof ConflictError)) throw err;
      out = await actOnce(hw, who, op, value, now, ctx);
    }
    // Puntos y racha actuales, para el encabezado de la pantalla del alumno.
    if (!out.error) {
      const gd = ctx.player ? ctx.player.gameData : emptyGameData();
      out.score = Number(gd.score) || 0;
      out.streak = Number(gd.streak) || 0;
      out.title = hw.title;
      out.language = hw.language || '';
    }
    return out;
  }

  // ----- Resultados (docente) -----

  // Un intento sin acabar en un deure cerrado cuenta como terminado, con sus puntos.
  async function results(hw, now = Date.now()) {
    const collection = await getHomeworkAttemptsCollection();
    const all = await collection.find({ code: hw.code }).sort({ studentKey: 1, attemptNo: 1 }).toArray();
    const closed = !isOpen(hw, now);
    const byStudent = new Map();
    all.forEach((a) => {
      if (!byStudent.has(a.studentKey)) byStudent.set(a.studentKey, []);
      byStudent.get(a.studentKey).push(a);
    });
    const rows = [];
    const bestPlayers = [];
    const statSources = [];
    // Datos en bruto de cada intento (el router los convierte en respuestas legibles y no los publica).
    const attemptSources = [];
    byStudent.forEach((list) => {
      const scored = list.map((a) => ({ a, score: Number(a.gameData && a.gameData.score) || 0 }));
      const best = scored.reduce((m, s) => (s.score > m.score ? s : m), scored[0]);
      // Intentos que cuentan para la media: los acabados (o todos, si el deber ya está cerrado).
      const mode = scoringOf(hw);
      const average = mode === 'average';
      const countedAll = scored.filter((s) => s.a.finished || closed);
      const counted = countedAll.length ? countedAll : [best];
      // Intento que representa al alumno: el mejor, el primero o el último contado (la media no tiene uno solo).
      const pick = mode === 'first' ? scored[0] : (mode === 'last' ? (countedAll.length ? countedAll[countedAll.length - 1] : scored[scored.length - 1]) : best);
      const finalScore = average ? countedScore(hw, counted.map((s) => s.score)) : pick.score;
      const mean = (key) => Math.round(counted.reduce((sum, s) => sum + (Number(s.a.gameData && s.a.gameData[key]) || 0), 0) / counted.length);
      const last = list[list.length - 1];
      const state = last.finished ? 'finished' : (closed ? 'expired' : (sp.ensureState({ gameData: last.gameData }).index > 0 ? 'in-progress' : 'not-started'));
      rows.push({
        name: list[0].name,
        icon: list[0].icon || '',
        state,
        attempts: list.length,
        bestScore: finalScore,
        // Aciertos con los parciales por su valor y cuántos parciales hay (media entre los intentos que cuentan, si es la media).
        weightedCorrect: average ? counted.reduce((sum, s) => sum + weightedOf(s.a.gameData).weighted, 0) / counted.length : weightedOf(pick.a.gameData).weighted,
        partialCount: average ? Math.round(counted.reduce((sum, s) => sum + weightedOf(s.a.gameData).partial, 0) / counted.length) : weightedOf(pick.a.gameData).partial,
        correctCount: average ? mean('correctCount') : (pick.a.gameData.correctCount || 0),
        wrongCount: average ? mean('wrongCount') : (pick.a.gameData.wrongCount || 0),
        answered: (pick.a.gameData.answerHistory || []).length,
        finishedAt: pick.a.finishedAt || null,
        wrong: average ? mean('wrongCount') : (pick.a.gameData.wrongCount || 0),
        unanswered: Math.max(0, totalQuestionsOf(hw) - (pick.a.gameData.answerHistory || []).length),
        streak: Number(pick.a.gameData.bestStreak) || 0,
        avgSeconds: avgSecondsOf(pick.a.gameData.answerHistory),
        sumSeconds: sumSecondsOf(pick.a.gameData.answerHistory),
        realSeconds: pick.a.finished ? realSecondsOf(pick.a.startedAt, pick.a.finishedAt) : null,
        // Detalle de cada intento (W28): para ver los intentos por separado.
        attemptList: list.map((a) => ({
          attemptNo: a.attemptNo,
          finished: !!a.finished,
          score: Number(a.gameData && a.gameData.score) || 0,
          correctCount: Number(a.gameData && a.gameData.correctCount) || 0,
          wrongCount: Number(a.gameData && a.gameData.wrongCount) || 0,
          unanswered: Math.max(0, totalQuestionsOf(hw) - ((a.gameData && a.gameData.answerHistory) || []).length),
          streak: Number(a.gameData && a.gameData.bestStreak) || 0,
          avgSeconds: avgSecondsOf(a.gameData && a.gameData.answerHistory),
          sumSeconds: sumSecondsOf(a.gameData && a.gameData.answerHistory),
          realSeconds: a.finished ? realSecondsOf(a.startedAt, a.finishedAt) : null,
          finishedAt: a.finishedAt || null
        }))
      });
      list.forEach((a) => attemptSources.push({ name: list[0].name, attemptNo: a.attemptNo, gameData: a.gameData || {} }));
      bestPlayers.push({ name: list[0].name, icon: list[0].icon || '', gameData: { ...pick.a.gameData, score: finalScore } });
      // Fuente de la estadística por pregunta: el mejor intento, o todos los que cuentan si se hace la media.
      statSources.push(...(average ? counted.map((s) => s.a.gameData) : [pick.a.gameData]));
    });
    rows.sort((x, y) => y.bestScore - x.bestScore || x.name.localeCompare(y.name, 'es'));
    // Posición en empate: misma posición para quien tiene la misma puntuación (1, 2, 2, 4…).
    rows.forEach((r, i) => { r.position = i > 0 && rows[i - 1].bestScore === r.bestScore ? rows[i - 1].position : i + 1; });
    // Estadística por pregunta, sobre el mejor intento de cada alumno (o sobre todos, con la media).
    const questionStats = hw.questions.map((q, i) => {
      let answered = 0;
      let correct = 0;
      let partial = 0;
      let weighted = 0;
      statSources.forEach((gd) => {
        const h = (gd.answerHistory || []).find((x) => x.questionNumber === i + 1);
        if (h) {
          answered += 1;
          const ratio = Number(h.scoreRatio);
          if (h.isCorrect) { correct += 1; weighted += 1; } else if (ratio > 0 && ratio < 1) { partial += 1; weighted += ratio; }
        }
      });
      return { number: i + 1, question: q.question, type: q.type, answered, correct, partial, weighted };
    });
    bestPlayers.sort((x, y) => (y.gameData.score || 0) - (x.gameData.score || 0));
    return { rows, questionStats, bestPlayers, attemptSources, students: rows.length, finishedAttempts: all.filter((a) => a.finished).length };
  }

  return {
    createHomework, getByCode, listForOwner, setStatus, extendDeadline, remove,
    publicInfo, isOpen, join, act, results, attemptsCsvOf, renameStudent, removeStudent, removeAttempt,
    // Para pruebas
    _internals: { normalizeCode, hashRecovery, studentKeyOf, randomString }
  };
};

module.exports.attemptsCsvOf = attemptsCsvOf;
module.exports.ALPHABET = ALPHABET;
module.exports.CODE_LENGTH = CODE_LENGTH;
