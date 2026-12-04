const express = require('express');
const fs = require('fs');
const path = require('path');
const { RANDOM_NAMES } = require('../services/randomNames');
const { logEvent } = require('../logging/events');

module.exports = function createGamesRouter({ games, players, finishedSessionReports, liveSessionToCsv, FINISHED_SESSION_REPORT_DIR, buildReportFileName }) {
  const router = express.Router();

  router.get('/api/validate-pin/:pin', (req, res) => {
    const rawPin = (req.params.pin || '').trim();
    if (!rawPin) {
      return res.json({ valid: false });
    }
    const game = games.getGameByPin(rawPin);
    if (!game) {
      return res.json({ valid: false });
    }
    // randomNames: el anfitrión ha elegido nombres aleatorios (sin escribirlos).
    // lockedName: quien ha abandonado la partida recupera su nombre (tokens del navegador).
    const tokens = String(req.query.tokens || '').split(',').filter(Boolean).slice(0, 20);
    const left = tokens.length ? (game.leftPlayers || []).find((l) => l.token && tokens.includes(l.token)) : null;
    const lockedName = left && !players.getPlayers(game.hostId).some((p) => p.name === left.name) ? left.name : null;
    const mode = game.gameData && game.gameData.options && game.gameData.options.mode === 'selfPaced' ? 'selfPaced' : 'live';
    res.json({ valid: true, mode, autoAdvanceSec: Number((game.gameData && game.gameData.options && game.gameData.options.autoAdvanceSec) || 0), randomNames: !!game.randomNames, lockedName,
      restrictSymbols: !!(game.gameData && game.gameData.options && game.gameData.options.restrictSymbols),
      restrictNumbers: !!(game.gameData && game.gameData.options && game.gameData.options.restrictNumbers) });
  });

  // Lista fija de nombres aleatorios (valenciana), independiente del idioma.
  router.get('/api/random-names', (req, res) => {
    res.json(RANDOM_NAMES);
  });

  // /join.html pregunta abans d'entrar si el nom ja està en ús en la
  // partida (issue #28). La regla de veritat és la de 'player-join'.
  router.get('/api/validate-name', (req, res) => {
    const game = games.getGameByPin((req.query.pin || '').toString().trim());
    const name = (req.query.name || '').toString();
    if (!game || !name.trim()) return res.json({ available: true });
    res.json({ available: !players.findByName(game.hostId, name) });
  });

  router.get('/api/live-games/:pin/report.csv', async (req, res) => {
    const pin = (req.params.pin || '').toString();
    const hostId = (req.query.hostId || '').toString();
    console.log('[report.csv] pin=' + pin + ', hostId=' + hostId);
    // Cada intento deja huella: motivo del rechazo y de dónde sale el informe (memoria, partida viva o disco).
    const fail = (status, reason, extra) => {
      logEvent('report-download', { kind: 'live', pin, outcome: 'denied', status, reason, ...extra }, 'warn');
      return res.status(status);
    };
    if (!pin || !hostId) {
      return fail(400, 'missing-params').json({ error: 'Faltan PIN o hostId.' });
    }

    const game = games.getGameByPin(pin);
    let csv = '';
    let quizName = '';
    let timestampMs = Date.now();
    let source = 'memory';
    const cached = finishedSessionReports.get(pin);
    if (cached && cached.csv) {
      // Partida ya finalizada: usamos siempre la foto congelada en cacheFinishedSessionReport,
      // aunque el objeto de partida siga en memoria unos segundos más (scheduleGameCleanup).
      // Recalcular en vivo aquí volvería a consultar players.getPlayers(), que para entonces
      // puede haber perdido jugadores ya desconectados, dejando el informe con un solo "ganador".
      console.log('[report.csv] found in memory cache');
      // Tras GameOver el host puede reconectar con un socket (hostId) nuevo mientras el objeto
      // de partida sigue vivo unos segundos más: aceptamos tanto el hostId congelado en el
      // momento del GameOver como el hostId actual de esa partida en memoria. Cualquier otro
      // valor se rechaza para no servir el informe (nombres y notas del alumnado) a quien solo
      // conozca el PIN.
      const matchesCachedHost = !!cached.hostId && hostId === cached.hostId;
      const matchesLiveHost = !!(game && game.hostId === hostId);
      if (!matchesCachedHost && !matchesLiveHost) {
        return fail(403, 'host-mismatch', { source: 'memory', gameInMemory: !!game }).json({ error: 'No autorizado para descargar este informe.' });
      }
      csv = cached.csv;
      quizName = cached.quizName || '';
      timestampMs = cached.createdAt || timestampMs;
    } else if (game) {
      console.log('[report.csv] game found in memory, sin cache aun: generando en vivo');
      if (game.hostId !== hostId) {
        return fail(403, 'host-mismatch', { source: 'live' }).json({ error: 'No autorizado para descargar este informe.' });
      }
      source = 'live';
      csv = liveSessionToCsv(game);
      quizName = (game.gameData && game.gameData.quizName) || '';
    } else {
      console.log('[report.csv] game NOT in memory, checking disk');
      const pinSafe = String(pin).replace(/[^a-z0-9-_]+/gi, '_');
      const reportPath = path.join(FINISHED_SESSION_REPORT_DIR, `${pinSafe}.csv`);
      const metaPath = path.join(FINISHED_SESSION_REPORT_DIR, `${pinSafe}.json`);
      console.log('[report.csv] trying to read from disk: ' + reportPath);
      try {
        source = 'disk';
        csv = fs.readFileSync(reportPath, 'utf8');
        console.log('[report.csv] file read from disk, length=' + csv.length);
      } catch (err) {
        console.log('[report.csv] file not found: ' + err.message);
        return fail(404, 'not-found').json({ error: 'Partida no encontrada o ya finalizada.' });
      }
      let storedHostId = '';
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        storedHostId = String((meta && meta.hostId) || '');
        quizName = String((meta && meta.quizName) || '');
        if (meta && meta.finishedAt) timestampMs = meta.finishedAt;
      } catch (metaErr) {
        // Informe escrito antes de introducir el sidecar, o sidecar ya expirado: no podemos
        // verificar la autoría ni recuperar quiz/fecha, así que lo dejamos pasar como hasta ahora.
        storedHostId = '';
      }
      if (storedHostId && storedHostId !== hostId) {
        return fail(403, 'host-mismatch', { source: 'disk' }).json({ error: 'No autorizado para descargar este informe.' });
      }
    }

    logEvent('report-download', { kind: 'live', pin, outcome: 'ok', source, bytes: csv.length });
    const fileName = buildReportFileName({ quizName, pin, timestampMs });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.send('﻿' + csv);
  });

  return router;
};
