const express = require('express');
const { logRouteError, logEvent } = require('../logging/events');
const { logger } = require('../logger');
const { markViewableQuizzes } = require('../utils/quizAccess');
const { parseReportResults } = require('../services/reportResults');

// Deures asíncrons: rutes de l'alumnat (/api/homework/:code/…, sense compte) i del
// docent (/api/homeworks, amb sessió). La lògica és en services/homework.js.
const STUDENT_ERRORS = {
  'bad-name': 400, 'bad-recovery': 401, 'name-taken': 409, closed: 403, full: 409,
  'attempt-running': 409, 'no-attempts-left': 403, 'bad-op': 400
};

// Límit d'intents fallits del codi de recuperació (força bruta). Per IP+deure+nom (10) i, com a
// reserva, per deure+nom sense IP (200), cada 10 minuts.
function createRecoveryLimiter() {
  const windowMs = 10 * 60 * 1000;
  const hits = new Map();
  function bump(key, now) {
    const e = hits.get(key);
    if (!e || now - e.start > windowMs) { hits.set(key, { start: now, count: 1 }); return; }
    e.count += 1;
  }
  function over(key, max, now) {
    const e = hits.get(key);
    return !!e && now - e.start <= windowMs && e.count >= max;
  }
  return {
    blocked(ip, code, name, now = Date.now()) {
      return over(`${ip}|${code}|${name}`, 10, now) || over(`${code}|${name}`, 200, now);
    },
    fail(ip, code, name, now = Date.now()) {
      bump(`${ip}|${code}|${name}`, now);
      bump(`${code}|${name}`, now);
      if (hits.size > 5000) for (const [k, v] of hits) if (now - v.start > windowMs) hits.delete(k);
    }
  };
}

