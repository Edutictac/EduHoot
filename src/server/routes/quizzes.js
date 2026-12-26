const express = require('express');
const { logRouteError } = require('../logging/events');
const multer = require('multer');
const path = require('path');
const { parseCsv, diagnoseCsv, toQuestion } = require('../importCsv');
const { parseMoodleXml } = require('../services/moodleXmlImport');
const { parseGift } = require('../services/giftImport');
const { detectImportFormat } = require('../services/importFormat');
const {
  getGamesCollection,
  getUsersCollection,
  getRatingsCollection,
  getRatingVotesCollection
} = require('../data/repositories');
const { logger } = require('../logger');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });
const uploadRate = new Map(); // clave: ip -> { count, windowStart }

function uploadRateLimiter(req, res, next) {
  // Permite suspender temporalmente el límite durante talleres con IP compartida.
  if (process.env.UPLOAD_CSV_RATE_LIMIT_DISABLED === 'true') return next();
  const windowMs = 10 * 60 * 1000; // 10 minutos
  const configuredMax = Number.parseInt(process.env.UPLOAD_CSV_RATE_LIMIT_MAX, 10);
  const max = Number.isInteger(configuredMax) && configuredMax > 0 ? configuredMax : 10;
  const now = Date.now();
  const key = req.ip || req.connection.remoteAddress || 'unknown';
  const entry = uploadRate.get(key) || { count: 0, windowStart: now };
  if (now - entry.windowStart > windowMs) {
    entry.count = 0;
    entry.windowStart = now;
  }
  entry.count += 1;
  uploadRate.set(key, entry);
  if (entry.count > max) {
    return res.status(429).json({ error: 'Límite de subidas alcanzado. Intenta más tarde.' });
  }
  // limpieza ocasional
  if (uploadRate.size > 1000) {
    for (const [k, v] of uploadRate.entries()) {
      if (now - v.windowStart > windowMs) uploadRate.delete(k);
    }
  }
  return next();
}

function logEvent(tag, payload) {
  logger.info(tag, Object.assign({ tag }, payload));
}

