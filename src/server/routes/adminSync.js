// Sincronización stage ↔ prod por paquetes (solo administración). Ver .local/SYNC_HOWTO.md y services/sync.js.
const express = require('express');
const multer = require('multer');
const { logRouteError, logEvent } = require('../logging/events');
const repos = require('../data/repositories');
const createSyncService = require('../services/sync');

const MAX_PACKAGE_BYTES = 50 * 1024 * 1024;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PACKAGE_BYTES } });
const LIST_LIMIT = 500;

module.exports = function createAdminSyncRouter({ requireRole, appVersion }) {
  const router = express.Router();
  const envName = process.env.NODE_ENV === 'staging' ? 'stage' : 'prod';
  const service = createSyncService({
    getGamesCollection: repos.getGamesCollection,
    getGameHistoryCollection: repos.getGameHistoryCollection,
    getHomeworksCollection: repos.getHomeworksCollection,
    getHomeworkAttemptsCollection: repos.getHomeworkAttemptsCollection,
    getUsersCollection: repos.getUsersCollection,
    appVersion,
    source: envName
  });
  const admin = requireRole('admin');

  function readPackage(req) {
    if (!req.file) return { error: 'no-file' };
    try { return { pkg: JSON.parse(req.file.buffer.toString('utf8')) }; } catch (err) { return { error: 'bad-json' }; }
  }

  // Lista de elementos exportables (sin preguntas ni informes completos). ?kind=quizzes|gameHistory|homeworks&q=texto
  router.get('/api/admin/sync/candidates', admin, async (req, res) => {
    try {
      const kind = String(req.query.kind || 'quizzes');
      const q = String(req.query.q || '').trim().toLowerCase();
      const has = (v) => !q || String(v || '').toLowerCase().includes(q);
      let items;
      if (kind === 'quizzes') {
        const docs = await (await repos.getGamesCollection()).find({}, { projection: { id: 1, name: 1, ownerEmail: 1, ownerNickname: 1, updatedAt: 1 } }).sort({ id: -1 }).toArray();
        items = docs.filter((d) => has(d.name) || has(d.ownerEmail)).map((d) => ({ key: String(d.id), label: d.name, owner: d.ownerEmail || d.ownerNickname || '', date: d.updatedAt || null }));
      } else if (kind === 'gameHistory') {
        const docs = await (await repos.getGameHistoryCollection()).find({ status: { $ne: 'running' } }, { projection: { csv: 0, icons: 0 } }).sort({ finishedAt: -1 }).toArray();
        items = docs.filter((d) => has(d.quizName) || has(d.pin)).map((d) => ({ key: String(d._id), label: `${d.quizName} (PIN ${d.pin})`, owner: d.ownerId, date: d.finishedAt }));
      } else if (kind === 'homeworks') {
        const docs = await (await repos.getHomeworksCollection()).find({}, { projection: { questions: 0 } }).sort({ createdAt: -1 }).toArray();
        items = docs.filter((d) => has(d.title) || has(d.code) || has(d.ownerNickname)).map((d) => ({ key: d.code, label: d.title, owner: d.ownerNickname || d.ownerId, date: d.createdAt }));
      } else {
        return res.status(400).json({ error: 'bad-kind' });
      }
      res.json({ env: envName, truncated: items.length > LIST_LIMIT, items: items.slice(0, LIST_LIMIT) });
    } catch (err) {
      logRouteError(err, { route: 'sync-candidates' });
      res.status(500).json({ error: 'server-error' });
    }
  });

  // Descarga el paquete. Body: { quizzes: [id], gameHistory: [_id], homeworks: [code], obfuscate: true|false }
  router.post('/api/admin/sync/export', admin, async (req, res) => {
    try {
      const body = req.body || {};
      const sel = { quizzes: body.quizzes || [], gameHistory: body.gameHistory || [], homeworks: body.homeworks || [] };
      if (![sel.quizzes, sel.gameHistory, sel.homeworks].every(Array.isArray)) return res.status(400).json({ error: 'bad-selection' });
      if (!sel.quizzes.length && !sel.gameHistory.length && !sel.homeworks.length) return res.status(400).json({ error: 'empty-selection' });
      const pkg = await service.exportPackage(sel, { obfuscate: body.obfuscate !== false });
      logEvent('sync-export', { by: req.user.email, quizzes: pkg.quizzes.length, gameHistory: pkg.gameHistory.length, homeworks: pkg.homeworks.length, obfuscated: pkg.obfuscated });
      res.setHeader('Content-Disposition', `attachment; filename="eduhoot-sync-${envName}-${new Date().toISOString().slice(0, 10)}.json"`);
      res.type('application/json').send(JSON.stringify(pkg));
    } catch (err) {
      logRouteError(err, { route: 'sync-export' });
      res.status(500).json({ error: 'server-error' });
    }
  });

  // Previsualización: no escribe. Multipart con el campo `file`.
  router.post('/api/admin/sync/preview', admin, upload.single('file'), async (req, res) => {
    try {
      const { pkg, error } = readPackage(req);
      if (error) return res.status(400).json({ error });
      const out = await service.previewPackage(pkg);
      if (out.error) return res.status(400).json(out);
      res.json({ env: envName, ...out });
    } catch (err) {
      logRouteError(err, { route: 'sync-preview' });
      res.status(500).json({ error: 'server-error' });
    }
  });

  // Importa. Multipart: `file`, `actions` (JSON {"kind|clave": "skip|overwrite|copy"}), `ownerFallback` (admin|skip)
  // y `confirm` (debe ser el nombre del entorno destino: «stage» o «prod»).
  router.post('/api/admin/sync/apply', admin, upload.single('file'), async (req, res) => {
    try {
      if (String(req.body.confirm || '').trim().toLowerCase() !== envName) return res.status(400).json({ error: 'confirm-mismatch', env: envName });
      const { pkg, error } = readPackage(req);
      if (error) return res.status(400).json({ error });
      let actions = {};
      try { actions = req.body.actions ? JSON.parse(req.body.actions) : {}; } catch (err) { return res.status(400).json({ error: 'bad-actions' }); }
      const ownerFallback = req.body.ownerFallback === 'skip' ? 'skip' : 'admin';
      const report = await service.applyPackage(pkg, actions, { ownerFallback, adminUserId: req.user.id });
      if (report.error) return res.status(400).json(report);
      logEvent('sync-import', { by: req.user.email, from: pkg.source, created: report.created, updated: report.updated, skipped: report.skipped }, 'warn');
      res.json({ env: envName, ...report });
    } catch (err) {
      logRouteError(err, { route: 'sync-apply' });
      res.status(500).json({ error: 'server-error' });
    }
  });

  return router;
};
