#!/usr/bin/env node
// Converteix l'exportació de quizzes de Stage en un fitxer que es puga importar en producció.
// Guia pas a pas: docs/QUIZZES_STG2PROD.md. No toca cap base de dades: només llig i escriu fitxers JSON.
//
// Ús:
//   node scripts/convert-stage-quizzes.js --stage stage.json --prod prod.json [--out sortida.json] [opcions]
//   (sense --out és una prova: mostra l'informe i no escriu res)
//
// Què fa amb cada quiz de Stage:
//   - descarta els de prova (devSeedKey) i els que ja són en producció (mateix nom i mateixes preguntes);
//   - li assigna un id nou, a continuació del més alt de producció (els d'Stage col·lidirien);
//   - canvia el propietari pel de producció, buscat pel correu (els ids d'usuari són de cada entorn);
//   - posa a zero les estadístiques i lleva el token de propietari.
const fs = require('fs');
const crypto = require('crypto');

const GLOBAL_OWNER_ID = 'global-anon-owner';
const GLOBAL_OWNER_EMAIL = 'anon@local';
const UPLOADS_PREFIX = '/uploads/quiz-images/';

function listOf(value) {
  return String(value || '').split(',').map((s) => s.trim()).filter(Boolean);
}

function quizzesOf(data, label) {
  const list = Array.isArray(data) ? data : (data && Array.isArray(data.quizzes) ? data.quizzes : null);
  if (!list) throw new Error(`${label}: format no reconegut (s'esperava { quizzes: [...] }).`);
  return list;
}

function contentKey(quiz) {
  return crypto.createHash('sha256').update(JSON.stringify({ name: String(quiz.name || '').trim(), questions: quiz.questions || [] })).digest('hex');
}

// Fitxers pujats al servidor (/uploads/quiz-images/…) que citen les preguntes: s'han de copiar a part.
function uploadsOf(quiz) {
  const found = new Set();
  for (const q of quiz.questions || []) {
    for (const value of [q.image, q.video]) {
      if (typeof value === 'string' && value.startsWith(UPLOADS_PREFIX)) found.add(value.slice(UPLOADS_PREFIX.length));
    }
  }
  return [...found];
}

// opts: { ownersFile: { correu: { id, nickname } }, onlyIds: [], onlyOwners: [], includeSeed, keepStats, visibility, unmapped: 'skip'|'anon' }
function convert(stageData, prodData, opts = {}) {
  const stage = quizzesOf(stageData, 'Stage');
  const prod = quizzesOf(prodData, 'Producció');
  const unmapped = opts.unmapped === 'anon' ? 'anon' : 'skip';
  const onlyIds = new Set((opts.onlyIds || []).map(String));
  const onlyOwners = new Set((opts.onlyOwners || []).map((e) => e.toLowerCase()));

  let nextId = prod.reduce((max, q) => Math.max(max, Number(q.id) || 0), 0);
  const existing = new Set(prod.map(contentKey));

  // Propietaris de producció, pel correu: els que ja tenen quizzes allí i, per damunt, el fitxer --owners.
  const owners = new Map();
  for (const q of prod) {
    const email = String(q.ownerEmail || '').toLowerCase();
    if (email && email !== GLOBAL_OWNER_EMAIL && q.ownerId) owners.set(email, { id: String(q.ownerId), nickname: q.ownerNickname || '' });
  }
  for (const [email, v] of Object.entries(opts.ownersFile || {})) {
    if (v && v.id) owners.set(email.toLowerCase(), { id: String(v.id), nickname: v.nickname || '' });
  }

  const out = [];
  const report = [];
  const uploads = new Set();
  const idMap = {};
  const skip = (quiz, reason) => report.push({ stageId: quiz.id, name: quiz.name, owner: quiz.ownerEmail, action: 'omès', reason });

  for (const quiz of [...stage].sort((a, b) => Number(a.id) - Number(b.id))) {
    const email = String(quiz.ownerEmail || '').toLowerCase();
    if (quiz.devSeedKey && !opts.includeSeed) { skip(quiz, 'quiz de prova (devSeedKey)'); continue; }
    if (onlyIds.size && !onlyIds.has(String(quiz.id))) { skip(quiz, 'no seleccionat (--only)'); continue; }
    if (onlyOwners.size && !onlyOwners.has(email)) { skip(quiz, 'no seleccionat (--owner)'); continue; }
    const key = contentKey(quiz);
    if (existing.has(key)) { skip(quiz, 'ja existeix en producció (mateix nom i preguntes)'); continue; }

    let owner;
    if (!email || email === GLOBAL_OWNER_EMAIL || quiz.ownerId === GLOBAL_OWNER_ID) {
      owner = { id: GLOBAL_OWNER_ID, email: GLOBAL_OWNER_EMAIL, nickname: '' };
    } else if (owners.has(email)) {
      owner = { ...owners.get(email), email: quiz.ownerEmail };
    } else if (unmapped === 'anon') {
      owner = { id: GLOBAL_OWNER_ID, email: GLOBAL_OWNER_EMAIL, nickname: '' };
    } else {
      skip(quiz, 'el propietari no té compte en producció (vore --owners)');
      continue;
    }

    const copy = JSON.parse(JSON.stringify(quiz));
    delete copy.devSeedKey;
    delete copy.ownerToken;
    nextId += 1;
    copy.id = nextId;
    copy.ownerId = owner.id;
    copy.ownerEmail = owner.email;
    if (owner.nickname) copy.ownerNickname = owner.nickname; else delete copy.ownerNickname;
    if (!opts.keepStats) { copy.playsCount = 0; copy.playersCount = 0; }
    if (['private', 'unlisted', 'public'].includes(opts.visibility)) copy.visibility = opts.visibility;

    existing.add(key);
    out.push(copy);
    idMap[quiz.id] = nextId;
    uploadsOf(copy).forEach((f) => uploads.add(f));
    report.push({ stageId: quiz.id, newId: nextId, name: quiz.name, owner: owner.email, action: 'inclòs', reason: owner.id === GLOBAL_OWNER_ID && email !== GLOBAL_OWNER_EMAIL && email ? 'propietari anònim (sense compte)' : '' });
  }

  return {
    file: { format: 'eduhoot-quizzes', version: 1, exportedAt: new Date().toISOString(), count: out.length, quizzes: out },
    report, idMap, uploads: [...uploads].sort()
  };
}

