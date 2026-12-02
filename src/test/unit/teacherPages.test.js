const { test } = require('node:test');
const assert = require('node:assert/strict');
const gate = require('../../server/services/teacherPages');

function run(user, { authentik = true, method = 'GET', url = '/create/homework/?quiz=1' } = {}) {
    const out = { next: false, status: 200 };
    const req = { method, originalUrl: url, user };
    const res = {
        set() { return this; }, type() { return this; },
        status(c) { out.status = c; return this; }, send() { return this; },
        redirect(c, to) { out.status = c; out.to = to; }
    };
    gate({ authentikConfigured: () => authentik })(req, res, () => { out.next = true; });
    return out;
}

test('sense sessió: redirigeix al login amb tornada', () => {
    const o = run(null);
    assert.equal(o.status, 302);
    assert.equal(o.to, '/api/auth/authentik/start?next=' + encodeURIComponent('/create/homework/?quiz=1'));
    assert.equal(o.next, false);
});
test('sense sessió i sense Authentik: va a /create/', () => {
    assert.equal(run(null, { authentik: false }).to, '/create/');
});
test('editor i admin passen', () => {
    assert.equal(run({ role: 'editor' }).next, true);
    assert.equal(run({ role: 'admin' }).next, true);
});
test('un rol desconegut rep 403', () => {
    const o = run({ role: 'altre' });
    assert.equal(o.status, 403);
    assert.equal(o.next, false);
});
