const { test } = require('node:test');
const assert = require('node:assert/strict');
const report = require('../../server/services/sessionReport');

test('la caducidad del informe es de 24 h por defecto y se acota entre 1 y 168 h', () => {
  assert.equal(report.DEFAULT_REPORT_TTL_HOURS, 24);
  assert.equal(report.getReportTtlHours(), 24);
  assert.equal(report.normalizeReportTtlHours(0), 1);
  assert.equal(report.normalizeReportTtlHours(9999), 168);
  assert.equal(report.normalizeReportTtlHours('12'), 12);
  assert.equal(report.normalizeReportTtlHours('abc'), 24);
  assert.equal(report.setReportTtlHours(48), 48);
  assert.equal(report.getReportTtlHours(), 48);
  report.setReportTtlHours(24);
});

test('el aviso dice si la partida queda guardada en «Partidas» (solo con cuenta)', () => {
  report.setReportTtlHours(24);
  assert.deepEqual(report.reportNoticeOf({ gameData: { ownerUserId: 'u1' } }), { reportTtlHours: 24, reportSaved: true, reportSavedDays: 90 });
  assert.deepEqual(report.reportNoticeOf({ gameData: { ownerUserId: '' } }), { reportTtlHours: 24, reportSaved: false, reportSavedDays: 90 });
  assert.deepEqual(report.reportNoticeOf({}), { reportTtlHours: 24, reportSaved: false, reportSavedDays: 90 });
});