module.exports = function createQuizzesRouter({
  findGameById,
  canUseQuiz,
  canManageQuiz,
  canCloneQuiz,
  isMultiplayerFreeTypeQuestion,
  cleanImportedText,
  cleanMetaText,
  normalizeTags,
  normalizeQuestions,
  normalizeVisibility,
  currentVisibility,
  normalizeAllowClone,
  normalizeSoloName,
  ownerTokenFromReq,
  parseTagQuery,
  matchesTags,
  selectQuizzesForUser,
  getEphemeralQuiz,
  isEphemeralExpired,
  isLocalQuizId,
  saveEphemeralQuiz,
  persistEphemeralQuiz,
  deleteEphemeralQuiz,
  buildQuizDoc,
  nextGameId,
  toFiniteNumber,
  requireResourcesIntegration,
  getTopSoloScores,
  enqueueSoloScore,
  variantFromInput,
  incrementQuizStats,
  extractKahootId,
  mapKahootQuestions,
  mirrorKahootImage,
  commons,
  quizToCsv,
  quizToMoodleXml,
  slugifyForFilename,
  buildQuizCsvFileName,
  GLOBAL_OWNER_ID,
  GLOBAL_OWNER_EMAIL,
  PUBLIC_IMPORT_SOURCE_URL
}) {
  const router = express.Router();
  // Qui consulta el quiz: l'usuari (si n'hi ha) i el token del dispositiu que va crear un quiz local.
  const viewerOf = (req) => ({ ...(req.user || {}), ownerToken: ownerTokenFromReq(req) });
  // Cookie del token del dispositiu (24 h, igual que els quizzes locals): la envia el navegador sola.
  function setOwnerCookie(req, res, token) {
    const secure = !!req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.cookie('eduh_owner', token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 24 * 60 * 60 * 1000, secure });
  }
  let catalogueImportRunning = false;

  router.get('/api/quizzes/:id', async (req, res) => {
    const quizIdParam = req.params.id;
    try {
      const quiz = await findGameById(quizIdParam);
      if (!quiz) {
        return res.status(404).json({ error: 'Quiz no encontrado.' });
      }
      if (!canUseQuiz(quiz, viewerOf(req))) {
        return res.status(403).json({ error: 'No autorizado para ver este quiz.' });
      }

      const mode = (req.query.mode || '').toString();
      const allQuestions = Array.isArray(quiz.questions) ? quiz.questions : [];
      const questions = mode === 'multiplayer'
        ? allQuestions.filter((q) => !isMultiplayerFreeTypeQuestion(q))
        : allQuestions;

      // Valoración (media y votos), como en la lista de la biblioteca.
      let ratingAvg = 0;
      let ratingCount = 0;
      try {
        const ratingsCol = await getRatingsCollection();
        const keys = [String(quiz.id)];
        if (typeof quiz.id === 'number') keys.push(quiz.id);
        const rating = await ratingsCol.findOne({ quizId: { $in: keys } }, { projection: { avg: 1, count: 1 } });
        if (rating) { ratingAvg = rating.avg || 0; ratingCount = rating.count || 0; }
      } catch (err) { logRouteError(err); }
      // El propietario (apodo) lo ve cualquiera; el correo, solo el rol admin.
      const isAdmin = !!(req.user && req.user.role === 'admin');

      return res.json({
        id: quiz.id,
        name: cleanImportedText(quiz.name || ''),
        tags: normalizeTags(quiz.tags || []),
        playsCount: quiz.playsCount || 0,
        playersCount: quiz.playersCount || 0,
        questions: normalizeQuestions(questions),
        visibility: currentVisibility(quiz),
        allowClone: normalizeAllowClone(quiz.allowClone),
        language: quiz.language || '',
        license: quiz.license || '',
        description: quiz.description || '',
        ownerId: quiz.ownerId,
        ownerNickname: quiz.ownerNickname || '',
        ownerEmail: isAdmin ? (quiz.ownerEmail || '') : '',
        createdAt: quiz.createdAt || quiz.updatedAt || null,
        updatedAt: quiz.updatedAt || quiz.createdAt || null,
        ratingAvg,
        ratingCount,
        sourceQuizName: quiz.sourceQuizName || '',
        sourceOwnerNickname: quiz.sourceOwnerNickname || '',
        sourceQuizId: quiz.sourceQuizId
      });
    } catch (err) { logRouteError(err);
      console.error('get-quiz error', err);
      return res.status(500).json({ error: 'No se pudo obtener el quiz.' });
    }
  });

  // Download quiz as CSV
  // Portada del quiz (la primera pregunta amb imatge): la carrega la biblioteca amb <img>, només per a les tarjetes visibles.
  router.get('/api/quizzes/:id/cover', async (req, res) => {
    try {
      const quiz = await findGameById(req.params.id);
      if (!quiz) return res.status(404).end();
      if (!canUseQuiz(quiz, viewerOf(req))) return res.status(403).end();
      const questions = Array.isArray(quiz.questions) ? quiz.questions : [];
      const first = questions.find((q) => q && ((typeof q.image === 'string' && q.image) || (typeof q.video === 'string' && q.video)));
      const image = first && typeof first.image === 'string' ? first.image : '';
      if (!image) return res.status(404).end();
      // URL externa o imatge pujada al mateix servidor (importació de Kahoot).
      if (/^(https?:\/\/|\/uploads\/)/i.test(image)) return res.redirect(302, image);
      // data:<tipus>[;paràmetres][;base64],<dades>: el tipus ha de ser d'imatge.
      const m = /^data:([^;,]+)([^,]*),([\s\S]*)$/i.exec(image);
      if (!m || !/^image\/(png|jpeg|gif|webp|svg\+xml)$/i.test(m[1])) return res.status(404).end();
      const base64 = /;base64$/i.test(m[2]);
      let body;
      if (base64) body = Buffer.from(m[3], 'base64');
      else {
        try { body = Buffer.from(decodeURIComponent(m[3]), 'utf8'); } catch (e) { body = Buffer.from(m[3], 'utf8'); }
      }
      res.set({
        'Content-Type': m[1],
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
        // Si s'obri directament, un SVG no pot executar scripts.
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox"
      });
      return res.send(body);
    } catch (err) { logRouteError(err);
      return res.status(500).end();
    }
  });

  router.get('/api/quizzes/:id/csv', async (req, res) => {
    const quizIdParam = req.params.id;
    try {
      const quiz = await findGameById(quizIdParam);
      if (!quiz) {
        return res.status(404).json({ error: 'Quiz no encontrado.' });
      }
      if (!canUseQuiz(quiz, viewerOf(req))) {
        return res.status(403).json({ error: 'No autorizado para descargar este quiz.' });
      }
      const csv = quizToCsv(quiz);
      const fileName = buildQuizCsvFileName(quiz.name);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return res.send(csv);
    } catch (err) { logRouteError(err);
      console.error('get-quiz-csv error', err);
      return res.status(500).json({ error: 'No se pudo generar el CSV.' });
    }
  });

  router.get('/api/quizzes/:id/moodle-xml', async (req, res) => {
    const quizIdParam = req.params.id;
    try {
      const quiz = await findGameById(quizIdParam);
      if (!quiz) {
        return res.status(404).json({ error: 'Quiz no encontrado.' });
      }
      if (!canUseQuiz(quiz, viewerOf(req))) {
        return res.status(403).json({ error: 'No autorizado para descargar este quiz.' });
      }
      const xml = quizToMoodleXml(quiz);
      const fileName = `${slugifyForFilename(quiz.name) || 'quiz'}.xml`;
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return res.send(xml);
    } catch (err) { logRouteError(err);
      console.error('get-quiz-moodle-xml error', err);
      return res.status(500).json({ error: 'No se pudo generar el XML de Moodle.' });
    }
  });

  router.get('/api/quizzes', async (req, res) => {
    try {
      const ownerToken = ownerTokenFromReq(req);
      if (ownerToken) {
        req.user = { ...(req.user || {}), ownerToken };
      }
      const normalized = parseTagQuery(req.query);
      const mineOnly = req.query.mine === '1';
      const tagMode = req.query.tagMode === 'any' ? 'any' : 'all';
      const matchesTagFilter = (quiz) => matchesTags(quiz, normalized, tagMode);
      const collection = await getGamesCollection();
      // El nombre de preguntas es compta a la base de dades: no s'envien les preguntes a la biblioteca.
      let quizzesRaw = await collection.aggregate([
        { $addFields: {
          questionCount: { $size: { $cond: [{ $isArray: '$questions' }, '$questions', []] } },
          // Primera pregunta amb imatge o vídeo: només es calcula si té imatge i l'URL del vídeo (sense dades d'imatge).
          coverMedia: { $let: {
            vars: { m: { $arrayElemAt: [{ $filter: {
              input: { $cond: [{ $isArray: '$questions' }, '$questions', []] }, as: 'q',
              cond: { $or: [
                { $and: [{ $eq: [{ $type: '$$q.image' }, 'string'] }, { $ne: ['$$q.image', ''] }] },
                { $and: [{ $eq: [{ $type: '$$q.video' }, 'string'] }, { $ne: ['$$q.video', ''] }] }
              ] }
            } }, 0] } },
            in: {
              image: { $and: [{ $eq: [{ $type: '$$m.image' }, 'string'] }, { $ne: ['$$m.image', ''] }] },
              video: { $cond: [{ $eq: [{ $type: '$$m.video' }, 'string'] },
                { $cond: [{ $lt: [{ $strLenCP: '$$m.video' }, 500] }, '$$m.video', ''] }, ''] }
            }
          } }
        } },
        { $project: { questions: 0 } }
      ]).toArray();
      if (normalized.length) {
        quizzesRaw = quizzesRaw.filter(matchesTagFilter);
      }
      if (mineOnly) {
        if (!req.user) {
          quizzesRaw = [];
        } else {
          quizzesRaw = quizzesRaw.filter((q) => {
            if (q.ownerId && req.user.id && q.ownerId.toString() === req.user.id.toString()) return true;
            if (req.user.ownerToken && q.ownerToken && q.ownerToken === req.user.ownerToken) return true;
            return false;
          });
        }
      }
      // Como en la ficha: el correo del propietario, solo para el rol admin.
      const isAdmin = !!(req.user && req.user.role === 'admin');
      const quizzes = selectQuizzesForUser(quizzesRaw, req.user).map((quiz) => ({
        id: quiz.id,
        name: cleanImportedText(quiz.name || ''),
        tags: quiz.tags || [],
        playsCount: quiz.playsCount || 0,
        playersCount: quiz.playersCount || 0,
        questionCount: Number(quiz.questionCount) || 0,
        coverImage: quiz.coverMedia && quiz.coverMedia.image ? `/api/quizzes/${encodeURIComponent(String(quiz.id))}/cover` : '',
        coverVideo: (quiz.coverMedia && quiz.coverMedia.video) || '',
        visibility: currentVisibility(quiz),
        allowClone: normalizeAllowClone(quiz.allowClone),
        ownerId: quiz.ownerId,
        ownerEmail: isAdmin ? (quiz.ownerEmail || '') : '',
        ownerNickname: quiz.ownerNickname || '',
        sourceQuizName: quiz.sourceQuizName || '',
        sourceOwnerNickname: quiz.sourceOwnerNickname || '',
        sourceQuizId: quiz.sourceQuizId,
        createdAt: quiz.createdAt || quiz.updatedAt || new Date(0),
        updatedAt: quiz.updatedAt || quiz.createdAt || null
      }));
      // Valoració (mitjana i vots) de cada quiz, com a /api/public-quizzes. Els quizzes locals no tenen valoració.
      const listRatingsCol = await getRatingsCollection();
      const listRatingKeys = new Set();
      quizzes.forEach((q) => {
        if (q.id !== undefined && q.id !== null) {
          listRatingKeys.add(String(q.id));
          if (typeof q.id === 'number') listRatingKeys.add(q.id);
        }
      });
      const listRatings = listRatingKeys.size
        ? await listRatingsCol.find({ quizId: { $in: Array.from(listRatingKeys) } }).project({ quizId: 1, avg: 1, count: 1 }).toArray()
        : [];
      const listRatingById = new Map(listRatings.map((r) => [String(r.quizId), r]));
      quizzes.forEach((q) => {
        const r = listRatingById.get(String(q.id));
        q.ratingAvg = r ? r.avg : 0;
        q.ratingCount = r ? r.count : 0;
      });
      // Añadir quizzes efímeros solicitados
      const localIdsParam = req.query.localIds;
      const localIds = Array.isArray(localIdsParam)
        ? localIdsParam
        : (typeof localIdsParam === 'string' && localIdsParam.length ? localIdsParam.split(',') : []);
      const validLocal = [];
      for (const id of localIds) {
        const q = await getEphemeralQuiz(id);
        if (q && !isEphemeralExpired(q) && matchesTagFilter(q)) {
          validLocal.push({
            id: q.id,
            name: cleanImportedText(q.name || ''),
            tags: normalizeTags(q.tags || []),
            playsCount: 0,
            playersCount: 0,
            visibility: currentVisibility(q),
            allowClone: normalizeAllowClone(q.allowClone),
            ownerId: null,
            ownerEmail: '',
            ownerNickname: '',
            sourceQuizId: q.sourceQuizId,
            createdAt: q.createdAt || q.updatedAt || new Date()
          });
        }
      }
      return res.json(quizzes.concat(validLocal));
    } catch (err) { logRouteError(err);
      console.error('list-quizzes error', err);
      return res.status(500).json({ error: 'No se pudo obtener la lista.' });
    }
  });

  // Listar solo quizzes públicos (para modo individual)
  router.get('/api/public-quizzes', async (req, res) => {
    try {
      const mode = (req.query.mode || '').toString();
      const multiplayerMode = mode === 'multiplayer';
      const tags = parseTagQuery(req.query);
      const tagMode = req.query.tagMode === 'all' ? 'all' : 'any';
      const collection = await getGamesCollection();
      // De cada pregunta sólo sale de la base de datos lo que usa el listado; una imagen incrustada (data:, a veces
      // de cientos de KB) se queda en la marca «data:» y la tarjeta la pide aparte (/cover).
      const quizzes = await collection.aggregate([
        { $match: { $or: [{ visibility: 'public' }, { visibility: { $exists: false } }] } },
        { $project: {
          id: 1,
          name: 1,
          tags: 1,
          playsCount: 1,
          playersCount: 1,
          ownerNickname: 1,
          createdAt: 1,
          updatedAt: 1,
          language: 1,
          license: 1,
          description: 1,
          questions: { $map: {
            input: { $cond: [{ $isArray: '$questions' }, '$questions', []] },
            as: 'q',
            in: {
              type: '$$q.type',
              acceptedAnswers: '$$q.acceptedAnswers',
              numericAnswer: '$$q.numericAnswer',
              numero: '$$q.numero',
              tolerancia: '$$q.tolerancia',
              tolerance: '$$q.tolerance',
              video: '$$q.video',
              image: { $cond: [
                { $and: [{ $eq: [{ $type: '$$q.image' }, 'string'] }, { $eq: [{ $substrCP: ['$$q.image', 0, 5] }, 'data:'] }] },
                'data:',
                '$$q.image'
              ] }
            }
          } }
        } }
      ]).toArray();

      const ratingCollection = await getRatingsCollection();
      const quizIds = (quizzes || []).map((quiz) => quiz.id).filter((id) => id !== undefined && id !== null);
      const ratingQueryIds = new Set();
      quizIds.forEach((id) => {
        ratingQueryIds.add(String(id));
        if (typeof id === 'number' && Number.isFinite(id)) {
          ratingQueryIds.add(id);
        }
      });
      const ratingsList = ratingQueryIds.size
        ? await ratingCollection.find({ quizId: { $in: Array.from(ratingQueryIds) } }).project({ quizId: 1, avg: 1, count: 1 }).toArray()
        : [];
      const ratingsById = new Map();
      ratingsList.forEach((r) => {
        if (!r || r.quizId === undefined || r.quizId === null) return;
        ratingsById.set(String(r.quizId), { avg: toFiniteNumber(r.avg, 0), count: toFiniteNumber(r.count, 0) });
      });

      let mapped = (quizzes || [])
        .filter((quiz) => matchesTags(quiz, tags, tagMode))
        .map((quiz) => {
          const allQuestions = Array.isArray(quiz.questions) ? quiz.questions : [];
          const questions = multiplayerMode
            ? allQuestions.filter((q) => !isMultiplayerFreeTypeQuestion(q))
            : allQuestions;

          const mediaQuestions = questions.filter((q) => q && (q.image || q.video));
          const mediaQuestion = mediaQuestions.length ? mediaQuestions[0] : null;
          const rating = ratingsById.get(String(quiz.id)) || { avg: 0, count: 0 };
          return {
            id: quiz.id,
            name: cleanImportedText(quiz.name || ''),
            tags: quiz.tags || [],
            playsCount: quiz.playsCount || 0,
            playersCount: quiz.playersCount || 0,
            ownerNickname: quiz.ownerNickname || '',
            language: quiz.language || '',
            license: quiz.license || '',
            description: quiz.description || '',
            createdAt: quiz.createdAt || quiz.updatedAt || new Date(0),
            questionsCount: questions.length,
            coverImage: mediaQuestion && mediaQuestion.image === 'data:'
              ? `/api/quizzes/${encodeURIComponent(String(quiz.id))}/cover`
              : (mediaQuestion ? mediaQuestion.image : ''),
            coverVideo: mediaQuestion ? mediaQuestion.video : '',
            ratingAvg: rating.avg,
            ratingCount: rating.count
          };
        });

      if (multiplayerMode) {
        mapped = mapped.filter((q) => (q.questionsCount || 0) > 0);
      }
      return res.json(mapped);
    } catch (err) { logRouteError(err);
      console.error('list-public-quizzes error', err);
      return res.status(500).json({ error: 'No se pudo obtener la lista.' });
    }
  });

  // Catálogo interno para Recursos: público para cualquiera y privado solo para
  // el docente Authentik propietario identificado por X-Teacher-Sub.
  router.get('/api/integrations/recursos/quizzes', async (req, res) => {
    if (!requireResourcesIntegration(req, res)) return;
    try {
      const teacherSub = (req.headers['x-teacher-sub'] || '').toString().trim();
      const collection = await getGamesCollection();
      const visibilityQuery = [{ visibility: 'public' }, { visibility: { $exists: false } }];
      if (teacherSub) {
        const users = await getUsersCollection();
        const teacher = await users.findOne({ authentikId: teacherSub }, { projection: { _id: 1 } });
        if (teacher) {
          visibilityQuery.push({ visibility: { $in: ['private', 'unlisted'] }, ownerId: teacher._id.toString() });
        }
      }
      const quizzes = await collection.find({ $or: visibilityQuery }).project({
        id: 1, name: 1, tags: 1, language: 1, license: 1, description: 1,
        visibility: 1, ownerNickname: 1, ownerId: 1, createdAt: 1, updatedAt: 1, questions: 1
      }).toArray();
      return res.json(quizzes.map((quiz) => ({
        id: quiz.id,
        name: cleanImportedText(quiz.name || ''),
        tags: normalizeTags(quiz.tags || []),
        language: quiz.language || '',
        license: quiz.license || '',
        description: quiz.description || '',
        visibility: currentVisibility(quiz),
        ownerNickname: quiz.ownerNickname || '',
        ownerId: quiz.ownerId || '',
        createdAt: quiz.createdAt || quiz.updatedAt || new Date(0),
        updatedAt: quiz.updatedAt || quiz.createdAt || new Date(0),
        questions: Array.isArray(quiz.questions) ? quiz.questions : []
      })));
    } catch (err) { logRouteError(err);
      console.error('recursos-quizzes error', err);
      return res.status(500).json({ error: 'No se pudo obtener el catálogo para Recursos.' });
    }
  });

  // Ranking global para modo individual
  router.get('/api/quizzes/:id/solo-ranking', async (req, res) => {
    const quizIdParam = req.params.id;
    try {
      const quiz = await findGameById(quizIdParam);
      if (!quiz) return res.status(404).json({ error: 'Quiz no encontrado.' });
      // El ranking de Solo existe para todo quiz que quien juega pueda usar: público, por enlace o privado (el propio).
      if (!canUseQuiz(quiz, viewerOf(req))) {
        return res.status(403).json({ error: 'No tienes acceso a este quiz.' });
      }
      const quizKey = quiz.id !== undefined && quiz.id !== null ? quiz.id.toString() : quizIdParam.toString();
      const variant = variantFromInput(req.query);
      const top = await getTopSoloScores(quizKey, 10, variant);
      return res.json({ quizId: quiz.id, mode: variant.mode, minutes: variant.minutes, top });
    } catch (err) { logRouteError(err);
      console.error('solo-ranking error', err);
      return res.status(500).json({ error: 'No se pudo obtener el ranking.' });
    }
  });

  router.get('/api/tags', async (req, res) => {
    try {
      const ownerToken = ownerTokenFromReq(req);
      if (ownerToken) {
        req.user = { ...(req.user || {}), ownerToken };
      }
      const collection = await getGamesCollection();
      const quizzesRaw = await collection
        .find({}, { projection: { tags: 1, visibility: 1, ownerId: 1, allowClone: 1 } })
        .toArray();
      const quizzes = selectQuizzesForUser(quizzesRaw, req.user);
      const set = new Set();
      quizzes.forEach((quiz) => {
        const normalized = normalizeTags(quiz.tags || []);
        normalized.forEach((t) => set.add(t));
      });
      return res.json({ tags: Array.from(set).sort() });
    } catch (err) { logRouteError(err);
      console.error('list-tags error', err);
      return res.status(500).json({ error: 'No se pudieron obtener etiquetas.' });
    }
  });

  // El mismo parser acepta CSV de EduHoot, XML de Moodle (feature 15) y GIFT. Lanza si el XML no es válido.
  function parseUploadedQuestions(file, content) {
    const format = detectImportFormat(file.originalname, content);
    const isMoodleXml = format === 'xml';
    const isGift = format === 'gift';
    let questions;
    // Preguntas omitidas al importar (XML de Moodle y GIFT), con el motivo, para mostrárselas al docente.
    let skipped = [];
    if (isGift) {
      const parsed = parseGift(content);
      questions = parsed.questions;
      skipped = parsed.skipped.map(({ name, reason }) => ({ name, reason }));
    } else if (isMoodleXml) {
      const parsed = parseMoodleXml(content);
      questions = parsed.questions;
      skipped = parsed.skipped.map(({ name, reason }) => ({ name, reason }));
      if (parsed.skipped.length) {
        logEvent('upload-xml:skipped', { filename: file.originalname, skipped: parsed.skipped.length, reasons: parsed.skipped.map((s) => s.reason) });
      }
    } else {
      questions = parseCsv(content).map(toQuestion).filter(Boolean);
    }
    return { questions, skipped, isMoodleXml, isGift };
  }

  // Lee un archivo (CSV, XML de Moodle o GIFT) y devuelve sus preguntas sin guardar nada: lo usa el editor para recargar las preguntas de un quiz.
  router.post('/api/parse-questions', uploadRateLimiter, upload.single('file'), (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Selecciona un archivo para importar.' });
    }
    try {
      const { questions, skipped } = parseUploadedQuestions(req.file, req.file.buffer.toString('utf8'));
      if (questions.length === 0) {
        return res.status(400).json({ error: 'No se encontraron preguntas en el archivo.' });
      }
      return res.json({ questions: normalizeQuestions(questions), count: questions.length, skipped });
    } catch (err) {
      return res.status(400).json({ error: 'El archivo no es un cuestionario válido.' });
    }
  });

  router.post('/api/upload-csv', uploadRateLimiter, upload.single('file'), async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Selecciona un archivo para importar.' });
    }

    const quizName =
      (req.body.name && req.body.name.trim()) ||
      path.basename(req.file.originalname, path.extname(req.file.originalname));

    try {
      logEvent('upload-csv:start', {
        filename: req.file.originalname,
        size: req.file.size,
        quizName
      });

      const content = req.file.buffer.toString('utf8');
      let parsedFile;
      try {
        parsedFile = parseUploadedQuestions(req.file, content);
      } catch (err) {
        logEvent('upload-xml:invalid', { filename: req.file.originalname });
        return res.status(400).json({ error: 'El archivo no es un cuestionario XML de Moodle.' });
      }
      const { questions, skipped, isMoodleXml, isGift } = parsedFile;
      if (questions.length === 0) {
        // Sin preguntas: se deja constancia de cómo era el archivo (separador y columnas por fila) para diagnosticarlo.
        const diagnosis = isMoodleXml || isGift ? {} : diagnoseCsv(content);
        logEvent('upload-csv:empty', { filename: req.file.originalname, size: req.file.size, ...diagnosis });
        return res.status(400).json({ error: 'No se encontraron preguntas en el archivo. Comprueba que cada fila tenga las 13 columnas separadas por «;» y que empiece por la cabecera «tipo;pregunta;r1;…».' });
      }
      const tags = normalizeTags(req.body.tags ? [].concat(req.body.tags) : []);
      const ownerToken = (req.body.ownerToken || req.headers['x-owner-token'] || '').toString().trim();
      const language = cleanMetaText(req.body.language, 40);
      const license = cleanMetaText(req.body.license, 120);
      const description = cleanMetaText(req.body.description, 1000);

      const visibility = normalizeVisibility(req.body.visibility, req.user ? 'private' : 'private');
      const allowClone = normalizeAllowClone(req.body.allowClone);

      if (!req.user) {
        if (visibility === 'public') {
          const collection = await getGamesCollection();
          const newId = await nextGameId(collection);
          const quiz = {
            id: newId,
            name: cleanImportedText(quizName),
            tags,
            language,
            license,
            description,
            questions: normalizeQuestions(questions),
            ownerToken,
            playsCount: 0,
            playersCount: 0,
            visibility,
            allowClone,
            ownerId: GLOBAL_OWNER_ID,
            ownerEmail: GLOBAL_OWNER_EMAIL,
            createdAt: new Date(),
            updatedAt: new Date()
          };
          await collection.insertOne(quiz);
          logEvent('upload-csv:public-anon', { filename: req.file.originalname, newId, count: questions.length, quizId: newId, quizName });
          return res.json({ id: newId, name: quizName, count: questions.length, local: false, skipped });
        } else {
          const saved = await saveEphemeralQuiz({ name: quizName, tags, questions, visibility: 'private', allowClone, ownerToken });
          logEvent('upload-csv:local', { filename: req.file.originalname, id: saved.id, count: questions.length, quizId: saved.id, quizName });
          return res.json({ id: saved.id, name: quizName, count: questions.length, local: true, skipped });
        }
      }

      const collection = await getGamesCollection();
      const newId = await nextGameId(collection);
      const quiz = {
        id: newId,
        name: cleanImportedText(quizName),
        tags,
        language,
        license,
        description,
        questions: normalizeQuestions(questions),
        playsCount: 0,
        playersCount: 0,
        visibility,
        allowClone,
        ownerId: req.user.id,
        ownerEmail: req.user.email,
        ownerNickname: req.user.nickname || '',
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await collection.insertOne(quiz);
      logEvent('upload-csv:success', { filename: req.file.originalname, newId, count: questions.length, quizId: newId, quizName });
      return res.json({ id: newId, name: quizName, count: questions.length, local: false, skipped });
    } catch (err) { logRouteError(err);
      console.error('upload-csv error', err);
      return res.status(500).json({ error: 'No se pudo importar el archivo.' });
    }
  });

  router.post('/api/import/kahoot', async (req, res) => {
    const rawUrl = (req.body.url || '').trim();
    const rawId = (req.body.id || '').trim();
    const kahootId = extractKahootId(rawUrl) || extractKahootId(rawId);
    if (!kahootId) return res.status(400).json({ error: 'Falta URL o id de Kahoot.' });
    const visibility = normalizeVisibility(req.body.visibility || 'public');
    const allowClone = normalizeAllowClone(req.body.allowClone);
    const ownerToken = (req.body.ownerToken || req.headers['x-owner-token'] || '').toString().trim();
    try {
      const response = await fetch(`https://create.kahoot.it/rest/kahoots/${kahootId}/card/?includeKahoot=true`);
      if (!response.ok) {
        if (response.status === 404) return res.status(404).json({ error: 'Quiz de Kahoot no encontrado.' });
        return res.status(502).json({ error: `Kahoot respondió ${response.status}.` });
      }
      const data = await response.json();
      const k = data.kahoot || {};
      const name = cleanImportedText(k.title || 'Kahoot importado');
      const tags = normalizeTags(
        Array.isArray(k.tags) ? k.tags : (typeof k.tags === 'string' ? k.tags.split(',') : [])
      );
      const questions = mapKahootQuestions(k.questions || []);
      if (!questions.length) return res.status(400).json({ error: 'No se encontraron preguntas en el Kahoot.' });

      // Descargar imágenes de Kahoot al servidor local para evitar dependencia de su CDN
      await Promise.all(questions.map(async (q) => {
        if (q.image) q.image = await mirrorKahootImage(q.image);
      }));

      // Si no hay usuario y es privado, se guarda en memoria; si es público/unlisted se persiste con owner global
      if (!req.user && visibility === 'private') {
        const saved = await saveEphemeralQuiz({ name, tags, questions, visibility, allowClone, ownerToken, sourceQuizId: kahootId });
        return res.json({ id: saved.id, name, count: questions.length, local: true });
      }

      const { quiz } = await buildQuizDoc({
        name,
        tags,
        questions,
        visibility,
        allowClone,
        user: req.user,
        ownerToken,
        language: req.body.language || '',
        license: req.body.license || '',
        description: req.body.description || ''
      });
      return res.json({ id: quiz.id, name, count: questions.length, local: false });
    } catch (err) { logRouteError(err);
      console.error('import-kahoot error', err);
      return res.status(500).json({ error: 'No se pudo importar desde Kahoot.' });
    }
  });

  // Rename quiz
  router.patch('/api/quizzes/:id', async (req, res) => {
    const quizIdParam = req.params.id;
    const newName = (req.body.name || '').trim();
    if (!quizIdParam || !newName) {
      return res.status(400).json({ error: 'Faltan id o nombre.' });
    }
    const ownerToken = ownerTokenFromReq(req);
    if (ownerToken) req.user = { ...(req.user || {}), ownerToken };
    try {
      // Permitir renombrar quizzes locales sin sesión
      if (isLocalQuizId(quizIdParam)) {
        const q = await getEphemeralQuiz(quizIdParam);
        if (!q) return res.status(404).json({ error: 'Quiz no encontrado.' });
        const updated = { ...q, name: newName, updatedAt: new Date() };
        await persistEphemeralQuiz(updated);
        return res.json({ ok: true, id: q.id, name: newName, local: true });
      }
      if (!req.user) {
        return res.status(401).json({ error: 'No autorizado' });
      }
      const collection = await getGamesCollection();
      const quiz = await findGameById(quizIdParam);
      if (!quiz || typeof quiz.id === 'string') {
        return res.status(404).json({ error: 'Quiz no encontrado.' });
      }
      if (!canManageQuiz(quiz, req.user)) {
        return res.status(403).json({ error: 'No autorizado.' });
      }
      await collection.updateOne({ id: quiz.id }, { $set: { name: newName, updatedAt: new Date() } });
      return res.json({ ok: true, id: quiz.id, name: newName });
    } catch (err) { logRouteError(err);
      console.error('rename-quiz error', err);
      return res.status(500).json({ error: 'No se pudo renombrar.' });
    }
  });

  // Update quiz tags (without replacing full quiz)
  router.patch('/api/quizzes/:id/tags', async (req, res) => {
    const quizIdParam = req.params.id;
    const rawTags = req.body && req.body.tags !== undefined ? req.body.tags : [];
    const tags = normalizeTags(Array.isArray(rawTags) ? rawTags : String(rawTags || '').split(/[,;]+/));
    if (!quizIdParam) {
      return res.status(400).json({ error: 'Falta id.' });
    }
    if (!tags.length) {
      return res.status(400).json({ error: 'Añade al menos una etiqueta.' });
    }

    const ownerToken = ownerTokenFromReq(req);
    if (ownerToken) req.user = { ...(req.user || {}), ownerToken };
    try {
      // Permitir editar tags de quizzes locales sin sesión
      if (isLocalQuizId(quizIdParam)) {
        const q = await getEphemeralQuiz(quizIdParam);
        if (!q) return res.status(404).json({ error: 'Quiz no encontrado.' });
        const updated = { ...q, tags, updatedAt: new Date() };
        await persistEphemeralQuiz(updated);
        return res.json({ ok: true, id: quizIdParam, tags, local: true });
      }

      if (!req.user) {
        return res.status(401).json({ error: 'No autorizado' });
      }
      const collection = await getGamesCollection();
      const quiz = await findGameById(quizIdParam);
      if (!quiz || typeof quiz.id === 'string') {
        return res.status(404).json({ error: 'Quiz no encontrado.' });
      }
      if (!canManageQuiz(quiz, req.user)) {
        return res.status(403).json({ error: 'No autorizado.' });
      }
      await collection.updateOne({ id: quiz.id }, { $set: { tags, updatedAt: new Date() } });
      return res.json({ ok: true, id: quiz.id, tags });
    } catch (err) { logRouteError(err);
      console.error('update-quiz-tags error', err);
      return res.status(500).json({ error: 'No se pudieron actualizar las etiquetas.' });
    }
  });

  // Replace quiz content
  router.put('/api/quizzes/:id', async (req, res) => {
    const quizIdParam = req.params.id;
    const name = (req.body.name || '').trim();
    const questions = normalizeQuestions(req.body.questions || []);
    const tags = normalizeTags(req.body.tags || []);
    const visibility = normalizeVisibility(req.body.visibility);
    const allowClone = normalizeAllowClone(req.body.allowClone);
    const language = cleanMetaText(req.body.language, 40);
    const license = cleanMetaText(req.body.license, 120);
    const description = cleanMetaText(req.body.description, 1000);
    const ownerToken = ownerTokenFromReq(req);
    if (ownerToken) req.user = { ...(req.user || {}), ownerToken };
    if (!name) {
      return res.status(400).json({ error: 'Falta nombre.' });
    }
    if (!questions.length) {
      return res.status(400).json({ error: 'Añade al menos una pregunta.' });
    }
    // Las etiquetas son obligatorias, salvo si el quiz ya no tenía ninguna (heredado): así se puede editar una sola pregunta sin tocarlas.
    const tagsError = (stored) => (!tags.length && stored && Array.isArray(stored.tags) && stored.tags.length
      ? 'Añade al menos una etiqueta.' : '');
    try {
      if (isLocalQuizId(quizIdParam)) {
        const q = await getEphemeralQuiz(quizIdParam);
        if (!q) return res.status(404).json({ error: 'Quiz no encontrado.' });
        if (tagsError(q)) return res.status(400).json({ error: tagsError(q) });
        const updated = {
          ...q,
          name,
          tags,
          questions,
          visibility,
          allowClone,
          language,
          license,
          description,
          updatedAt: new Date()
        };
        await persistEphemeralQuiz(updated);
        return res.json({ ok: true, id: quizIdParam, name, local: true });
      }
      if (!req.user) {
        return res.status(401).json({ error: 'No autorizado' });
      }
      const collection = await getGamesCollection();
      const quiz = await findGameById(quizIdParam);
      if (!quiz || typeof quiz.id === 'string') {
        return res.status(404).json({ error: 'Quiz no encontrado.' });
      }
      if (!canManageQuiz(quiz, req.user)) {
        return res.status(403).json({ error: 'No autorizado.' });
      }
      if (tagsError(quiz)) return res.status(400).json({ error: tagsError(quiz) });
      await collection.updateOne(
        { id: quiz.id },
        {
          $set: {
            name,
            questions,
            tags,
            visibility,
            allowClone,
            language,
            license,
            description,
            updatedAt: new Date()
          }
        }
      );
      return res.json({ ok: true, id: quiz.id, name });
    } catch (err) { logRouteError(err);
      console.error('update-quiz error', err);
      return res.status(500).json({ error: 'No se pudo actualizar.' });
    }
  });

  // Delete quiz
  router.delete('/api/quizzes/:id', async (req, res) => {
    const quizIdParam = req.params.id;
    const ownerToken = ownerTokenFromReq(req);
    if (ownerToken) req.user = { ...(req.user || {}), ownerToken };
    try {
      if (isLocalQuizId(quizIdParam)) {
        const exists = await getEphemeralQuiz(quizIdParam);
        if (!exists) return res.status(404).json({ error: 'Quiz no encontrado.' });
        await deleteEphemeralQuiz(quizIdParam);
        return res.json({ ok: true, id: quizIdParam, local: true });
      }
      if (!req.user) {
        return res.status(401).json({ error: 'No autorizado' });
      }
      const collection = await getGamesCollection();
      const quiz = await findGameById(quizIdParam);
      if (!quiz || typeof quiz.id === 'string') {
        return res.status(404).json({ error: 'Quiz no encontrado.' });
      }
      if (!canManageQuiz(quiz, req.user)) {
        return res.status(403).json({ error: 'No autorizado.' });
      }
      await collection.deleteOne({ id: quiz.id });
      return res.json({ ok: true, id: quiz.id });
    } catch (err) { logRouteError(err);
      console.error('delete-quiz error', err);
      return res.status(500).json({ error: 'No se pudo eliminar.' });
    }
  });

  // Update visibility and clone permission
  router.patch('/api/quizzes/:id/sharing', async (req, res) => {
    const quizIdParam = req.params.id;
    if (!quizIdParam) {
      return res.status(400).json({ error: 'Falta id.' });
    }
    const visibility = normalizeVisibility(req.body.visibility);
    const allowClone = normalizeAllowClone(req.body.allowClone);
    const ownerToken = ownerTokenFromReq(req);
    if (ownerToken) req.user = { ...(req.user || {}), ownerToken };
    try {
      if (isLocalQuizId(quizIdParam)) {
        const q = await getEphemeralQuiz(quizIdParam);
        if (!q) return res.status(404).json({ error: 'Quiz no encontrado.' });
        // Permitir marcar como público: se mueve a la colección persistente
        if (visibility === 'public') {
          const collection = await getGamesCollection();
          const newId = await nextGameId(collection);
          const doc = {
            id: newId,
            name: cleanImportedText(q.name || ''),
            tags: normalizeTags(q.tags || []),
            questions: q.questions || [],
            visibility: 'public',
            allowClone,
            ownerToken: q.ownerToken || ownerToken || '',
            playsCount: 0,
            playersCount: 0,
            ownerId: GLOBAL_OWNER_ID,
            ownerEmail: GLOBAL_OWNER_EMAIL,
            ownerNickname: '',
            createdAt: new Date(),
            updatedAt: new Date()
          };
          await collection.insertOne(doc);
          await deleteEphemeralQuiz(quizIdParam);
          return res.json({ ok: true, id: newId, visibility: 'public', migrated: true });
        }
        const updated = { ...q, visibility, allowClone, ownerToken: q.ownerToken || ownerToken || '', updatedAt: new Date() };
        await persistEphemeralQuiz(updated);
        return res.json({ ok: true, id: quizIdParam, visibility, allowClone, local: true });
      }
      if (!req.user) {
        return res.status(401).json({ error: 'No autorizado' });
      }
      const collection = await getGamesCollection();
      const quiz = await findGameById(quizIdParam);
      if (!quiz || typeof quiz.id === 'string') {
        return res.status(404).json({ error: 'Quiz no encontrado.' });
      }
      if (!canManageQuiz(quiz, req.user)) {
        return res.status(403).json({ error: 'No autorizado.' });
      }
      await collection.updateOne(
        { id: quiz.id },
        { $set: { visibility, allowClone, updatedAt: new Date() } }
      );
      return res.json({ ok: true, visibility, allowClone });
    } catch (err) { logRouteError(err);
      console.error('update-sharing error', err);
      return res.status(500).json({ error: 'No se pudo actualizar permisos.' });
    }
  });

  router.post('/api/quizzes/:id/rating', async (req, res) => {
    const quizIdParam = req.params.id;
    const rating = parseInt(req.body && req.body.rating, 10);
    const deviceId = (req.body && req.body.deviceId ? req.body.deviceId : '').toString().trim();
    if (!quizIdParam) return res.status(400).json({ error: 'Falta id.' });
    if (!deviceId) return res.status(400).json({ error: 'Falta deviceId.' });
    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Valor inválido.' });
    }
    try {
      const quiz = await findGameById(quizIdParam);
      if (!quiz) return res.status(404).json({ error: 'Quiz no encontrado.' });
      if (currentVisibility(quiz) !== 'public') {
        return res.status(403).json({ error: 'No autorizado.' });
      }
      const ratings = await getRatingsCollection();
      const votes = await getRatingVotesCollection();
      const quizIdStr = String(quiz.id);
      const existing = await votes.findOne({ deviceId, quizId: { $in: [quiz.id, quizIdStr] } });

      if (existing) {
        if (existing.rating === rating) {
          const agg = await ratings.findOne({ quizId: { $in: [quiz.id, quizIdStr] } }) || { avg: rating, count: 1 };
          return res.json({ avg: toFiniteNumber(agg.avg, rating), count: toFiniteNumber(agg.count, 1) });
        }
        await votes.updateOne(
          { _id: existing._id },
          { $set: { quizId: quizIdStr, rating, updatedAt: new Date() } }
        );
      } else {
        await votes.insertOne({ quizId: quizIdStr, deviceId, rating, createdAt: new Date(), updatedAt: new Date() });
      }

      const agg = await votes.aggregate([
        { $match: { quizId: { $in: [quiz.id, quizIdStr] } } },
        { $group: { _id: null, sum: { $sum: '$rating' }, count: { $sum: 1 } } }
      ]).next();
      const sum = toFiniteNumber(agg && agg.sum, 0);
      const count = toFiniteNumber(agg && agg.count, 0);
      const avg = count ? Number((sum / count).toFixed(2)) : 0;
      await ratings.updateOne(
        { quizId: quizIdStr },
        { $set: { quizId: quizIdStr, sum, count, avg, updatedAt: new Date() } },
        { upsert: true }
      );
      return res.json({ avg, count });
    } catch (err) { logRouteError(err);
      console.error('rate-quiz error', err);
      return res.status(500).json({ error: 'No se pudo registrar la valoración.' });
    }
  });

  // Registrar partida individual y devolver top 10
  router.post('/api/quizzes/:id/solo-run', async (req, res) => {
    const quizIdParam = req.params.id;
    try {
      const quiz = await findGameById(quizIdParam);
      if (!quiz) return res.status(404).json({ error: 'Quiz no encontrado.' });
      // El ranking de Solo existe para todo quiz que quien juega pueda usar: público, por enlace o privado (el propio).
      if (!canUseQuiz(quiz, viewerOf(req))) {
        return res.status(403).json({ error: 'No tienes acceso a este quiz.' });
      }
      const quizKey = quiz.id !== undefined && quiz.id !== null ? quiz.id.toString() : quizIdParam.toString();
      let studentIdentity = null;
      const studentJoinToken = (req.body.studentJoinToken || '').toString().trim();
      if (studentJoinToken) {
        studentIdentity = commons.consumeStudentJoinToken(studentJoinToken);
        if (!studentIdentity) {
          return res.status(401).json({ error: 'Sessió Commons no vàlida.' });
        }
      }
      const playerName = studentIdentity ? normalizeSoloName(studentIdentity.public_code) : normalizeSoloName(req.body.name);
      const rawScore = parseInt(req.body.score, 10);
      const rawTotal = parseInt(req.body.totalQuestions, 10);
      if (Number.isNaN(rawScore) || Number.isNaN(rawTotal)) {
        return res.status(400).json({ error: 'Datos inválidos.' });
      }
      const score = Math.max(0, Math.min(rawScore, 1000000));
      const totalQuestions = Math.max(0, Math.min(rawTotal, 500));
      // Time Attack: ranking aparte y por duración; sin una duración válida no se puede registrar.
      const variant = variantFromInput(req.body);
      const isTimeAttack = variant.mode === 'timeAttack';
      if (isTimeAttack && !variant.minutes) {
        return res.status(400).json({ error: 'Duración de Time Attack inválida.' });
      }
      await enqueueSoloScore({
        quizId: quizKey,
        quizName: quiz.name || '',
        playerName,
        score,
        totalQuestions,
        ...(isTimeAttack ? { mode: 'timeAttack', timeAttackMin: variant.minutes } : {}),
        createdAt: new Date()
      });
      const top = await getTopSoloScores(quizKey, 10, variant);
      const position = top.findIndex((r) => r.playerName === playerName && r.score === score);
      try{
        await incrementQuizStats(quiz.id, 1);
      }catch(e){
        console.error('solo-run stat increment failed', e);
      }
      if (studentIdentity && studentIdentity.id) {
        try {
          await commons.reportCommonsScore(
            studentIdentity.id,
            studentIdentity.activity_id || quizKey,
            score,
            {
              // Time Attack se envía como «solo» hasta confirmar que Commons acepta otro modo.
              mode: 'solo',
              assignment_id: studentIdentity.assignment_id || '',
              quiz_name: quiz.name || '',
              total_questions: totalQuestions
            }
          );
        } catch (err) {
          console.error('[commons-score] solo error', err);
        }
      }
      return res.json({ ok: true, top, position });
    } catch (err) { logRouteError(err);
      console.error('solo-run error', err);
      return res.status(500).json({ error: 'No se pudo registrar la partida.' });
    }
  });

  // Clone quiz (when permitted)
  router.post('/api/quizzes/:id/clone', async (req, res) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Debes iniciar sesión para clonar.' });
    }
    const quizIdParam = req.params.id;
    try {
      const collection = await getGamesCollection();
      const original = await findGameById(quizIdParam);
      if (!original) {
        return res.status(404).json({ error: 'Quiz no encontrado.' });
      }
      if (!canCloneQuiz(original, req.user)) {
        return res.status(403).json({ error: 'No se puede clonar este quiz.' });
      }
      const newId = await nextGameId(collection);
      const cloned = {
        id: newId,
        name: `${original.name || 'Quiz'} (copia)`,
        questions: normalizeQuestions(original.questions || []),
        tags: normalizeTags(original.tags || []),
        playsCount: 0,
        playersCount: 0,
        visibility: 'private',
        allowClone: false,
        ownerId: req.user.id,
        ownerEmail: req.user.email,
        sourceQuizId: original.id,
        sourceQuizName: (original.name || '').toString(),
        sourceOwnerNickname: (original.ownerNickname || '').toString(),
        createdAt: new Date(),
        updatedAt: new Date()
      };
      await collection.insertOne(cloned);
      return res.json({ ok: true, id: newId });
    } catch (err) { logRouteError(err);
      console.error('clone-quiz error', err);
      return res.status(500).json({ error: 'No se pudo clonar.' });
    }
  });

  router.post('/api/quizzes/:id/claim', async (req, res) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Debes iniciar sesión para guardar este quiz en tu cuenta.' });
    }
    const quizIdParam = req.params.id;
    const ownerToken = ownerTokenFromReq(req);
    if (!ownerToken) {
      return res.status(403).json({ error: 'No se pudo verificar la propiedad local.' });
    }
    try {
      const collection = await getGamesCollection();
      if (isLocalQuizId(quizIdParam)) {
        const localQuiz = await getEphemeralQuiz(quizIdParam);
        if (!localQuiz) return res.status(404).json({ error: 'Quiz no encontrado.' });
        if (!localQuiz.ownerToken || localQuiz.ownerToken !== ownerToken) {
          return res.status(403).json({ error: 'No autorizado.' });
        }
        const newId = await nextGameId(collection);
        const doc = {
          id: newId,
          name: localQuiz.name || 'Quiz local',
          questions: normalizeQuestions(localQuiz.questions || []),
          tags: normalizeTags(localQuiz.tags || []),
          playsCount: localQuiz.playsCount || 0,
          playersCount: localQuiz.playersCount || 0,
          visibility: currentVisibility(localQuiz),
          allowClone: normalizeAllowClone(localQuiz.allowClone),
          ownerId: req.user.id,
          ownerEmail: req.user.email,
          ownerNickname: req.user.nickname || '',
          sourceQuizId: localQuiz.sourceQuizId,
          createdAt: localQuiz.createdAt || new Date(),
          updatedAt: new Date()
        };
        await collection.insertOne(doc);
        await deleteEphemeralQuiz(quizIdParam);
        return res.json({ ok: true, id: newId, previousId: quizIdParam, migrated: true });
      }

      const quiz = await findGameById(quizIdParam);
      if (!quiz || typeof quiz.id === 'string') {
        return res.status(404).json({ error: 'Quiz no encontrado.' });
      }
      if (!quiz.ownerToken || quiz.ownerToken !== ownerToken) {
        return res.status(403).json({ error: 'No autorizado.' });
      }
      await collection.updateOne(
        { id: quiz.id },
        {
          $set: {
            ownerId: req.user.id,
            ownerEmail: req.user.email,
            ownerNickname: req.user.nickname || '',
            updatedAt: new Date()
          },
          $unset: { ownerToken: '' }
        }
      );
      return res.json({ ok: true, id: quiz.id, claimed: true });
    } catch (err) { logRouteError(err);
      console.error('claim-quiz error', err);
      return res.status(500).json({ error: 'No se pudo guardar en tu cuenta.' });
    }
  });

  // Crear quiz en memoria (sin login)
  router.post('/api/quizzes/local', async (req, res) => {
    try {
      const name = (req.body.name || '').trim();
      const questions = normalizeQuestions(req.body.questions || []);
      const tags = normalizeTags(req.body.tags || []);
      const visibility = normalizeVisibility(req.body.visibility);
      const allowClone = normalizeAllowClone(req.body.allowClone);
      const language = cleanMetaText(req.body.language, 40);
      const license = cleanMetaText(req.body.license, 120);
      const description = cleanMetaText(req.body.description, 1000);
      if (!name) return res.status(400).json({ error: 'Falta nombre.' });
      // Al crear, el nombre tiene al menos 3 caracteres (NT32); editar quizzes antiguos con nombres cortos sigue siendo posible.
      if (name.length < 3) return res.status(400).json({ error: 'El nombre debe tener al menos 3 caracteres.' });
      if (!tags.length) return res.status(400).json({ error: 'Añade al menos una etiqueta.' });
      if (!questions.length) return res.status(400).json({ error: 'Añade preguntas.' });
      // Las preguntas sin texto se descartaban en silencio (NT34): ahora se avisa.
      if (questions.length < (Array.isArray(req.body.questions) ? req.body.questions.length : 0)) {
        return res.status(400).json({ error: 'Hay preguntas sin texto.' });
      }
      const ownerToken = (req.body.ownerToken || req.headers['x-owner-token'] || '').toString().trim();
      if (req.user) {
        const { quiz } = await buildQuizDoc({ name, tags, questions, visibility, allowClone, user: req.user, ownerToken, language, license, description });
        return res.json({ ok: true, id: quiz.id, count: questions.length });
      }
      if (visibility === 'private') {
        const saved = await saveEphemeralQuiz({ name, questions, tags, visibility, allowClone, ownerToken, language, license, description });
        if (ownerToken) setOwnerCookie(req, res, ownerToken);
        return res.json({ ok: true, id: saved.id, count: questions.length });
      }
      const collection = await getGamesCollection();
      const newId = await nextGameId(collection);
      const quiz = {
        id: newId,
        name,
        questions,
        tags,
        language,
        license,
        description,
        playsCount: 0,
        playersCount: 0,
        visibility,
        allowClone,
        ownerId: GLOBAL_OWNER_ID,
        ownerEmail: GLOBAL_OWNER_EMAIL,
        ownerNickname: '',
        createdAt: new Date(),
        updatedAt: new Date()
      };
      if (ownerToken) quiz.ownerToken = ownerToken;
      await collection.insertOne(quiz);
      return res.json({ ok: true, id: newId, count: questions.length });
    } catch (err) { logRouteError(err);
      console.error('local-quiz error', err);
      return res.status(500).json({ error: 'No se pudo crear el quiz local.' });
    }
  });

  router.post('/api/integrations/recursos/import-catalog', async (req, res) => {
    if (!requireResourcesIntegration(req, res)) return;
    if (!PUBLIC_IMPORT_SOURCE_URL) return res.status(503).json({ error: 'Fuente de importación no configurada.' });
    const items = req.body && req.body.items;
    if (!Array.isArray(items) || items.length > 1000 || items.some(item =>
      !item || !['string', 'number'].includes(typeof item.id) || !String(item.id).trim() ||
      typeof item.name !== 'string' || !item.name.trim() ||
      !Array.isArray(item.questions) || !item.questions.length ||
      item.questions.some(q => !q || typeof q.question !== 'string')
    )) return res.status(400).json({ error: 'Catálogo de cuestionarios no válido.' });
    if (catalogueImportRunning) return res.status(409).json({ error: 'Ya hay una importación en curso.' });
    catalogueImportRunning = true;
    let imported = 0;
    let skipped = 0;
    try {
      const collection = await getGamesCollection();
      for (const item of items) {
        const source = { importedFrom: PUBLIC_IMPORT_SOURCE_URL, sourceQuizId: String(item.id) };
        if (await collection.findOne(source)) {
          skipped++;
          continue;
        }
        const questions = item.questions.map(q => {
          const result = { ...q };
          for (const field of ['image', 'video']) {
            if (typeof result[field] === 'string' && result[field].startsWith('/uploads/')) {
              result[field] = new URL(result[field], PUBLIC_IMPORT_SOURCE_URL).href;
            }
          }
          return result;
        });
        const { quiz } = await buildQuizDoc({
          name: item.name, tags: normalizeTags(item.tags || []), questions,
          visibility: 'public', allowClone: true, user: null, ownerToken: '',
          language: item.language, license: item.license, description: item.description,
          importSource: source
        });
        if (quiz) imported++;
      }
      return res.json({ ok: true, total: items.length, imported, skipped, failed: 0 });
    } catch (err) { logRouteError(err);
      return res.status(500).json({ error: 'Importación incompleta. Puedes reintentar.', imported, skipped });
    } finally {
      catalogueImportRunning = false;
    }
  });

  return router;
};
