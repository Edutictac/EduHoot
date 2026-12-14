#!/usr/bin/env node
'use strict';
// Lista las claves de `ca` con formas catalanas que no tienen equivalente en `va` en los cuatro i18n-*.js (#40-5).
// Cuando falta una clave `va`, la interfaz usa la de `ca` y salen formas catalanas («aquest», «teva»).
// Uso: node scripts/i18n-va-missing.js [--list]   (sale con código 1 si falta alguna)
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const DIR = path.join(__dirname, '..', 'public', 'js');
const FILES = ['i18n-create.js', 'i18n-host.js', 'i18n-player.js', 'i18n-solo.js'];

function loadDictionaries(file) {
  const src = fs.readFileSync(path.join(DIR, file), 'utf8')
    .replace(/(var|const|let)\s+(translations|i18n)\s*=\s*\{/, 'globalThis.__dict = {');
  const sandbox = { EduhootLang: { init: () => 'es', persist() {} }, console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.document = new Proxy({}, { get: () => () => ({ addEventListener() {}, classList: { add() {}, remove() {} }, style: {} }) });
  sandbox.localStorage = { getItem: () => null, setItem() {} };
  try { vm.runInNewContext(src, sandbox, { filename: file }); } catch (e) { /* solo importa el diccionario, ya capturado */ }
  return sandbox.__dict;
}

// Formas catalanas que en valenciano normativo son otras (la lista se amplía a medida que aparecen).
const CATALANISMS = /\b(aquest(a|s|es)?|aquí|aquell[a-z]*|teva|teves|seva|seves|meva|meves|avui|serveix(en)?|apareix(en)?|existeix(en)?|segueix(en)?|mostreix|surt(en)?|sortir|[a-zà-ú]+eixen?|[a-zà-ú]*(ï|ïs)|puguis?|vulguis?|pugui|vulgui|sigui|tingui|hagi)\b/i;

function report() {
  const out = [];
  FILES.forEach((file) => {
    const dict = loadDictionaries(file);
    if (!dict || !dict.ca) { out.push({ file, error: 'no se pudo leer el diccionario' }); return; }
    const va = dict.va || {};
    out.push({ file, missing: Object.keys(dict.ca).filter((k) => !(k in va) && typeof dict.ca[k] === 'string' && CATALANISMS.test(dict.ca[k].replace(/<[^>]+>/g, ''))), total: Object.keys(dict.ca).length });
  });
  return out;
}

if (require.main === module) {
  const list = process.argv.includes('--list');
  let bad = 0;
  report().forEach((r) => {
    if (r.error) { console.log(`${r.file}: ${r.error}`); bad += 1; return; }
    console.log(`${r.file}: ${r.missing.length} claves de ca con formas catalanas y sin va (de ${r.total})`);
    if (list) r.missing.forEach((k) => console.log('   ' + k));
    bad += r.missing.length;
  });
  process.exit(bad ? 1 : 0);
}
module.exports = { report };
module.exports.loadDictionaries = loadDictionaries;
