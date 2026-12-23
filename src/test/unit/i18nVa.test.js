const { test } = require('node:test');
const assert = require('node:assert/strict');
const { report } = require('../../scripts/i18n-va-missing');

// Sin clave `va`, la interfaz usa la de `ca` y salen formas catalanas («aquest», «teva»…) en pantallas en valenciano (#40-5).
test('ninguna clave de ca con formas catalanas se queda sin su equivalente va', () => {
  report().forEach((r) => {
    assert.ok(!r.error, r.error);
    assert.deepEqual(r.missing, [], `${r.file}: claves sin va`);
  });
});
