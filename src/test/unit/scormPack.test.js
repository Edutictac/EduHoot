const { test } = require('node:test');
const assert = require('node:assert/strict');

const scorm = require('../../public/js/scorm-pack');

const OPTS = { quizId: 7, title: 'Música & «instruments» <bàsics>', origin: 'https://eduhoot.edutictac.es/', lang: 'va' };

function readZip(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const end = bytes.length - 22;
    assert.equal(view.getUint32(end, true), 0x06054b50, 'final de directori central');
    const count = view.getUint16(end + 10, true);
    let pos = view.getUint32(end + 16, true);
    const files = {};
    for (let i = 0; i < count; i++) {
        assert.equal(view.getUint32(pos, true), 0x02014b50);
        const crc = view.getUint32(pos + 16, true);
        const size = view.getUint32(pos + 24, true);
        const nameLen = view.getUint16(pos + 28, true);
        const local = view.getUint32(pos + 42, true);
        const name = new TextDecoder().decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
        assert.equal(view.getUint32(local, true), 0x04034b50);
        const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        const data = bytes.subarray(start, start + size);
        assert.equal(scorm.crc32(data), crc, 'CRC de ' + name);
        files[name] = new TextDecoder().decode(data);
        pos += 46 + nameLen;
    }
    return files;
}

