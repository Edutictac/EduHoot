// Terminologia de la interfície en valencià (#41): les formes descartades no han de tornar a aparéixer.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const JS = path.join(__dirname, '..', '..', 'public', 'js');
const files = fs.readdirSync(JS).filter((f) => f.endsWith('.js')).map((f) => [f, fs.readFileSync(path.join(JS, f), 'utf8')]);

// [forma descartada, forma correcta, punt de la #41]
const RETIRED = [
  [/Següent pregunta|la següent pregunta/, 'Pregunta següent', '#41-3'],
  [/Editar al creador/, 'Editar en el creador', '#41-5'],
  [/Cert \/ Fals/, 'Vertader / Fals', '#41-2']
];

// #41-2: el mateix tipus de pregunta es diu igual en el creador i en el generador IA (bloc «ca», que també usa «va»).
test('#41-2: el creador i el generador IA nomenen igual els tipus d\'ordenar i de vertader o fals', () => {
  const creator = fs.readFileSync(path.join(JS, 'quizCreator.js'), 'utf8');
  const create = fs.readFileSync(path.join(JS, 'i18n-create.js'), 'utf8');
  assert.match(creator, /questionTypeTf: 'Vertader \/ Fals'/);
  assert.match(create, /iaTypeTf: 'Vertader \/ Fals'/);
  assert.match(creator, /questionTypeOrder: 'Ordenació'/);
  assert.match(create, /iaTypeOrder: 'Ordenació'/);
});

for (const [pattern, good, ref] of RETIRED) {
  test(`${ref}: no queda «${pattern.source}»; s'usa «${good}»`, () => {
    const hits = files.filter(([, src]) => pattern.test(src)).map(([f]) => f);
    assert.deepEqual(hits, []);
  });
}

test('#41-5: cap text de la interfície diu «amfitrió» (ni «anfitrió»): qui dirigix la partida no sempre és docent', () => {
  // Només el codi, no els comentaris.
  const hits = files.filter(([, src]) => src.split('\n').some((line) => !/^\s*\/\//.test(line) && /amfitri|anfitrió(?!n)/.test(line)))
    .map(([f]) => f);
  assert.deepEqual(hits, []);
});

test('#41-6: el text de la llista buida de deures nomena el botó 📑, no 📚', () => {
  const src = fs.readFileSync(path.join(JS, 'homeworkManage.js'), 'utf8');
  assert.ok(!src.includes('📚'));
  assert.ok((src.match(/📑/g) || []).length >= 9);
});

// Blocs «ca» i «va» d'un fitxer de traduccions, amb els seus textos: [idioma, clau, valor].
function caVaStrings(src) {
  const out = [];
  const re = /(?<![\w$])['"]?(ca|va)['"]?\s*:\s*\{/g;
  let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length; let depth = 1; let q = null;
    const start = i;
    while (i < src.length && depth) {
      const c = src[i];
      if (q) { if (c === '\\') { i += 2; continue; } if (c === q) q = null; }
      else if (c === "'" || c === '"' || c === '`') q = c;
      else if (c === '{') depth += 1;
      else if (c === '}') depth -= 1;
      i += 1;
    }
    const body = src.slice(start, i - 1);
    const str = /([\w$]+|"[^"]+"|'[^']+')\s*:\s*(['"])((?:\\.|(?!\2).)*)\2/gs;
    let sm;
    while ((sm = str.exec(body))) out.push([m[1], sm[1].replace(/['"]/g, ''), sm[3]]);
  }
  return out;
}

test('#41-1: cap text en valencià o català diu «quiz»: es diu «qüestionari»', () => {
  const hits = [];
  for (const [f, src] of files) {
    for (const [lang, key, val] of caVaStrings(src)) {
      if (/(?<![\w/\-])[Qq]uiz(zes)?(?![\w/\-])/.test(val)) hits.push(`${f} ${lang}.${key}: ${val}`);
    }
  }
  assert.deepEqual(hits, []);
});

// #41-4: els botons, les caselles i les opcions van en infinitiu (les instruccions i els avisos, en imperatiu).
const INFINITIVE = [
  ['i18n-host.js', 'opt_send_students', 'Mostrar les preguntes'],
  ['i18n-host.js', 'opt_show_question_countdown', 'Mostrar la pregunta en 3,2,1'],
  ['i18n-host.js', 'start_btn', 'Iniciar la partida'],
  ['i18n-host.js', 'cancel_btn', 'Cancel·lar la partida'],
  ['i18n-player.js', 'submit_multiple', 'Enviar les respostes'],
  ['i18n-player.js', 'join_continue', 'Continuar'],
  ['i18n-solo.js', 'flashcardsResultDialog', 'Mostrar el diàleg de resultat'],
  ['answersExplorer.js', 'showCorrect', 'Mostrar la resposta correcta'],
  ['quizCreator.js', 'dlgOk', 'Acceptar']
];
for (const [f, key, want] of INFINITIVE) {
  test(`#41-4: ${f} ${key} en infinitiu («${want}»)`, () => {
    const src = files.find(([name]) => name === f)[1];
    const vals = caVaStrings(src).filter(([, k]) => k === key).map(([, , v]) => v);
    assert.ok(vals.length > 0);
    for (const v of vals) assert.equal(v, want);
  });
}
