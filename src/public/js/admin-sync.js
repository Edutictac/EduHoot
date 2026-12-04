(function () {
  // Pantalla de administración «Sincronizar» (solo castellano, como el resto del panel de admin).
  var KINDS = { quizzes: 'Cuestionario', gameHistory: 'Partida', homeworks: 'Deber' };
  var STATUS = { new: 'Nuevo', exists: 'Ya existe' };
  var WARN = { 'owner-missing': 'Propietario sin cuenta aquí', 'expired-retention': 'Fuera de los 90 días de retención', 'quiz-not-in-package': 'Su cuestionario no va en el paquete: se importa sin enlace', 'has-attempts': 'Ya tiene intentos: se conservan los de este entorno' };
  var ACTION = { skip: 'Omitir', overwrite: 'Sobrescribir', copy: 'Crear copia' };

  var kind = 'quizzes';
  var selected = { quizzes: new Set(), gameHistory: new Set(), homeworks: new Set() };
  var visible = [];
  var env = '';
  var previewItems = [];
  var packageText = '';
  var actionChoice = {}; // «tipo|clave» → acción elegida (la tabla solo pinta una página)
  var SIZE_KEY = 'eduhoot-pagesize-sync';
  var SIZES = [10, 25, 50, 100];
  var DEFAULT_SIZE = 10;
  var pageSize = DEFAULT_SIZE;

  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function json(res) { return res.json().catch(function () { return {}; }); }
  function readSize() {
    var n = DEFAULT_SIZE;
    try { n = parseInt(localStorage.getItem(SIZE_KEY), 10) || DEFAULT_SIZE; } catch (e) { /* sin almacenamiento */ }
    return SIZES.indexOf(n) !== -1 ? n : DEFAULT_SIZE;
  }
  // Paginador de una lista en memoria: anterior, siguiente, «Página X de Y» y «Por página» (compartido y recordado).
  function createPager(ids, onChange) {
    var pager = { page: 1 };
    var box = $(ids.box); var prev = $(ids.prev); var next = $(ids.next); var info = $(ids.info); var size = $(ids.size);
    size.value = String(pageSize);
    pager.pages = function (total) { return Math.max(1, Math.ceil(total / pageSize)); };
    pager.slice = function (list) {
      pager.page = Math.min(Math.max(1, pager.page), pager.pages(list.length));
      var from = (pager.page - 1) * pageSize;
      return list.slice(from, from + pageSize);
    };
    pager.render = function (total) {
      var pages = pager.pages(total);
      pager.page = Math.min(Math.max(1, pager.page), pages);
      box.hidden = total <= SIZES[0];
      prev.disabled = pager.page <= 1;
      next.disabled = pager.page >= pages;
      info.textContent = 'Página ' + pager.page + ' de ' + pages;
    };
    pager.reset = function () { pager.page = 1; };
    prev.addEventListener('click', function () { pager.page -= 1; onChange(); });
    next.addEventListener('click', function () { pager.page += 1; onChange(); });
    size.addEventListener('change', function () {
      pageSize = parseInt(size.value, 10) || DEFAULT_SIZE;
      try { localStorage.setItem(SIZE_KEY, String(pageSize)); } catch (e) { /* sin almacenamiento */ }
      // Los dos paginadores comparten el tamaño elegido y vuelven a la primera página.
      Array.prototype.forEach.call(document.querySelectorAll('.sync-pager__size select'), function (sel) { sel.value = String(pageSize); });
      listPager.reset(); previewPager.reset();
      renderList(visible);
      if (previewItems.length) renderPreview(previewItems);
    });
    return pager;
  }
  var listPager; var previewPager;
  function fmtDate(v) { return v ? new Date(v).toLocaleDateString('es-ES') : ''; }

  function updateCounts() {
    var total = 0;
    Object.keys(selected).forEach(function (k) {
      total += selected[k].size;
      document.querySelector('[data-count="' + k + '"]').textContent = String(selected[k].size);
    });
    $('sync-download').disabled = total === 0;
    $('sync-download').textContent = total ? 'Descargar paquete (' + total + ')' : 'Descargar paquete';
  }

  function renderList(items) {
    visible = items;
    var ul = $('sync-list');
    ul.textContent = '';
    listPager.render(items.length);
    if (!items.length) { ul.appendChild(el('li', { class: 'sync-empty' }, 'Sin resultados.')); return; }
    listPager.slice(items).forEach(function (it) {
      var li = el('li');
      var label = el('label');
      var cb = el('input', { type: 'checkbox', 'data-key': it.key });
      cb.checked = selected[kind].has(it.key);
      cb.addEventListener('change', function () {
        if (cb.checked) selected[kind].add(it.key); else selected[kind].delete(it.key);
        updateCounts();
      });
      label.appendChild(cb);
      label.appendChild(el('span', { class: 'sync-label' }, ' ' + it.label));
      label.appendChild(el('span', { class: 'sync-meta' }, ' · ' + (it.owner || '—') + (it.date ? ' · ' + fmtDate(it.date) : '')));
      li.appendChild(label);
      ul.appendChild(li);
    });
  }

  function loadCandidates() {
    var q = $('sync-q').value.trim();
    return fetch('/api/admin/sync/candidates?kind=' + kind + '&q=' + encodeURIComponent(q), { credentials: 'include' })
      .then(function (res) { return json(res).then(function (body) { return { ok: res.ok, body: body }; }); })
      .then(function (r) {
        if (!r.ok) { $('sync-export-status').textContent = 'No se pudo cargar la lista (¿sesión de administración?).'; renderList([]); return; }
        $('sync-export-status').textContent = '';
        $('sync-env').textContent = r.body.env;
        $('sync-truncated').hidden = !r.body.truncated;
        listPager.reset();
        renderList(r.body.items || []);
      });
  }

  function setTab(next) {
    kind = next;
    document.querySelectorAll('.sync-tabs button').forEach(function (b) {
      b.setAttribute('aria-selected', b.getAttribute('data-kind') === kind ? 'true' : 'false');
    });
    loadCandidates();
  }

  function download() {
    var body = { obfuscate: $('sync-obfuscate').checked, includeImages: $('sync-images').checked };
    Object.keys(selected).forEach(function (k) { body[k] = Array.from(selected[k]); });
    $('sync-export-status').textContent = 'Generando…';
    fetch('/api/admin/sync/export', {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    }).then(function (res) {
      if (!res.ok) throw new Error('export');
      var name = (res.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/);
      return res.blob().then(function (blob) { return { blob: blob, name: name ? name[1] : 'eduhoot-sync.json' }; });
    }).then(function (f) {
      var a = el('a', { href: URL.createObjectURL(f.blob), download: f.name });
      document.body.appendChild(a); a.click(); a.remove();
      $('sync-export-status').textContent = 'Paquete descargado.';
    }).catch(function () { $('sync-export-status').textContent = 'No se pudo exportar.'; });
  }

  function formFor(extra) {
    var form = new FormData();
    form.append('file', new Blob([packageText], { type: 'application/json' }), 'paquete.json');
    Object.keys(extra || {}).forEach(function (k) { form.append(k, extra[k]); });
    return form;
  }

  function renderPreview(items) {
    previewItems = items;
    var tbody = document.querySelector('#sync-table tbody');
    tbody.textContent = '';
    previewPager.render(items.length);
    previewPager.slice(items).forEach(function (it) {
      var tr = el('tr', { 'data-key': it.kind + '|' + it.key });
      tr.appendChild(el('td', {}, KINDS[it.kind] || it.kind));
      tr.appendChild(el('td', {}, it.label || ''));
      tr.appendChild(el('td', { class: 'sync-status-' + it.status }, STATUS[it.status] || it.status));
      tr.appendChild(el('td', {}, (it.warnings || []).map(function (w) { return WARN[w] || w; }).join('; ')));
      var td = el('td');
      var sel = el('select', { 'aria-label': 'Acción para ' + (it.label || '') });
      var rowKey = it.kind + '|' + it.key;
      var chosen = actionChoice[rowKey] || it.defaultAction;
      it.actions.forEach(function (a) { var o = el('option', { value: a }, ACTION[a] || a); if (a === chosen) o.selected = true; sel.appendChild(o); });
      sel.addEventListener('change', function () { actionChoice[rowKey] = sel.value; });
      td.appendChild(sel);
      tr.appendChild(td);
      tbody.appendChild(tr);
    });
  }

  function readFile() {
    var f = $('sync-file').files[0];
    $('sync-preview').disabled = !f;
    $('sync-preview-box').hidden = true;
    $('sync-report').hidden = true;
    $('sync-import-error').textContent = '';
    if (!f) return;
    f.text().then(function (t) { packageText = t; });
  }

  function preview() {
    $('sync-import-error').textContent = '';
    fetch('/api/admin/sync/preview', { method: 'POST', credentials: 'include', body: formFor() })
      .then(function (res) { return json(res).then(function (body) { return { ok: res.ok, body: body }; }); })
      .then(function (r) {
        if (!r.ok) {
          $('sync-import-error').textContent = r.body.error === 'bad-schema' ? 'El paquete es de otra versión del formato.'
            : r.body.error === 'bad-json' ? 'El fichero no es un paquete válido.' : 'No se pudo previsualizar.';
          $('sync-preview-box').hidden = true;
          return;
        }
        env = r.body.env;
        $('sync-images-info').textContent = r.body.imagesMode === 'bundle'
          ? 'El paquete incluye ' + r.body.imagesCount + ' imágenes' + (r.body.imagesMissing ? ' (' + r.body.imagesMissing + ' no se encontraron y quedan enlazadas al origen)' : '') + '.'
          : 'Las imágenes quedan enlazadas a su URL en el entorno de origen.';
        $('sync-confirm-word').textContent = env;
        $('sync-confirm').value = '';
        $('sync-apply').disabled = true;
        actionChoice = {};
        previewPager.reset();
        renderPreview(r.body.items || []);
        $('sync-preview-box').hidden = false;
      })
      .catch(function () { $('sync-import-error').textContent = 'No se pudo previsualizar.'; });
  }

  function apply() {
    var actions = {};
    previewItems.forEach(function (it) {
      var k = it.kind + '|' + it.key;
      actions[k] = actionChoice[k] || it.defaultAction;
    });
    $('sync-apply').disabled = true;
    fetch('/api/admin/sync/apply', {
      method: 'POST', credentials: 'include',
      body: formFor({ actions: JSON.stringify(actions), ownerFallback: $('sync-owner').value, confirm: $('sync-confirm').value.trim() })
    }).then(function (res) { return json(res).then(function (body) { return { ok: res.ok, body: body }; }); })
      .then(function (r) {
        var box = $('sync-report');
        box.hidden = false;
        if (!r.ok) { box.textContent = 'No se importó: ' + (r.body.error === 'confirm-mismatch' ? 'la confirmación no coincide.' : (r.body.error || 'error')); return; }
        var lines = ['Importado en ' + r.body.env + ': ' + r.body.created + ' creados, ' + r.body.updated + ' actualizados, ' + r.body.skipped + ' omitidos' + (r.body.imagesWritten ? ', ' + r.body.imagesWritten + ' imágenes copiadas' : '') + '.'];
        (r.body.items || []).forEach(function (i) {
          if (i.result === 'owner-missing') lines.push('Omitido (propietario sin cuenta): ' + i.key);
          if (i.result === 'quiz-missing') lines.push('Omitido (su cuestionario no se importó): ' + i.key);
          if (i.warning === 'quiz-unlinked') lines.push('Importado sin enlace a cuestionario: ' + i.key);
          if (i.warning === 'attempts-kept') lines.push('Intentos del alumnado conservados: ' + i.key);
        });
        box.textContent = lines.join('\n');
      })
      .catch(function () { $('sync-report').hidden = false; $('sync-report').textContent = 'No se pudo importar.'; });
  }

  document.querySelectorAll('.sync-tabs button').forEach(function (b) {
    b.addEventListener('click', function () { setTab(b.getAttribute('data-kind')); });
  });
  var timer;
  $('sync-q').addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(loadCandidates, 250); });
  $('sync-select-all').addEventListener('click', function () {
    visible.forEach(function (it) { selected[kind].add(it.key); }); // todos los resultados, no solo la página
    renderList(visible);
    updateCounts();
  });
  $('sync-download').addEventListener('click', download);
  $('sync-file').addEventListener('change', readFile);
  $('sync-preview').addEventListener('click', preview);
  $('sync-confirm').addEventListener('input', function () { $('sync-apply').disabled = !env || $('sync-confirm').value.trim().toLowerCase() !== env; });
  $('sync-apply').addEventListener('click', apply);
  pageSize = readSize();
  listPager = createPager({ box: 'sync-pager', prev: 'sync-prev', next: 'sync-next', info: 'sync-page-info', size: 'sync-size' }, function () { renderList(visible); });
  previewPager = createPager({ box: 'sync-prev-pager', prev: 'sync-prev-prev', next: 'sync-prev-next', info: 'sync-prev-info', size: 'sync-prev-size' }, function () { renderPreview(previewItems); });
  updateCounts();
  loadCandidates();
})();