module.exports = function createHomeworkRouter({ homework, requireRole, findGameById, canUseQuiz, liveSessionToCsv, buildReportFileName }) {
  const router = express.Router();
  const limiter = createRecoveryLimiter();

  async function loadHomework(req, res) {
    const hw = await homework.getByCode(req.params.code);
    if (!hw) { res.status(404).json({ error: 'not-found' }); return null; }
    return hw;
  }

  function nameOf(req) { return String((req.body && req.body.name) || '').trim().toLowerCase(); }

  // ----- Alumnado -----

  router.get('/api/homework/:code', async (req, res) => {
    try {
      const hw = await loadHomework(req, res);
      if (hw) res.json(homework.publicInfo(hw));
    } catch (err) { logRouteError(err); res.status(500).json({ error: 'server-error' }); }
  });

  router.post('/api/homework/:code/join', async (req, res) => {
    try {
      const hw = await loadHomework(req, res);
      if (!hw) return;
      const body = req.body || {};
      const key = nameOf(req);
      if (body.recovery && limiter.blocked(req.ip, hw.code, key)) return res.status(429).json({ error: 'too-many-attempts' });
      const out = await homework.join(hw, body);
      if (out.error) {
        if (out.error === 'bad-recovery') limiter.fail(req.ip, hw.code, key);
        return res.status(STUDENT_ERRORS[out.error] || 400).json({ error: out.error });
      }
      logger.info('Alumne entra en un deure', { tag: 'homework-join', gameMode: 'homework', homeworkCode: hw.code, quizId: hw.quizId, quizName: hw.quizName || hw.title });
      return res.json({ ok: true, ...out, homework: homework.publicInfo(hw) });
    } catch (err) { logRouteError(err); return res.status(500).json({ error: 'server-error' }); }
  });

  router.post('/api/homework/:code/act', async (req, res) => {
    try {
      const hw = await loadHomework(req, res);
      if (!hw) return;
      const body = req.body || {};
      const key = nameOf(req);
      if (limiter.blocked(req.ip, hw.code, key)) return res.status(429).json({ error: 'too-many-attempts' });
      const out = await homework.act(hw, { name: body.name, recovery: body.recovery }, String(body.op || ''), body.value);
      if (out.error) {
        if (out.error === 'bad-recovery') limiter.fail(req.ip, hw.code, key);
        return res.status(STUDENT_ERRORS[out.error] || 400).json({ error: out.error });
      }
      return res.json({ ok: true, ...out });
    } catch (err) { logRouteError(err); return res.status(500).json({ error: 'server-error' }); }
  });

  // ----- Docente -----

  function mine(req, hw) {
    return String(hw.ownerId) === String(req.user.id) || req.user.role === 'admin';
  }

  // Un admin que toca un deber de otra persona deja rastro en los logs.
  function adminAudit(req, hw, action) {
    if (req.user.role === 'admin' && String(hw.ownerId) !== String(req.user.id)) {
      logEvent('admin-action', { by: req.user.email, action, target: 'deber', code: hw.code, ownerId: String(hw.ownerId || '') }, 'warn');
    }
  }

  router.post('/api/homeworks', requireRole('editor'), async (req, res) => {
    try {
      const body = req.body || {};
      const quiz = await findGameById(body.quizId);
      if (!quiz || !canUseQuiz(quiz, req.user)) return res.status(404).json({ error: 'quiz-not-found' });
      const out = await homework.createHomework({
        ownerId: req.user.id, ownerNickname: req.user.nickname, quiz,
        title: body.title, deadline: body.deadline, maxAttempts: body.maxAttempts, options: body.options
      });
      if (out.error) return res.status(400).json({ error: out.error });
      logger.info('Deure creat', { tag: 'homework-create', gameMode: 'homework', homeworkCode: out.homework.code, quizId: quiz.id, quizName: quiz.name, maxAttempts: out.homework.maxAttempts });
      return res.json({ ok: true, homework: homework.publicInfo(out.homework) });
    } catch (err) { logRouteError(err); return res.status(500).json({ error: 'server-error' }); }
  });

  router.get('/api/homeworks', requireRole('editor'), async (req, res) => {
    try {
      // ?all=1 (solo administración): deberes de todos los usuarios, con el nombre de su propietario.
      const all = req.user.role === 'admin' && req.query.all === '1';
      const list = await homework.listForOwner(req.user.id, { all, quizId: String(req.query.quizId || '') });
      const items = list.map((h) => ({ ...homework.publicInfo(h), status: h.status, createdAt: h.createdAt, students: h.students, finishedAttempts: h.finishedAttempts, ...(all ? { ownerId: String(h.ownerId || ''), ownerName: h.ownerNickname || '' } : {}) }));
      res.json(await markViewableQuizzes(items, { findGameById, canUseQuiz }, { ...req.user }));
    } catch (err) { logRouteError(err); res.status(500).json({ error: 'server-error' }); }
  });

  router.get('/api/homeworks/:code/results', requireRole('editor'), async (req, res) => {
    try {
      const hw = await loadHomework(req, res);
      if (!hw) return;
      if (!mine(req, hw)) return res.status(403).json({ error: 'forbidden' });
      adminAudit(req, hw, 'results');
      const out = await homework.results(hw);
      // Qué contestó cada alumno en cada pregunta de cada intento: se reutiliza el formateo del informe CSV.
      const gameLike = { gameData: { quizName: hw.title, questions: hw.questions, totalQuestions: hw.totalQuestions, options: hw.options } };
      const answersOf = new Map();
      const expected = new Map();
      (out.attemptSources || []).forEach((src) => {
        const parsed = parseReportResults(liveSessionToCsv(gameLike, [{ name: src.name, gameData: src.gameData }]));
        const history = Array.isArray(src.gameData && src.gameData.answerHistory) ? src.gameData.answerHistory : [];
        const answers = (parsed.players[0] ? parsed.players[0].answers : []).map((a) => {
          if (a.result !== 'partial') return a;
          const entry = history.find((h) => Number(h.questionNumber) === a.number);
          const ratio = Number(entry && entry.scoreRatio);
          return { ...a, ratio: ratio > 0 && ratio < 1 ? ratio : null };
        });
        answersOf.set(`${src.name}\u0000${src.attemptNo}`, answers);
        parsed.questions.forEach((q) => { if (!expected.has(q.number)) expected.set(q.number, q.expected); });
      });
      const rows = out.rows.map((r) => ({ ...r, attemptList: (r.attemptList || []).map((a) => ({ ...a, answers: answersOf.get(`${r.name}\u0000${a.attemptNo}`) || [] })) }));
      const questionStats = out.questionStats.map((q) => ({ ...q, expected: expected.get(q.number) || '' }));
      const [info] = await markViewableQuizzes([{ ...homework.publicInfo(hw), status: hw.status }], { findGameById, canUseQuiz }, { ...req.user });
      return res.json({ homework: info, rows, questionStats, students: out.students, finishedAttempts: out.finishedAttempts });
    } catch (err) { logRouteError(err); return res.status(500).json({ error: 'server-error' }); }
  });

  router.get('/api/homeworks/:code/report.csv', requireRole('editor'), async (req, res) => {
    try {
      const hw = await loadHomework(req, res);
      if (!hw) return;
      if (!mine(req, hw)) {
        logEvent('report-download', { kind: 'homework', code: hw.code, outcome: 'denied', status: 403, reason: 'not-owner' }, 'warn');
        return res.status(403).json({ error: 'forbidden' });
      }
      adminAudit(req, hw, 'report-download');
      const out = await homework.results(hw);
      const gameLike = { gameData: { quizName: hw.title, questions: hw.questions, totalQuestions: hw.totalQuestions, options: hw.options } };
      const csv = liveSessionToCsv(gameLike, out.bestPlayers);
      const fileName = buildReportFileName({ quizName: hw.title, pin: hw.code, timestampMs: Date.now(), prefix: 'deure' });
      logEvent('report-download', { kind: 'homework', code: hw.code, outcome: 'ok', bytes: csv.length });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return res.send(csv);
    } catch (err) { logRouteError(err); return res.status(500).json({ error: 'server-error' }); }
  });

  // CSV con un renglón por intento de cada alumno (W28, descarga aparte del resumen por alumno).
  router.get('/api/homeworks/:code/attempts.csv', requireRole('editor'), async (req, res) => {
    try {
      const hw = await loadHomework(req, res);
      if (!hw) return;
      if (!mine(req, hw)) return res.status(403).json({ error: 'forbidden' });
      adminAudit(req, hw, 'attempts-download');
      const out = await homework.results(hw);
      const csv = homework.attemptsCsvOf(out.rows);
      const fileName = buildReportFileName({ quizName: hw.title, pin: hw.code, timestampMs: Date.now(), prefix: 'intents' });
      logEvent('report-download', { kind: 'homework-attempts', code: hw.code, outcome: 'ok', bytes: csv.length });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return res.send(csv);
    } catch (err) { logRouteError(err); return res.status(500).json({ error: 'server-error' }); }
  });

  // Cerrar, reabrir o cambiar la fecha límite.
  router.patch('/api/homeworks/:code', requireRole('editor'), async (req, res) => {
    try {
      const hw = await loadHomework(req, res);
      if (!hw) return;
      if (!mine(req, hw)) return res.status(403).json({ error: 'forbidden' });
      adminAudit(req, hw, 'update');
      const body = req.body || {};
      if (body.deadline !== undefined) {
        if (!(await homework.extendDeadline(hw, body.deadline))) return res.status(400).json({ error: 'bad-deadline' });
      } else if (body.status === 'closed' || body.status === 'open') {
        await homework.setStatus(hw, body.status);
      } else {
        return res.status(400).json({ error: 'nothing-to-change' });
      }
      const fresh = await homework.getByCode(hw.code);
      return res.json({ ok: true, homework: { ...homework.publicInfo(fresh), status: fresh.status } });
    } catch (err) { logRouteError(err); return res.status(500).json({ error: 'server-error' }); }
  });

  // ----- Correcciones de administración sobre los registros de un deber (solo admin) -----

  const adminLog = (req, hw, action, extra) => logEvent('admin-action', { by: req.user.email, action, target: 'deber', code: hw.code, ownerId: String(hw.ownerId || ''), ...extra }, 'warn');
  const failOf = (res, out) => res.status(out.error === 'not-found' ? 404 : 400).json({ error: out.error });

  // Cambiar el nombre de un alumno (en todos sus intentos).
  router.patch('/api/homeworks/:code/students', requireRole('admin'), async (req, res) => {
    try {
      const hw = await loadHomework(req, res);
      if (!hw) return;
      const out = await homework.renameStudent(hw, String((req.body || {}).from || ''), (req.body || {}).to);
      if (out.error) return failOf(res, out);
      adminLog(req, hw, 'rename-student');
      return res.json({ ok: true, name: out.name });
    } catch (err) { logRouteError(err); return res.status(500).json({ error: 'server-error' }); }
  });

  // Quitar a un alumno con todos sus intentos.
  router.delete('/api/homeworks/:code/students', requireRole('admin'), async (req, res) => {
    try {
      const hw = await loadHomework(req, res);
      if (!hw) return;
      const out = await homework.removeStudent(hw, String(req.query.name || ''));
      if (out.error) return failOf(res, out);
      adminLog(req, hw, 'delete-student', { attempts: out.removed });
      return res.json({ ok: true });
    } catch (err) { logRouteError(err); return res.status(500).json({ error: 'server-error' }); }
  });

  // Quitar un intento de un alumno.
  router.delete('/api/homeworks/:code/attempts', requireRole('admin'), async (req, res) => {
    try {
      const hw = await loadHomework(req, res);
      if (!hw) return;
      const out = await homework.removeAttempt(hw, String(req.query.name || ''), req.query.attemptNo);
      if (out.error) return failOf(res, out);
      adminLog(req, hw, 'delete-attempt', { attemptNo: Number(req.query.attemptNo) });
      return res.json({ ok: true });
    } catch (err) { logRouteError(err); return res.status(500).json({ error: 'server-error' }); }
  });

  router.delete('/api/homeworks/:code', requireRole('editor'), async (req, res) => {
    try {
      const hw = await loadHomework(req, res);
      if (!hw) return;
      if (!mine(req, hw)) return res.status(403).json({ error: 'forbidden' });
      adminAudit(req, hw, 'delete');
      await homework.remove(hw);
      return res.json({ ok: true });
    } catch (err) { logRouteError(err); return res.status(500).json({ error: 'server-error' }); }
  });

  return router;
};
module.exports.createRecoveryLimiter = createRecoveryLimiter;
