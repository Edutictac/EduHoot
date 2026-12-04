const { test } = require('node:test');
const assert = require('node:assert/strict');

const { stageGate, stageNoIndex, redirectState, COOKIE } = require('../../server/stageGate');

const STAGE = { NODE_ENV: 'staging' };
const ON = async () => ({ enabled: true });
const USER = { id: 'u1', role: 'editor' };
const ADMIN = { id: 'a1', role: 'admin' };
const byHeader = async req => (req.headers['x-user'] === 'admin' ? ADMIN : req.headers['x-user'] ? USER : null);

function run(mw, { method = 'GET', url = '/', headers = {} } = {}) {
    return new Promise(resolve => {
        const out = { headers: {}, next: false, status: 200 };
        const req = { method, originalUrl: url, path: url.split('?')[0], headers, secure: false };
        const res = {
            set(k, v) { out.headers[String(k).toLowerCase()] = v; return this; },
            type() { return this; },
            status(code) { out.status = code; return this; },
            json(body) { out.body = body; resolve(out); },
            send(body) { out.body = body; resolve(out); },
            redirect(code, to) { out.status = code; out.location = to; resolve(out); }
        };
        Promise.resolve(mw(req, res, () => { out.next = true; resolve(out); })).catch(e => resolve({ error: e }));
    });
}


test('fora de stage, sense ajust o apagada no fa res', async () => {
    assert.equal((await run(stageGate({ NODE_ENV: 'production' }, ON, byHeader))).next, true);
    assert.equal((await run(stageGate(STAGE, async () => ({}), byHeader))).next, true);
    assert.equal((await run(stageGate(STAGE, async () => ({ enabled: false }), byHeader))).next, true);
});

test('activa: sense la cookie de /dev, tothom va a producció (també amb sessió); amb ella es queda', async () => {
    const mw = stageGate(STAGE, ON, byHeader);
    const r = await run(mw, { url: '/create/?lang=va' });
    assert.equal(r.status, 302);
    assert.equal(r.location, 'https://eduhoot.edutictac.es/create/?lang=va');
    assert.equal(r.headers['cache-control'], 'no-store');
    assert.equal((await run(mw, { url: '/create/', headers: { 'x-user': 'admin' } })).status, 302);
    assert.equal((await run(mw, { url: '/create/', headers: { cookie: COOKIE + '=1' } })).next, true);
});

test('STAGE_REDIRECT_URL canvia el destí', async () => {
    const r = await run(stageGate({ ...STAGE, STAGE_REDIRECT_URL: 'https://prod.example/' }, ON, byHeader), { url: '/x' });
    assert.equal(r.location, 'https://prod.example/x');
});

test('/api/version i robots.txt sempre; els mètodes que no són GET, 403', async () => {
    const mw = stageGate(STAGE, ON, byHeader);
    assert.equal((await run(mw, { url: '/api/version' })).next, true);
    assert.equal((await run(mw, { url: '/robots.txt' })).next, true);
    const r = await run(mw, { method: 'POST', url: '/api/x' });
    assert.equal(r.status, 403);
    assert.equal(r.location, undefined);
});

test('/dev: sense sessió va al login d\'Authentik; admin entra i rep la cookie; la resta va a producció', async () => {
    const mw = stageGate(STAGE, ON, byHeader);
    assert.equal((await run(mw, { url: '/dev' })).location, '/api/auth/authentik/start?next=/dev');
    const admin = await run(mw, { url: '/dev', headers: { 'x-user': 'admin' } });
    assert.equal(admin.next, true);
    assert.match(admin.headers['set-cookie'], new RegExp('^' + COOKIE + '=1; .*HttpOnly'));
    const other = await run(mw, { url: '/dev', headers: { 'x-user': '1' } });
    assert.equal(other.location, 'https://eduhoot.edutictac.es/');
    assert.equal(other.headers['set-cookie'], undefined);
});

test('el login d\'Authentik és accessible sense sessió', async () => {
    const mw = stageGate(STAGE, ON, byHeader);
    assert.equal((await run(mw, { url: '/api/auth/authentik/callback?code=x' })).next, true);
});

test('/dev/ (amb barra) és la mateixa entrada que /dev: es decideix pel rol d\'admin, no per la cookie', async () => {
    const mw = stageGate(STAGE, ON, byHeader);
    assert.equal((await run(mw, { url: '/dev/' })).location, '/api/auth/authentik/start?next=/dev');
    const admin = await run(mw, { url: '/dev/', headers: { 'x-user': 'admin' } });
    assert.equal(admin.next, true);
    assert.match(admin.headers['set-cookie'], new RegExp('^' + COOKIE + '=1; '));
    assert.equal((await run(mw, { url: '/dev/', headers: { 'x-user': '1' } })).location, 'https://eduhoot.edutictac.es/');
    // Les subrutes de /dev sí necessiten haver entrat abans (cookie).
    assert.equal((await run(mw, { url: '/dev/404' })).location, 'https://eduhoot.edutictac.es/dev/404');
});

test('interruptor: l\'ajust guardat el desactiva i el torna a activar', async () => {
    let setting = { enabled: true };
    const mw = stageGate(STAGE, async () => setting, byHeader);
    assert.equal((await run(mw)).status, 302);
    setting = { enabled: false };
    const { setTimeout: wait } = require('node:timers/promises');
    await wait(3100);
    assert.equal((await run(mw)).next, true);
    setting = { enabled: true };
    await wait(3100);
    assert.equal((await run(mw)).status, 302);
});

test('interruptor: STAGE_REDIRECT=off preval sobre l\'ajust', async () => {
    assert.equal((await run(stageGate({ ...STAGE, STAGE_REDIRECT: 'off' }, ON, byHeader))).next, true);
});

test('redirectState resumix què s\'aplica', () => {
    assert.deepEqual(redirectState(STAGE, { enabled: true }), { stage: true, forcedOff: false, enabled: true, active: true });
    assert.equal(redirectState(STAGE, {}).active, false);
    assert.equal(redirectState({ ...STAGE, STAGE_REDIRECT: 'OFF' }, { enabled: true }).active, false);
    assert.equal(redirectState({ NODE_ENV: 'production' }, { enabled: true }).active, false);
});

test('stage no s\'indexa: capçalera i robots.txt; la resta d\'entorns no canvia', async () => {
    const r = await run(stageNoIndex({ NODE_ENV: 'staging' }), { url: '/robots.txt' });
    assert.equal(r.headers['x-robots-tag'], 'noindex, nofollow');
    assert.equal(r.body, 'User-agent: *\nDisallow: /\n');
    const p = await run(stageNoIndex({ NODE_ENV: 'production' }), { url: '/robots.txt' });
    assert.equal(p.next, true);
    assert.equal(p.headers['x-robots-tag'], undefined);
});


test('apagada: l\'admin que entra per /dev o /dev/ rep la cookie igualment; un altre usuari no', async () => {
    const mw = stageGate(STAGE, async () => ({ enabled: false }), byHeader);
    for (const url of ['/dev', '/dev/']) {
        const r = await run(mw, { url, headers: { 'x-user': 'admin' } });
        assert.equal(r.next, true);
        assert.match(String(r.headers['set-cookie']), new RegExp(COOKIE + '=1'));
    }
    const u = await run(mw, { url: '/dev', headers: { 'x-user': 'editor' } });
    assert.equal(u.next, true);
    assert.equal(u.headers['set-cookie'], undefined);
});
