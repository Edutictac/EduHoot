const fs = require('fs');
const path = require('path');
const { joinOrderItemsForCsv } = require('./orderQuestion');
const { splitAcceptedAnswers, parseLenientNumber, getQuestionMeta, formatMatchingPairs, orderDisplayOf } = require('../questionUtils');

const finishedSessionReports = new Map(); // pin -> { csv, hostId, createdAt, cleanupTimer }
// Cuánto tiempo se conserva el informe de una partida terminada. Por defecto 24 h; el admin lo cambia en
// «Configuración» de /admin/logs (colección appSettings, _id 'reports'). Solo afecta a los informes nuevos.
const DEFAULT_REPORT_TTL_HOURS = 24;
const MIN_REPORT_TTL_HOURS = 1;
const MAX_REPORT_TTL_HOURS = 168; // 7 días
let reportTtlMs = DEFAULT_REPORT_TTL_HOURS * 60 * 60 * 1000;

function normalizeReportTtlHours(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return DEFAULT_REPORT_TTL_HOURS;
  return Math.max(MIN_REPORT_TTL_HOURS, Math.min(MAX_REPORT_TTL_HOURS, n));
}
function getReportTtlHours() { return reportTtlMs / (60 * 60 * 1000); }
function setReportTtlHours(value) {
  const hours = normalizeReportTtlHours(value);
  reportTtlMs = hours * 60 * 60 * 1000;
  return hours;
}
const FINISHED_SESSION_REPORT_DIR = path.join(__dirname, '../../logs/finished-session-reports');
const { avgSecondsOf, sumSecondsOf } = require('./answerStats');

