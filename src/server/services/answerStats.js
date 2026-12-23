'use strict';
// Tiempo medio de respuesta (en segundos, un decimal) a partir del historial de respuestas de un jugador.
// Devuelve null si no hay ninguna respuesta con tiempo registrado.
function avgSecondsOf(answerHistory) {
  const timed = (Array.isArray(answerHistory) ? answerHistory : [])
    .map((e) => Number(e && e.elapsedMs))
    .filter((ms) => Number.isFinite(ms) && ms >= 0);
  if (!timed.length) return null;
  const mean = timed.reduce((sum, ms) => sum + ms, 0) / timed.length;
  return Math.round(mean / 100) / 10;
}

module.exports = { avgSecondsOf };

// Suma de los tiempos de respuesta (segundos, un decimal). null si no hay ninguno registrado.
function sumSecondsOf(answerHistory) {
  const timed = (Array.isArray(answerHistory) ? answerHistory : [])
    .map((e) => Number(e && e.elapsedMs))
    .filter((ms) => Number.isFinite(ms) && ms >= 0);
  if (!timed.length) return null;
  return Math.round(timed.reduce((sum, ms) => sum + ms, 0) / 100) / 10;
}

// Duración real de un intento (inicio a fin), en segundos. null si no ha terminado o faltan fechas.
function realSecondsOf(startedAt, finishedAt) {
  const start = Number(startedAt);
  const end = Number(finishedAt);
  if (!start || !end || end < start) return null;
  return Math.round((end - start) / 100) / 10;
}

module.exports.sumSecondsOf = sumSecondsOf;
module.exports.realSecondsOf = realSecondsOf;
