'use strict';
// Noms dels fitxers CSV que es descarreguen (informe de la sala, Partides, Deures i intents).
// Mòdul sense dependències: el poden usar tant sessionReport com gameHistory sense cicles.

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

// prefix: «informe» (sala de l'amfitrió), «partida» (Partides), «deure» (Deures) o «intents» (intents d'un deure).
function buildReportFileName({ quizName, pin, timestampMs, prefix = 'informe' }) {
  const quizSlug = slugifyForFilename(quizName);
  const parts = [slugifyForFilename(prefix) || 'informe'];
  if (quizSlug) parts.push(quizSlug);
  parts.push(formatTimestampForFilename(timestampMs));
  parts.push(String(pin || '').replace(/[^a-z0-9-_]+/gi, '_'));
  return `${parts.join('-')}.csv`;
}

module.exports = { slugifyForFilename, formatTimestampForFilename, buildReportFileName };
