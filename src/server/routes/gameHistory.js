// Registre de partides de l'usuari amb sessió: llistat i descàrrega de l'informe (només les pròpies).
const express = require('express');

const { logRouteError, logEvent } = require('../logging/events');
module.exports = function createGameHistoryRouter({ gameHistory, liveControl }) {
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
      return res.json(await gameHistory.listForOwner(req.user.id, { all }));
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

  return router;
};
