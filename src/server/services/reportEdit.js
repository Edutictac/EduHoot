// Correcciones de administración sobre el informe guardado de una partida (CSV con «RESUMEN FINAL» y el detalle):
// renombrar a un participante o quitarlo del informe. Se trabaja sobre las filas ya leídas y se vuelve a escribir
// con el mismo formato (separador «;», comillas solo cuando hacen falta).
const { parseCsvRows } = require('./reportResults');

const NAME_COLUMN = 5;
const POSITION_COLUMN = 4;
const DETAIL_COLUMNS = 18;

function escapeField(value) {
  const str = String(value === undefined || value === null ? '' : value);
  return str.includes(';') || str.includes('"') || str.includes('\n') ? `"${str.replace(/"/g, '""')}"` : str;
}

function toCsv(rows) {
  return rows.map((row) => (row.length === 1 && row[0] === '' ? '' : row.map(escapeField).join(';'))).join('\n');
}

// Filas que llevan el nombre de un participante: las del resumen final y las del detalle.
function participantRows(rows) {
  const out = [];
  let section = null;
  rows.forEach((row, index) => {
    const isBlank = row.length === 1 && row[0] === '';
    if (row[0] === 'RESUMEN FINAL') { section = 'summaryHead'; return; }
    if (section === 'summaryHead') { section = 'summary'; return; }
    if (section === 'summary') {
      if (isBlank) { section = null; return; }
      out.push({ index, kind: 'summary' });
      return;
    }
    if (row.length >= DETAIL_COLUMNS && row[10] === 'preguntaNumero') { section = 'detail'; return; }
    if (section === 'detail' && row.length > NAME_COLUMN && !isBlank) out.push({ index, kind: 'detail' });
  });
  return out;
}

function namesIn(csv) {
  const rows = parseCsvRows(String(csv || ''));
  return new Set(participantRows(rows).map((r) => rows[r.index][NAME_COLUMN]));
}

// ¿Es la fila de ese participante? Con `position` (única en el informe) se distingue a quien repitió nombre en un
// informe antiguo; sin ella, valen todas las filas con ese nombre.
function isTarget(row, name, position) {
  return row[NAME_COLUMN] === name && (position === undefined || position === null || Number(row[POSITION_COLUMN]) === Number(position));
}

// Cambia el nombre de un participante en todo el informe. Devuelve { csv } o { error }.
function renameInCsv(csv, from, to, position) {
  const rows = parseCsvRows(String(csv || ''));
  const entries = participantRows(rows);
  const names = new Set(entries.map((r) => rows[r.index][NAME_COLUMN]));
  if (!entries.some((r) => isTarget(rows[r.index], from, position))) return { error: 'not-found' };
  if (to !== from && names.has(to)) return { error: 'name-taken' };
  entries.forEach((r) => { if (isTarget(rows[r.index], from, position)) rows[r.index][NAME_COLUMN] = to; });
  return { csv: toCsv(rows) };
}

// Quita a un participante del informe (resumen y detalle) y vuelve a numerar las posiciones: 1, 2, 3…
function removeFromCsv(csv, name, position) {
  const rows = parseCsvRows(String(csv || ''));
  const entries = participantRows(rows);
  if (!entries.some((r) => isTarget(rows[r.index], name, position))) return { error: 'not-found' };
  const drop = new Set(entries.filter((r) => isTarget(rows[r.index], name, position)).map((r) => r.index));
  const kept = rows.filter((row, index) => !drop.has(index));
  // Las posiciones que quedan se reducen a 1..n respetando su orden.
  const keptEntries = participantRows(kept);
  const positions = Array.from(new Set(keptEntries.map((r) => Number(kept[r.index][POSITION_COLUMN])))).sort((a, b) => a - b);
  const renumber = new Map(positions.map((p, i) => [p, i + 1]));
  keptEntries.forEach((r) => {
    const old = Number(kept[r.index][POSITION_COLUMN]);
    if (renumber.has(old)) kept[r.index][POSITION_COLUMN] = String(renumber.get(old));
  });
  return { csv: toCsv(kept), remaining: keptEntries.filter((r) => r.kind === 'summary').length };
}

// Participantes del informe: una fila por cada uno en el resumen final (aunque dos lleven el mismo nombre).
function countParticipants(csv) {
  const rows = parseCsvRows(String(csv || ''));
  return participantRows(rows).filter((r) => r.kind === 'summary').length;
}

module.exports = { renameInCsv, removeFromCsv, namesIn, toCsv, countParticipants };
