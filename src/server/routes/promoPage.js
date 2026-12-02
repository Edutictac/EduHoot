// Pàgina /promo: descàrrega dels materials de promoció. Llig `public/promo/` en cada petició,
// de manera que un PNG o PDF nou apareix sol. Els fitxers amb el mateix nom base (PDF + PNG) formen una targeta.
const fs = require('fs');
const path = require('path');
const express = require('express');

const EXTS = new Set(['.png', '.pdf']);
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const size = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

function listItems(dir) {
  let names = [];
  try { names = fs.readdirSync(dir); } catch (e) { return []; }
  const groups = new Map();
  for (const name of names) {
    const ext = path.extname(name).toLowerCase();
    if (!EXTS.has(ext) || name.startsWith('.')) continue;
    let st;
    try { st = fs.statSync(path.join(dir, name)); } catch (e) { continue; }
    if (!st.isFile()) continue;
    const base = path.basename(name, path.extname(name));
    if (!groups.has(base)) groups.set(base, { base, files: [] });
    groups.get(base).files.push({ name, ext: ext.slice(1), bytes: st.size });
  }
  return [...groups.values()]
    .sort((a, b) => a.base.localeCompare(b.base, 'ca', { numeric: true }))
    .map((g) => ({ ...g, files: g.files.sort((x, y) => x.ext.localeCompare(y.ext)) }));
}

function render(items) {
  const cards = items.map((it) => {
    const png = it.files.find((f) => f.ext === 'png');
    const title = it.base.replace(/[-_]+/g, ' ');
    const preview = png
      ? `<a class="pm-prev" href="/promo/${encodeURIComponent(png.name)}" target="_blank" rel="noopener"><img src="/promo/${encodeURIComponent(png.name)}" alt="${esc(title)}" loading="lazy"></a>`
      : '<div class="pm-prev pm-none" aria-hidden="true">📄</div>';
    const links = it.files.map((f) => `<a class="btn ${f.ext === 'pdf' ? 'primary' : 'ghost'}" href="/promo/${encodeURIComponent(f.name)}" download>⬇️ ${f.ext.toUpperCase()} <small>${size(f.bytes)}</small></a>`).join('');
    return `<article class="pm-card">${preview}<h3>${esc(title)}</h3><div class="pm-links">${links}</div></article>`;
  }).join('');
  return `<!DOCTYPE html>
<html lang="ca-valencia"><head><meta charset="utf-8"><title>Material de promoció · EduHoot</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#0f162a">
<link rel="icon" href="/icons/logo.svg" type="image/svg+xml">
<link rel="stylesheet" href="/css/promo.css"><link rel="stylesheet" href="/css/edutictac-footer.css"><link rel="stylesheet" href="/css/promoDownloads.css">
</head><body>
<header class="top"><a class="brand" href="/"><img src="/icons/logo.svg" alt="" width="36" height="36"> EduHoot</a>
<nav aria-label="Principal"><a href="/">Inici</a></nav></header>
<main><section class="hero pm-hero"><p class="eyebrow">📣 Promoció</p><h1>Material de promoció</h1>
<p class="pm-lead">Cartells i recursos per a descarregar i compartir.</p></section>
<section class="pm-grid">${cards || '<p class="pm-empty">Encara no hi ha materials.</p>'}</section></main>
<div class="foot"><div class="foot-nav"><a href="/">Inici</a><a href="/join.html">Jugar</a><a href="/create/">Professorat</a></div></div>
</body></html>`;
}

module.exports = function createPromoRouter({ publicPath }) {
  const router = express.Router();
  const dir = path.join(publicPath, 'promo');
  router.get(['/promo', '/promo/'], (req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(render(listItems(dir)));
  });
  // Últimos carteles (PNG) para la portada: los de nombre «mayor» en orden natural.
  router.get('/api/promo/latest', (req, res) => {
    res.set('Cache-Control', 'no-cache');
    const pngs = listItems(dir).filter((it) => it.files.some((f) => f.ext === 'png'));
    res.json(pngs.slice(-3).reverse().map((it) => '/promo/' + encodeURIComponent(it.base + '.png')));
  });
  return router;
};
module.exports.listItems = listItems;
