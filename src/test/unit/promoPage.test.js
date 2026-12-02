const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { listItems } = require('../../server/routes/promoPage');

test('agrupa PDF i PNG pel nom base i ignora la resta', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'promo-'));
    for (const f of ['a-v2.pdf', 'a-v2.png', 'a-v10.png', 'solo.pdf', 'nota.txt', '.ocult.png']) fs.writeFileSync(path.join(d, f), 'x');
    const items = listItems(d);
    assert.deepEqual(items.map(i => i.base), ['a-v2', 'a-v10', 'solo']);
    assert.deepEqual(items[0].files.map(f => f.ext), ['pdf', 'png']);
});
test('una carpeta inexistent dona llista buida', () => {
    assert.deepEqual(listItems('/no/existeix'), []);
});
