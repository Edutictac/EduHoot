// Registre de partides de l'usuari amb sessió: llistat i descàrrega de l'informe (només les pròpies).
const express = require('express');

const { logRouteError, logEvent } = require('../logging/events');
const { markViewableQuizzes } = require('../utils/quizAccess');
module.exports = function createGameHistoryRouter({ gameHistory, liveControl, findGameById, canUseQuiz }) {
  const router = express.Router();
  // La administración actúa sobre cualquier partida (null = sin filtro de propietario); el resto, solo sobre las suyas.
  const scopeOf = (req) => (req.user.role === 'admin' ? null : req.user.id);
  // Rastro de las acciones de administración sobre partidas (puede ser una propia o ajena: el filtro es nulo).
  const adminAudit = (req, action) => {
    if (req.user.role === 'admin') logEvent('admin-action', { by: req.user.email, action, target: 'partida', id: req.params.id }, 'warn');
  };

  router.get('/api/partidas', async (req, res) => {
    if (!req.user) return res.status(401).json({ error: 'No autorizado.' });
    try {
      // ?all=1 (solo administración): partidas de todos los usuarios.
      const all = req.user.role === 'admin' && req.query.all === '1';
      return res.json(await markViewableQuizzes(await gameHistory.listForOwner(req.user.id, { all, quizId: String(req.query.quizId || '') }), { findGameById, canUseQuiz }, { ...req.user }));
    } catch (err) { logRouteError(err);
      return res.status(500).json({ error: 'No se pudieron cargar las partidas.' });
    }
  });

  router.get('/api/partidas/:id/report.csv', async (req, res) => {
    if (!req.user) return res.status(401).json({ error: 'No autorizado.' });
    try {
      const found = await gameHistory.csvForOwner(scopeOf(req), req.params.id);
      if (!found) {
        logEvent('report-download', { kind: 'history', id: req.params.id, outcome: 'denied', status: 404, reason: 'not-found' }, 'warn');
        return res.status(404).json({ error: 'Partida no encontrada.' });
      }
      logEvent('report-download', { kind: 'history', id: req.params.id, outcome: 'ok', bytes: found.csv.length });
      adminAudit(req, 'report-download');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${found.fileName}"`);
      return res.send(found.csv);
    } catch (err) { logRouteError(err);
      return res.status(500).json({ error: 'No se pudo generar el informe.' });
    }
  });

  router.get('/api/partidas/:id/results', async (req, res) => {
    if (!req.user) return res.status(401).json({ error: 'No autorizado.' });
    try {
      const found = await gameHistory.resultsForOwner(scopeOf(req), req.params.id);
      if (!found) return res.status(404).json({ error: 'Partida no encontrada.' });
      adminAudit(req, 'results');
      return res.json(found);
    } catch (err) { logRouteError(err);
      return res.status(500).json({ error: 'No se pudieron cargar los resultados.' });
    }
  });

  // Terminar una partida «A su ritmo» en curso (solo su dueño): cada alumno recibe su resumen y se guarda el informe.
  router.post('/api/partidas/:id/finish', async (req, res) => {
    if (!req.user) return res.status(401).json({ error: 'No autorizado.' });
    try {
      const out = liveControl && liveControl.finishByHistory ? await liveControl.finishByHistory(req.params.id, scopeOf(req)) : 'not-found';
      if (out !== 'ok') return res.status(404).json({ error: 'La partida ya no está en curso.' });
      adminAudit(req, 'finish');
      return res.json({ ok: true });
    } catch (err) { logRouteError(err);
      return res.status(500).json({ error: 'No se pudo terminar la partida.' });
    }
  });

  router.delete('/api/partidas/:id', async (req, res) => {
    if (!req.user) return res.status(401).json({ error: 'No autorizado.' });
    try {
      const done = await gameHistory.deleteForOwner(scopeOf(req), req.params.id);
      if (!done) return res.status(404).json({ error: 'Partida no encontrada.' });
      adminAudit(req, 'delete');
      // Si la partida sigue en curso en memoria, se marca para que ni sus avances ni su cierre recreen el registro.
      if (liveControl && liveControl.markHistoryDeleted) {
        liveControl.markHistoryDeleted(req.params.id);
        // Una escritura que ya estaba en vuelo pudo recrearla entre el borrado y la marca: segundo borrado idempotente.
        await gameHistory.deleteForOwner(scopeOf(req), req.params.id);
      }
      return res.json({ ok: true });
    } catch (err) { logRouteError(err);
      return res.status(500).json({ error: 'No se pudo borrar la partida.' });
    }
  });

  // ----- Correcciones de administración sobre el informe de una partida acabada (solo admin) -----

  const requireAdmin = (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'No autorizado.' });
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Permiso insuficiente' });
    return next();
  };
  // Posición del participante en el informe (opcional): distingue a quien repitió nombre en un informe antiguo.
  const positionOf = (value) => (value === undefined || value === null || value === '' || !Number.isFinite(Number(value)) ? undefined : Number(value));
  const sendEdit = (res, out) => {
    if (out.ok) return res.json({ ok: true });
    return res.status(out.error === 'not-found' ? 404 : 400).json({ error: out.error });
  };

  // Cambiar el nombre de un participante en el informe.
  router.patch('/api/partidas/:id/participants', requireAdmin, async (req, res) => {
    try {
      const body = req.body || {};
      const to = String(body.to === undefined || body.to === null ? '' : body.to).replace(/[\u0000-\u001f\u007f]/g, '').trim();
      if (!to || to.length > 30) return res.status(400).json({ error: 'bad-name' });
      const out = await gameHistory.renameParticipant(req.params.id, String(body.from || ''), to, positionOf(body.position));
      if (out.ok) adminAudit(req, 'rename-participant');
      return sendEdit(res, out);
    } catch (err) { logRouteError(err);
      return res.status(500).json({ error: 'No se pudo cambiar el nombre.' });
    }
  });

  // Quitar a un participante del informe.
  router.delete('/api/partidas/:id/participants', requireAdmin, async (req, res) => {
    try {
      const out = await gameHistory.removeParticipant(req.params.id, String(req.query.name || ''), positionOf(req.query.position));
      if (out.ok) adminAudit(req, 'delete-participant');
      return sendEdit(res, out);
    } catch (err) { logRouteError(err);
      return res.status(500).json({ error: 'No se pudo quitar al participante.' });
    }
  });

  return router;
};