function parseArgs(argv) {
  const args = { _: [] };
  const flags = new Set(['include-seed', 'keep-stats', 'help']);
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith('--')) { args._.push(a); continue; }
    const name = a.slice(2);
    if (flags.has(name)) args[name] = true;
    else { args[name] = argv[i + 1]; i += 1; }
  }
  return args;
}

const HELP = `Ús: node scripts/convert-stage-quizzes.js --stage stage.json --prod prod.json [--out sortida.json]
  --stage FITXER     exportació de quizzes d'Stage (obligatori)
  --prod FITXER      exportació de producció, com a còpia i per a no duplicar (obligatori)
  --out FITXER       on escriure el resultat; sense això, només es mostra l'informe
  --owners FITXER    JSON { "correu": { "id": "<id d'usuari en producció>", "nickname": "" } } per als que no tenen quizzes en producció
  --owner CORREUS    només els quizzes d'estos correus (separats per comes)
  --only IDS         només estos ids d'Stage (separats per comes)
  --unmapped skip|anon  propietari sense compte en producció: ometre (per defecte) o deixar-lo anònim
  --visibility private|unlisted|public  força la visibilitat de tots
  --include-seed     inclou els quizzes de prova (devSeedKey)
  --keep-stats       conserva playsCount i playersCount`;

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.stage || !args.prod) { console.log(HELP); process.exit(args.help ? 0 : 1); }
  const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
  const result = convert(read(args.stage), read(args.prod), {
    ownersFile: args.owners ? read(args.owners) : {},
    onlyIds: listOf(args.only),
    onlyOwners: listOf(args.owner),
    includeSeed: !!args['include-seed'],
    keepStats: !!args['keep-stats'],
    visibility: args.visibility,
    unmapped: args.unmapped
  });
  for (const r of result.report) {
    const id = r.action === 'inclòs' ? `${r.stageId} -> ${r.newId}` : String(r.stageId);
    console.log(`${r.action.padEnd(7)} ${id.padEnd(10)} ${String(r.name).slice(0, 40).padEnd(40)} ${String(r.owner || '').padEnd(34)} ${r.reason}`);
  }
  const included = result.file.count;
  console.log(`\nInclosos: ${included}. Omesos: ${result.report.length - included}.`);
  if (result.uploads.length) {
    console.log(`\nFitxers pujats que cal copiar a producció (${result.uploads.length}), a /uploads/quiz-images/:`);
    result.uploads.forEach((f) => console.log('  ' + f));
  }
  if (!args.out) { console.log('\nProva: no s\'ha escrit cap fitxer (afig --out).'); return; }
  fs.writeFileSync(args.out, JSON.stringify(result.file, null, 2));
  fs.writeFileSync(args.out.replace(/\.json$/i, '') + '.mapa-ids.json', JSON.stringify(result.idMap, null, 2));
  console.log(`\nEscrit: ${args.out} (i ${args.out.replace(/\.json$/i, '')}.mapa-ids.json, amb el id d'Stage -> id de producció).`);
}

if (require.main === module) main();

module.exports = { convert, uploadsOf, contentKey };