function escapeCsvField(value) {
  const str = String(value === undefined || value === null ? '' : value);
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// Convierte un texto libre (nombre de quiz, con acentos/espacios/emojis) en un
// fragmento seguro para un nombre de fichero: sin acentos, solo [a-z0-9-].
function slugifyForFilename(value, maxLength = 60) {
  const normalized = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized.slice(0, maxLength).replace(/-+$/, '');
}

// Timestamp compacto y ordenable para nombres de fichero: 20261104-153045 (hora UTC).
function formatTimestampForFilename(ms) {
  const iso = new Date(ms || Date.now()).toISOString();
  return iso.slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
}

function buildReportFileName({ quizName, pin, timestampMs }) {
  const quizSlug = slugifyForFilename(quizName);
  const parts = ['informe'];
  if (quizSlug) parts.push(quizSlug);
  parts.push(formatTimestampForFilename(timestampMs));
  parts.push(String(pin || '').replace(/[^a-z0-9-_]+/gi, '_'));
  return `${parts.join('-')}.csv`;
}

// CSV de preguntes d'un quiz: slug del nom i data/hora de la descàrrega, per a
// no sobreescriure ni confondre dos exportacions del mateix quiz.
function buildQuizCsvFileName(quizName, timestampMs) {
  return `${slugifyForFilename(quizName) || 'quiz'}-${formatTimestampForFilename(timestampMs)}.csv`;
}

function quizToCsv(quiz) {
  const header = 'tipo;pregunta;r1;r2;r3;r4;tiempo;correcta;imagen;video;texto;numero;tolerancia';
  const lines = (quiz.questions || []).map((q) => {
    const answers = Array.isArray(q.answers) ? q.answers : ['', '', '', ''];
    const type = (q && q.type) ? String(q.type) : 'quiz';
    let correctVals = Array.isArray(q && q.correctAnswers) && q.correctAnswers.length
      ? q.correctAnswers.join(',')
      : (q && q.correct ? q.correct : 1);
    if (type === 'poll') correctVals = '';

    let texto = '';
    let numero = '';
    let tolerancia = '';

    if (type === 'short-answer') {
      const accepted = Array.isArray(q.acceptedAnswers)
        ? q.acceptedAnswers
        : splitAcceptedAnswers(q.texto || q.correctText || q.correcta || q.correct);
      texto = accepted.join('|');
      // Compatibilidad: en correctVals también ponemos las respuestas.
      correctVals = texto;
    }

    // Ordenar: els elements en ordre correcte a `texto`, separats per «|».
    if (type === 'order') {
      texto = joinOrderItemsForCsv(q.items);
      // Puntuació i disposició: les columnes numero i tolerancia (no les usa ordenar).
      numero = String(Number.isInteger(Number(q.orderGrading)) ? Number(q.orderGrading) : 0);
      tolerancia = q.layout === 'horizontal' ? 'horizontal' : 'vertical';
      correctVals = '';
    }

    // Correspondencia: las parejas en `texto` («a -> b | -> impostora»).
    if (type === 'matching') {
      texto = formatMatchingPairs(q.pairs || []);
      correctVals = '';
    }

    if (type === 'numeric') {
      const n = parseLenientNumber(q.numericAnswer ?? q.numero ?? q.correcta ?? q.correct);
      const t = parseLenientNumber(q.tolerance ?? q.tolerancia ?? q.numericTolerance);
      numero = n === null ? '' : String(n);
      tolerancia = t === null ? '0' : String(t);
      correctVals = numero;
    }

    const row = [
      escapeCsvField(type),
      escapeCsvField(q.question || ''),
      escapeCsvField(answers[0] || ''),
      escapeCsvField(answers[1] || ''),
      escapeCsvField(answers[2] || ''),
      escapeCsvField(answers[3] || ''),
      escapeCsvField(q.time || 20),
      escapeCsvField(correctVals),
      escapeCsvField(q.image || ''),
      escapeCsvField(q.video || ''),
      escapeCsvField(texto),
      escapeCsvField(numero),
      escapeCsvField(tolerancia)
    ];
    return row.join(';');
  });
  return [header].concat(lines).join('\n');
}

// Al arrancar el proceso, reengancha la limpieza de los informes ya escritos en disco:
// el temporizador que los borra vive solo en memoria, así que un reinicio del servidor
// (despliegue, crash, restart de PM2) lo pierde y el CSV con nombres/puntuaciones del
// alumnado se quedaría en disco para siempre. Recalculamos el tiempo restante a partir
// de la fecha de modificación del fichero y, si ya ha caducado, lo borramos ya mismo.
function resumeFinishedSessionReportCleanup() {
  let entries;
  try {
    entries = fs.readdirSync(FINISHED_SESSION_REPORT_DIR);
  } catch (err) {
    return;
  }
  const now = Date.now();
  entries
    .filter((name) => name.endsWith('.csv'))
    .forEach((csvName) => {
      const pinSafe = csvName.slice(0, -4);
      const csvPath = path.join(FINISHED_SESSION_REPORT_DIR, csvName);
      const metaPath = path.join(FINISHED_SESSION_REPORT_DIR, `${pinSafe}.json`);
      const removeFiles = () => {
        try { fs.unlinkSync(csvPath); } catch (e) { if (!e || e.code !== 'ENOENT') console.error('resumeFinishedSessionReportCleanup unlink csv', e); }
        try { fs.unlinkSync(metaPath); } catch (e) { if (!e || e.code !== 'ENOENT') console.error('resumeFinishedSessionReportCleanup unlink meta', e); }
      };
      let mtimeMs;
      try {
        mtimeMs = fs.statSync(csvPath).mtimeMs;
      } catch (err) {
        return;
      }
      const remaining = reportTtlMs - (now - mtimeMs);
      if (remaining <= 0) {
        removeFiles();
        return;
      }
      const timer = setTimeout(removeFiles, remaining);
      if (timer && typeof timer.unref === 'function') timer.unref();
    });
}
// Lee la caducidad guardada antes de repasar los ficheros del disco; si Mongo tarda o falla, se usa la actual.
async function loadReportTtlFromSettings() {
  try {
    const { getSettingsCollection } = require('../data/repositories');
    const settings = await Promise.race([
      getSettingsCollection(),
      new Promise((resolve) => { const t = setTimeout(() => resolve(null), 5000); if (t.unref) t.unref(); })
    ]);
    if (!settings) return;
    const doc = await settings.findOne({ _id: 'reports' });
    if (doc && doc.reportTtlHours !== undefined) setReportTtlHours(doc.reportTtlHours);
  } catch (err) {
    console.error('[sessionReport] no s\'ha pogut llegir la caducitat dels informes, s\'usa la per defecte', err && err.message ? err.message : err);
  }
}
loadReportTtlFromSettings().then(resumeFinishedSessionReportCleanup, resumeFinishedSessionReportCleanup);

// Factoría en vez d'exportar les funcions soltes: liveSessionToCsv necessita accedir al
// registre en viu de jugadors (players.getPlayers) quan no li passen una foto explícita
// (vore src/test/integration/sessionReport.test.js), i eixe registre és un únic Players()
// compartit, instanciat una sola vegada en server.js — no es pot duplicar ací.
module.exports = function createSessionReportService({ players, onFinished }) {
  function liveSessionToCsv(game, playersOverride) {
    const playersInGame = Array.isArray(playersOverride) ? playersOverride : (players.getPlayers(game.hostId) || []);
    const totalQuestions = Math.max(0, Number(game && game.gameData && game.gameData.totalQuestions) || 0);
    const quizName = game && game.gameData && game.gameData.quizName ? game.gameData.quizName : '';
    const questions = (game && game.gameData && Array.isArray(game.gameData.questions)) ? game.gameData.questions : [];
    const globalTimePerQuestion = Number(game && game.gameData && game.gameData.options && game.gameData.options.timePerQuestion) || 0;
    const sorted = playersInGame.slice().sort((a, b) => {
      const scoreA = Number(a && a.gameData && a.gameData.score) || 0;
      const scoreB = Number(b && b.gameData && b.gameData.score) || 0;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return String(a && a.name ? a.name : '').localeCompare(String(b && b.name ? b.name : ''), 'es');
    });

    function formatChoiceList(indices, answers) {
      const letters = ['A', 'B', 'C', 'D'];
      const list = Array.isArray(indices) ? indices : [];
      const out = [];
      list.forEach((raw) => {
        const idx = Number(raw);
        if (!Number.isFinite(idx) || idx < 1 || idx > 4) return;
        const label = letters[idx - 1] || String(idx);
        const text = (Array.isArray(answers) ? (answers[idx - 1] || '') : '').toString().trim();
        out.push(text ? `${label}: ${text}` : label);
      });
      return out.join(' | ');
    }

    // Correspondencia: «1 Francia → D París | 2 Italia → (sin pareja)», con los
    // números y letras que ve el alumnado.
    function formatMatchingList(meta, rightIndices) {
      const left = Array.isArray(meta.matchLeft) ? meta.matchLeft : [];
      const right = Array.isArray(meta.matchRight) ? meta.matchRight : [];
      const list = Array.isArray(rightIndices) ? rightIndices : [];
      return left.map((text, i) => {
        const r = list[i];
        const chosen = (r === null || r === undefined || !Number.isInteger(Number(r)) || !right[r])
          ? '(sin pareja)'
          : `${'ABCDEFGH'.charAt(r) || r + 1} ${right[r]}`;
        return `${i + 1} ${text} → ${chosen}`;
      }).join(' | ');
    }

    // Ordenar: els elements en l'ordre que els ha posat l'alumne («1 A | 2 B | …»).
    function formatOrderList(texts) {
      return texts.map((text, i) => `${i + 1} ${text}`).join(' | ');
    }

    function formatSubmissionForCsv(meta, question, submission) {
      if (submission === undefined || submission === null || submission === '') return '';
      if (meta.type === 'matching') {
        return formatMatchingList(meta, submission);
      }
      if (meta.type === 'order') {
        // La resposta són posicions de la llista barrejada: es tradueix al text de cada posició.
        const shown = orderDisplayOf(meta);
        const placed = Array.isArray(submission) ? submission : [];
        return formatOrderList(placed.map((p) => String(shown[Number(p)] === undefined ? '' : shown[Number(p)])));
      }
      if (meta.type === 'short-answer') {
        const text = submission && typeof submission === 'object' && submission.text !== undefined
          ? submission.text
          : submission;
        return String(text || '').trim();
      }
      if (meta.type === 'numeric') {
        const value = submission && typeof submission === 'object' && submission.number !== undefined
          ? submission.number
          : submission;
        return String(value === undefined || value === null ? '' : value).trim();
      }
      if (meta.type === 'multiple') {
        return formatChoiceList(Array.isArray(submission) ? submission : [], question.answers || []);
      }
      return formatChoiceList([submission], question.answers || []);
    }

    function formatCorrectForCsv(meta, question) {
      if (meta.type === 'matching') {
        return formatMatchingList(meta, meta.matchSolution);
      }
      if (meta.type === 'order') {
        return formatOrderList(Array.isArray(meta.items) ? meta.items : []);
      }
      if (meta.type === 'short-answer') {
        const accepted = Array.isArray(meta.acceptedAnswers) ? meta.acceptedAnswers : [];
        return accepted.join(' | ');
      }
      if (meta.type === 'numeric') {
        const base = (meta.numericAnswer !== undefined && meta.numericAnswer !== null) ? meta.numericAnswer : '';
        const tol = (meta.tolerance !== undefined && meta.tolerance !== null) ? meta.tolerance : 0;
        if (base === '') return '';
        return Number(tol) > 0 ? `${base} +/- ${tol}` : String(base);
      }
      return formatChoiceList(meta.correctAnswers || [], question.answers || []);
    }

    const header = 'pin;quizId;quizNombre;preguntasTotales;posicion;alumno;puntuacionFinal;aciertos;fallos;sinResponder;preguntaNumero;tipo;enunciado;tiempoLimiteSegundos;respuestaJugador;respuestaCorrecta;resultado;tiempoRespuestaMs';
    const summaryHeader = 'RESUMEN FINAL';
    const summaryColumns = 'pin;quizId;quizNombre;preguntasTotales;posicion;alumno;puntuacionFinal;aciertos;fallos;sinResponder;rachaMaxima;tiempoMedioSegundos;sumaTiempoSegundos';
    const lines = [];
    const summaryLines = [];

    sorted.forEach((player, index) => {
      const score = Number(player && player.gameData && player.gameData.score) || 0;
      const correctCount = Number(player && player.gameData && player.gameData.correctCount) || 0;
      const wrongCount = Number(player && player.gameData && player.gameData.wrongCount) || 0;
      const answered = Math.max(0, correctCount + wrongCount);
      const unanswered = Math.max(0, totalQuestions - answered);
      const answerHistory = Array.isArray(player && player.gameData && player.gameData.answerHistory)
        ? player.gameData.answerHistory
        : [];
      const historyByQuestion = new Map();
      answerHistory.forEach((entry) => {
        const num = Number(entry && entry.questionNumber);
        if (!Number.isFinite(num) || num <= 0) return;
        historyByQuestion.set(num, entry);
      });

      for (let qIdx = 0; qIdx < questions.length; qIdx += 1) {
        const questionNumber = qIdx + 1;
        const question = questions[qIdx] || {};
        const meta = getQuestionMeta(question);
        const historyEntry = historyByQuestion.get(questionNumber);
        const playerAnswer = historyEntry ? formatSubmissionForCsv(meta, question, historyEntry.submission) : '';
        const correctAnswer = formatCorrectForCsv(meta, question);
        const result = !historyEntry
          ? 'sin responder'
          : meta.type === 'poll'
            ? 'encuesta'
            : historyEntry.isCorrect
              ? 'correcta'
              : (Number(historyEntry.scoreRatio) > 0 ? 'parcial' : 'incorrecta');
        const responseMs = historyEntry && typeof historyEntry.elapsedMs === 'number'
          ? Math.max(0, Math.round(historyEntry.elapsedMs))
          : '';
        const timeLimitSeconds = globalTimePerQuestion > 0
          ? globalTimePerQuestion
          : (Number(question.time) > 0 ? Number(question.time) : 20);

        lines.push([
          escapeCsvField(game.pin),
          escapeCsvField(game.gameData && game.gameData.gameid ? game.gameData.gameid : ''),
          escapeCsvField(quizName),
          escapeCsvField(totalQuestions),
          escapeCsvField(index + 1),
          escapeCsvField(player && player.name ? player.name : ''),
          escapeCsvField(Math.round(score)),
          escapeCsvField(correctCount),
          escapeCsvField(wrongCount),
          escapeCsvField(unanswered),
          escapeCsvField(questionNumber),
          escapeCsvField(meta.type || 'quiz'),
          escapeCsvField(question.question || ''),
          escapeCsvField(timeLimitSeconds),
          escapeCsvField(playerAnswer),
          escapeCsvField(correctAnswer),
          escapeCsvField(result),
          escapeCsvField(responseMs)
        ].join(';'));
      }

      if (questions.length === 0) {
        lines.push([
          escapeCsvField(game.pin),
          escapeCsvField(game.gameData && game.gameData.gameid ? game.gameData.gameid : ''),
          escapeCsvField(quizName),
          escapeCsvField(totalQuestions),
          escapeCsvField(index + 1),
          escapeCsvField(player && player.name ? player.name : ''),
          escapeCsvField(Math.round(score)),
          escapeCsvField(correctCount),
          escapeCsvField(wrongCount),
          escapeCsvField(unanswered),
          '', '', '', '', '', '', '', ''
        ].join(';'));
      }

      summaryLines.push([
        escapeCsvField(game.pin),
        escapeCsvField(game.gameData && game.gameData.gameid ? game.gameData.gameid : ''),
        escapeCsvField(quizName),
        escapeCsvField(totalQuestions),
        escapeCsvField(index + 1),
        escapeCsvField(player && player.name ? player.name : ''),
        escapeCsvField(Math.round(score)),
        escapeCsvField(correctCount),
        escapeCsvField(wrongCount),
        escapeCsvField(unanswered),
        escapeCsvField(Number(player && player.gameData && player.gameData.bestStreak) || 0),
        escapeCsvField(avgSecondsOf(answerHistory) ?? ''),
        escapeCsvField(sumSecondsOf(answerHistory) ?? '')
      ].join(';'));
    });

    return [summaryHeader, summaryColumns]
      .concat(summaryLines)
      .concat(['', header])
      .concat(lines)
      .join('\n');
  }

  function cacheFinishedSessionReport(game, playersOverride) {
    if (!game || !game.pin) return;
    try {
      const pinKey = String(game.pin);
      const pinSafe = pinKey.replace(/[^a-z0-9-_]+/gi, '_');
      const reportPath = path.join(FINISHED_SESSION_REPORT_DIR, `${pinSafe}.csv`);
      const metaPath = path.join(FINISHED_SESSION_REPORT_DIR, `${pinSafe}.json`);
      console.log('[cacheFinishedSessionReport] pin=' + pinKey + ', path=' + reportPath);
      const prev = finishedSessionReports.get(pinKey);
      if (prev && prev.cleanupTimer) {
        clearTimeout(prev.cleanupTimer);
      }

      const csv = liveSessionToCsv(game, playersOverride);
      const hostIdAtFinish = String(game.hostId || '');
      const quizNameAtFinish = String((game.gameData && game.gameData.quizName) || '');
      const finishedAt = Date.now();
      console.log('[cacheFinishedSessionReport] csv length=' + csv.length);

      try {
        fs.mkdirSync(FINISHED_SESSION_REPORT_DIR, { recursive: true });
        fs.writeFileSync(reportPath, csv, 'utf8');
        // Guardamos el hostId, el nombre del quiz y el instante de fin junto al CSV para
        // poder verificar la autoría y nombrar el fichero descargado también cuando se
        // sirve desde disco (partida ya fuera de memoria), sin depender de que
        // finishedSessionReports siga viva.
        fs.writeFileSync(metaPath, JSON.stringify({ hostId: hostIdAtFinish, quizName: quizNameAtFinish, finishedAt }), 'utf8');
        console.log('[cacheFinishedSessionReport] file written successfully');
      } catch (diskErr) {
        console.error('[cacheFinishedSessionReport] write disk error', diskErr);
      }

      const cleanupTimer = setTimeout(() => {
        finishedSessionReports.delete(pinKey);
        try {
          fs.unlinkSync(reportPath);
        } catch (unlinkErr) {
          if (!unlinkErr || unlinkErr.code !== 'ENOENT') {
            console.error('cacheFinishedSessionReport cleanup disk error', unlinkErr);
          }
        }
        try {
          fs.unlinkSync(metaPath);
        } catch (unlinkErr) {
          if (!unlinkErr || unlinkErr.code !== 'ENOENT') {
            console.error('cacheFinishedSessionReport cleanup meta error', unlinkErr);
          }
        }
      }, reportTtlMs);
      if (cleanupTimer && typeof cleanupTimer.unref === 'function') {
        cleanupTimer.unref();
      }

      finishedSessionReports.set(pinKey, {
        csv,
        hostId: hostIdAtFinish,
        quizName: quizNameAtFinish,
        createdAt: finishedAt,
        cleanupTimer
      });
      // Registre de partides per usuari (només si la crea un usuari amb compte; la resta no es guarda).
      if (typeof onFinished === 'function') {
        const finishedPlayers = Array.isArray(playersOverride) ? playersOverride : (players.getPlayers(game.hostId) || []);
        const finishedCount = finishedPlayers.length;
        const icons = {};
        for (const pl of finishedPlayers) if (pl && pl.name && pl.icon) icons[pl.name] = pl.icon;
        Promise.resolve(onFinished({ game, csv, playersCount: finishedCount, icons })).catch((recErr) => console.error('gameHistory record error', recErr));
      }
    } catch (err) {
      console.error('cacheFinishedSessionReport error', err);
    }
  }

  return {
    quizToCsv,
    liveSessionToCsv,
    cacheFinishedSessionReport,
    finishedSessionReports,
    FINISHED_SESSION_REPORT_DIR,
    buildReportFileName,
    buildQuizCsvFileName,
    slugifyForFilename
  };
};

// Ajuste de caducidad de los informes (compartido por todo el proceso).
module.exports.getReportTtlHours = getReportTtlHours;
module.exports.setReportTtlHours = setReportTtlHours;
module.exports.normalizeReportTtlHours = normalizeReportTtlHours;
module.exports.DEFAULT_REPORT_TTL_HOURS = DEFAULT_REPORT_TTL_HOURS;
module.exports.MIN_REPORT_TTL_HOURS = MIN_REPORT_TTL_HOURS;
module.exports.MAX_REPORT_TTL_HOURS = MAX_REPORT_TTL_HOURS;

// Datos del aviso que ve el anfitrión al terminar: horas de vida del informe y si queda guardado
// en «Partides» (solo con cuenta). Va dentro del evento GameOver.
module.exports.reportNoticeOf = function reportNoticeOf(game) {
  const owner = game && game.gameData && game.gameData.ownerUserId;
  return { reportTtlHours: getReportTtlHours(), reportSaved: !!owner, reportSavedDays: require('./gameHistory').RETENTION_DAYS };
};