test('crc32 coincidix amb el valor conegut de «123456789»', () => {
    assert.equal(scorm.crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
});

test('el ZIP porta els tres fitxers i es pot tornar a llegir', () => {
    const files = readZip(scorm.zip(scorm.buildFiles({ ...OPTS, version: '1.2' })));
    assert.deepEqual(Object.keys(files).sort(), ['eduhoot-scorm.js', 'imsmanifest.xml', 'index.html']);
});

test('manifest SCORM 1.2: versió, sco, fitxers i títol escapat', () => {
    const m = readZip(scorm.zip(scorm.buildFiles({ ...OPTS, version: '1.2' })))['imsmanifest.xml'];
    assert.match(m, /<schemaversion>1\.2<\/schemaversion>/);
    assert.match(m, /adlcp:scormtype="sco"/);
    assert.match(m, /href="index\.html"/);
    assert.match(m, /<file href="eduhoot-scorm\.js"\/>/);
    assert.match(m, /Música &amp; «instruments» &lt;bàsics&gt;/);
    assert.doesNotMatch(m, /<bàsics>/);
});

test('manifest SCORM 2004: 4a edició i scormType', () => {
    const m = readZip(scorm.zip(scorm.buildFiles({ ...OPTS, version: '2004' })))['imsmanifest.xml'];
    assert.match(m, /2004 4th Edition/);
    assert.match(m, /adlcp:scormType="sco"/);
    assert.match(m, /adlcp_v1p3/);
});

test('versió desconeguda cau a SCORM 1.2', () => {
    const m = scorm.buildFiles({ ...OPTS, version: 'xxx' })[0].data;
    assert.match(m, /<schemaversion>1\.2</);
});

test('index.html: iframe cap a /solo/ amb scorm=1, origen sense barra final i JSON segur', () => {
    const html = scorm.buildFiles({ ...OPTS, version: '1.2', strings: { noLms: 'Sense LMS', openNew: 'Obri' } })[1].data;
    assert.match(html, /"origin":"https:\/\/eduhoot\.edutictac\.es"/);
    assert.match(html, /"url":"https:\/\/eduhoot\.edutictac\.es\/solo\/\?id=7&scorm=1&lang=va"/);
    assert.match(html, /Sense LMS/);
    assert.match(html, /<title>Música &amp; «instruments» &lt;bàsics&gt;<\/title>/);
    // El títol no pot tancar l'script: no hi ha «</script>» extra dins del JSON.
    const evil = scorm.buildFiles({ ...OPTS, quizId: '</script><b>', version: '1.2' })[1].data;
    assert.equal((evil.match(/<\/script>/g) || []).length, 2);
});

test('l\'embolcall és JavaScript vàlid i només accepta missatges del seu iframe', () => {
    const js = scorm.buildFiles({ ...OPTS, version: '1.2' })[2].data;
    assert.doesNotThrow(() => new Function(js));
    assert.match(js, /event\.origin !== cfg\.origin/);
    assert.match(js, /event\.source !== frame\.contentWindow/);
});

// Simula un LMS i el navegador per a comprovar què escriu l'embolcall.
function runWrapper(version, { prior = {}, noApi = false } = {}) {
    const files = scorm.buildFiles({ ...OPTS, version });
    const js = files[2].data;
    const calls = [];
    const store = { ...prior };
    const lms = version === '2004'
        ? { Initialize: () => { calls.push('init'); return 'true'; }, GetValue: (k) => store[k] || '', SetValue: (k, v) => { store[k] = v; calls.push(k + '=' + v); return 'true'; }, Commit: () => 'true', Terminate: () => { calls.push('term'); return 'true'; } }
        : { LMSInitialize: () => { calls.push('init'); return 'true'; }, LMSGetValue: (k) => store[k] || '', LMSSetValue: (k, v) => { store[k] = v; calls.push(k + '=' + v); return 'true'; }, LMSCommit: () => 'true', LMSFinish: () => { calls.push('term'); return 'true'; } };
    const frame = { contentWindow: {}, src: '' };
    const notice = { hidden: true };
    const listeners = {};
    const win = {
        EDUHOOT_SCORM: { version, origin: 'https://eduhoot.edutictac.es', url: 'https://eduhoot.edutictac.es/solo/?id=7&scorm=1', passPercent: 50 },
        addEventListener: (type, fn) => { listeners[type] = fn; }
    };
    win.parent = win;
    if (!noApi) win[version === '2004' ? 'API_1484_11' : 'API'] = lms;
    const doc = { getElementById: (id) => (id === 'eduhoot-frame' ? frame : notice) };
    new Function('window', 'document', js)(win, doc);
    const send = (origin, source, data) => listeners.message({ origin, source, data });
    return { calls, store, frame, notice, send, fromFrame: (data) => send('https://eduhoot.edutictac.es', frame.contentWindow, data), listeners };
}

test('obrir l\'activitat sense jugar no parla amb l\'LMS: cap intent ni nota (#40-8)', () => {
    const r = runWrapper('1.2');
    assert.equal(r.frame.src, 'https://eduhoot.edutictac.es/solo/?id=7&scorm=1');
    assert.deepEqual(r.calls, []);
    r.listeners.pagehide();
    assert.deepEqual(r.calls, []);
});

test('SCORM 1.2: la nota es passa en acabar', () => {
    const r = runWrapper('1.2');
    assert.equal(r.frame.src, 'https://eduhoot.edutictac.es/solo/?id=7&scorm=1');
    r.fromFrame({ type: 'eduhoot:result', correct: 7, total: 10, score: 5400 });
    assert.equal(r.store['cmi.core.score.raw'], '70');
    assert.equal(r.store['cmi.core.score.max'], '100');
    assert.equal(r.store['cmi.core.lesson_status'], 'passed');
});

test('SCORM 1.2: sota el 50 % és «failed» i una nota pitjor no n\'esborra una millor', () => {
    const r = runWrapper('1.2');
    r.fromFrame({ type: 'eduhoot:result', correct: 3, total: 10 });
    assert.equal(r.store['cmi.core.lesson_status'], 'failed');
    r.fromFrame({ type: 'eduhoot:result', correct: 9, total: 10 });
    assert.equal(r.store['cmi.core.score.raw'], '90');
    r.fromFrame({ type: 'eduhoot:result', correct: 1, total: 10 });
    assert.equal(r.store['cmi.core.score.raw'], '90');
    assert.equal(r.store['cmi.core.lesson_status'], 'passed');
});

test('SCORM 2004: nota, escala 0-1, completion i success', () => {
    const r = runWrapper('2004');
    r.fromFrame({ type: 'eduhoot:result', correct: 2, total: 3 });
    assert.equal(r.store['cmi.score.raw'], '67');
    assert.equal(r.store['cmi.score.scaled'], '0.6700');
    assert.equal(r.store['cmi.completion_status'], 'completed');
    assert.equal(r.store['cmi.success_status'], 'passed');
});

test('no canvia l\'estat d\'un intent ja completat en obrir-lo', () => {
    const r = runWrapper('1.2', { prior: { 'cmi.core.lesson_status': 'completed' } });
    assert.equal(r.store['cmi.core.lesson_status'], 'completed');
    assert.deepEqual(r.calls, []);
});

test('un qüestionari només d\'enquestes (total 0) es completa sense nota', () => {
    const r = runWrapper('1.2');
    r.fromFrame({ type: 'eduhoot:result', correct: 0, total: 0 });
    assert.equal(r.store['cmi.core.lesson_status'], 'completed');
    assert.equal(r.store['cmi.core.score.raw'], undefined);
});

test('ignora missatges d\'un altre origen, d\'una altra finestra o d\'un altre tipus', () => {
    const r = runWrapper('1.2');
    r.send('https://evil.example', r.frame.contentWindow, { type: 'eduhoot:result', correct: 10, total: 10 });
    r.send('https://eduhoot.edutictac.es', {}, { type: 'eduhoot:result', correct: 10, total: 10 });
    r.fromFrame({ type: 'altra-cosa', correct: 10, total: 10 });
    assert.equal(r.store['cmi.core.score.raw'], undefined);
});

test('sense API de l\'LMS mostra l\'avís i carrega Solo igualment', () => {
    const r = runWrapper('1.2', { noApi: true });
    assert.equal(r.notice.hidden, false);
    assert.equal(r.frame.src, 'https://eduhoot.edutictac.es/solo/?id=7&scorm=1');
    assert.doesNotThrow(() => r.fromFrame({ type: 'eduhoot:result', correct: 1, total: 1 }));
});

test('en tancar la pàgina tanca la sessió SCORM una sola vegada', () => {
    const r = runWrapper('2004');
    r.fromFrame({ type: 'eduhoot:result', correct: 1, total: 2 });
    r.listeners.pagehide();
    r.listeners.beforeunload();
    assert.equal(r.calls.filter((c) => c === 'term').length, 1);
});

test('nom de fitxer segons versió i títol', () => {
    assert.equal(scorm.fileName('Música: instruments bàsics', '1.2'), 'musica-instruments-basics-scorm12.zip');
    assert.equal(scorm.fileName('', '2004'), 'quiz-scorm2004.zip');
});
