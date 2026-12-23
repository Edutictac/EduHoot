// Plantilla de papel (proposta 31): un PDF imprimible del quiz para que el alumnado responda en papel
// mientras el quiz se proyecta. No hay corrección ni registro de respuestas. Reutiliza los ayudantes
// de create-export.js (jsPDF, imágenes, correspondencia y ordenación). La lógica de preguntas y el
// orden son funciones puras (se prueban en test/unit/paperTemplate.test.js); el dibujo usa jsPDF.
(function(root){
    'use strict';

    var STORE_KEY = 'eduhoot-paper-options';
    var LETTERS = 'ABCDEFGH';
    // Mismas parejas forma+color que public/css/answers.css (triángulo, rombo, círculo, cuadrado).
    var SHAPE_COLORS = [[21, 128, 61], [194, 65, 12], [37, 99, 235], [225, 29, 72]];
    var DEFAULTS = { order: 'quiz', marking: 'letter', images: true, statement: true, optionText: true, header: true };
    var MARKINGS = ['letter', 'shape', 'color', 'blank'];

    // Textos que van dentro del PDF. Helvetica solo dibuja latín: bg y ar usan los textos en inglés.
    var PDF_TEXT = {
        es: { name: 'Nombre', date: 'Fecha', page: 'Página {p} de {n}', multiple: '(más de una respuesta)', answer: 'Respuesta', order: 'Orden', pairs: 'Parejas' },
        en: { name: 'Name', date: 'Date', page: 'Page {p} of {n}', multiple: '(more than one answer)', answer: 'Answer', order: 'Order', pairs: 'Pairs' },
        ca: { name: 'Nom', date: 'Data', page: 'Pàgina {p} de {n}', multiple: '(més d\'una resposta)', answer: 'Resposta', order: 'Ordre', pairs: 'Parelles' },
        de: { name: 'Name', date: 'Datum', page: 'Seite {p} von {n}', multiple: '(mehr als eine Antwort)', answer: 'Antwort', order: 'Reihenfolge', pairs: 'Paare' },
        it: { name: 'Nome', date: 'Data', page: 'Pagina {p} di {n}', multiple: '(più di una risposta)', answer: 'Risposta', order: 'Ordine', pairs: 'Coppie' },
        pt: { name: 'Nome', date: 'Data', page: 'Página {p} de {n}', multiple: '(mais de uma resposta)', answer: 'Resposta', order: 'Ordem', pairs: 'Pares' },
        fr: { name: 'Nom', date: 'Date', page: 'Page {p} sur {n}', multiple: '(plusieurs réponses)', answer: 'Réponse', order: 'Ordre', pairs: 'Paires' }
    };

    function pdfText(lang){
        var key = String(lang || 'es').toLowerCase().slice(0, 2);
        if(key === 'va') key = 'ca';
        return PDF_TEXT[key] || PDF_TEXT.en;
    }

    function normalizeOptions(raw){
        var o = Object.assign({}, DEFAULTS, raw || {});
        o.order = o.order === 'random' ? 'random' : 'quiz';
        o.marking = MARKINGS.indexOf(o.marking) >= 0 ? o.marking : DEFAULTS.marking;
        ['images', 'statement', 'optionText', 'header'].forEach(function(k){ o[k] = !!o[k]; });
        // Con el papel en blanco no hay marcador: el texto de las opciones es lo único que se ve.
        if(o.marking === 'blank') o.optionText = true;
        // Sin enunciado ni opciones no quedaría nada que leer en las preguntas de texto.
        return o;
    }

    function loadOptions(){
        try{ return normalizeOptions(JSON.parse(root.localStorage.getItem(STORE_KEY) || '{}')); }
        catch(e){ return normalizeOptions({}); }
    }

    function saveOptions(opts){
        try{ root.localStorage.setItem(STORE_KEY, JSON.stringify(normalizeOptions(opts))); }catch(e){}
    }

    // Preguntas que entran en la plantilla: sin encuestas; en el orden del quiz o aleatorio.
    function selectQuestions(quiz, opts, rng){
        var list = (Array.isArray(quiz && quiz.questions) ? quiz.questions : []).filter(function(q){
            return q && String(q.type || 'quiz') !== 'poll';
        });
        if(opts.order === 'random'){
            var rand = rng || Math.random;
            for(var i = list.length - 1; i > 0; i--){
                var j = Math.floor(rand() * (i + 1));
                var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
            }
        }
        return list;
    }

    // Modelo de una pregunta: lo que se dibuja, sin depender de jsPDF.
    // kinds: choice (varias opciones), line (respuesta de una línea), order, matching.
    function buildQuestionModel(q, num, opts, helpers){
        var type = String(q.type || 'quiz');
        var h = helpers || {};
        var model = { num: num, text: opts.statement ? String(q.question || '').trim() : '', type: type, image: opts.images ? (q.image || '') : '', options: [], lines: [], kind: 'choice', multiple: type === 'multiple' };
        if(type === 'true-false'){
            var tf = h.tfLabels ? h.tfLabels(q) : ['', ''];
            model.options = [{ index: 0, label: 'A', text: String(tf[0] || '') }, { index: 1, label: 'B', text: String(tf[1] || '') }];
        }else if(type === 'short-answer' || type === 'numeric'){
            model.kind = 'line';
        }else if(type === 'order'){
            model.kind = 'order';
            model.lines = h.orderLines ? h.orderLines(q, false) : [];
            model.slots = (Array.isArray(q.items) ? q.items : []).filter(function(v){ return String(v === null || v === undefined ? '' : v).trim(); }).length;
        }else if(type === 'matching'){
            model.kind = 'matching';
            model.lines = h.matchingLines ? h.matchingLines(q, false) : [];
            model.slots = (Array.isArray(q.pairs) ? q.pairs : []).filter(function(p){ return p && String(p.left || '').trim() && String(p.right || '').trim(); }).length;
        }else{
            (Array.isArray(q.answers) ? q.answers : []).slice(0, 8).forEach(function(a, i){
                var text = String(a === null || a === undefined ? '' : a).trim();
                if(text) model.options.push({ index: i, label: LETTERS.charAt(i), text: text });
            });
        }
        return model;
    }

    function buildModels(quiz, opts, helpers, rng){
        return selectQuestions(quiz, opts, rng).map(function(q, i){ return buildQuestionModel(q, i + 1, opts, helpers); });
    }

    // ---- Dibujo (jsPDF) ----

    function drawMarker(doc, kind, optionIndex, label, x, y, size){
        var c = SHAPE_COLORS[optionIndex % 4];
        var cx = x + size / 2, cy = y + size / 2;
        doc.setLineWidth(0.9);
        if(kind === 'letter'){
            doc.setDrawColor(0, 0, 0);
            doc.circle(cx, cy, size / 2, 'S');
            doc.setTextColor(0, 0, 0);
            doc.setFontSize(Math.round(size * 0.62));
            doc.setFont('helvetica', 'bold');
            doc.text(label, cx, cy + size * 0.22, { align: 'center' });
            return;
        }
        doc.setFillColor(c[0], c[1], c[2]);
        doc.setDrawColor(c[0], c[1], c[2]);
        if(kind === 'shape'){
            var s = optionIndex % 4;
            if(s === 0) doc.triangle(cx, y, x + size, y + size, x, y + size, 'FD');
            else if(s === 1){
                // Rombo: un solo polígono cerrado (dos triángulos dejaban una costura).
                doc.lines([[size / 2, size / 2], [-size / 2, size / 2], [-size / 2, -size / 2]], cx, y, [1, 1], 'FD', true);
            }
            else if(s === 2) doc.circle(cx, cy, size / 2, 'FD');
            else doc.rect(x, y, size, size, 'FD');
        }else{ // color: cuadrado de color con la letra en blanco
            doc.rect(x, y, size, size, 'FD');
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(Math.round(size * 0.62));
            doc.setFont('helvetica', 'bold');
            doc.text(label, cx, cy + size * 0.22, { align: 'center' });
        }
        doc.setTextColor(0, 0, 0);
    }

    // Dibuja una pregunta empezando en y. Con dry=true solo calcula la altura (para decidir el salto de página).
    function drawQuestion(doc, m, opts, ctx, y, dry, image){
        var x = ctx.margin, width = ctx.width;
        var start = y;
        var fs = 12;
        var lh = 15;
        var text = (m.num + '.' + (m.text ? ' ' + m.text : ''));
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(fs);
        var qLines = doc.splitTextToSize(text, width);
        qLines.forEach(function(line){
            if(!dry) doc.text(line, x, y + fs);
            y += lh;
        });
        if(m.multiple){
            doc.setFont('helvetica', 'italic'); doc.setFontSize(9);
            if(!dry) doc.text(ctx.tx.multiple, x + 14, y + 8);
            y += 14;
        }
        y += 4;
        if(image){
            var scale = Math.min(width / image.width, 140 / image.height, 1);
            var dw = image.width * scale, dh = image.height * scale;
            if(!dry) doc.addImage(image.dataUrl, image.format, x + 14, y, dw, dh);
            y += dh + 8;
        }
        var rowH = 20;
        var indent = 14;
        if(m.kind === 'choice'){
            m.options.forEach(function(opt){
                var show = opts.optionText ? opt.text : '';
                var optLines = show ? doc.splitTextToSize(show, width - indent - 30) : [''];
                var h = Math.max(rowH, optLines.length * 14 + 6);
                if(!dry){
                    if(opts.marking === 'blank'){
                        doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
                        doc.text(opt.label + ')', x + indent, y + 12);
                    }else{
                        drawMarker(doc, opts.marking, opt.index, opt.label, x + indent, y, 16);
                    }
                    if(show){
                        doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(0, 0, 0);
                        optLines.forEach(function(line, i){ doc.text(line, x + indent + 24, y + 12 + i * 14); });
                    }
                }
                y += h;
            });
        }else if(m.kind === 'line'){
            if(!dry){
                doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
                doc.text(ctx.tx.answer + ':', x + indent, y + 14);
                doc.setLineWidth(0.6); doc.setDrawColor(0, 0, 0);
                doc.line(x + indent + 62, y + 15, x + width, y + 15);
            }
            y += 26;
        }else{ // order | matching
            doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
            m.lines.forEach(function(line){
                var wrapped = doc.splitTextToSize(line, width - indent);
                wrapped.forEach(function(w){
                    if(!dry) doc.text(w, x + indent, y + 12);
                    y += 14;
                });
            });
            y += 4;
            var label = (m.kind === 'order' ? ctx.tx.order : ctx.tx.pairs) + ':';
            if(!dry){
                doc.setFontSize(10);
                doc.text(label, x + indent, y + 14);
                var bx = x + indent + 62;
                for(var i = 0; i < (m.slots || 0); i++){
                    var tag = m.kind === 'matching' ? String(i + 1) + ' >' : String(i + 1);
                    doc.setFontSize(8);
                    doc.text(tag, bx, y + 6);
                    doc.setLineWidth(0.6);
                    doc.rect(bx, y + 8, 26, 16);
                    bx += 40;
                }
            }
            y += 30;
        }
        return y + 14 - start;
    }

    async function renderTemplate(doc, quiz, models, opts, lang, loadImage){
        var tx = pdfText(lang);
        var pageW = doc.internal.pageSize.getWidth();
        var pageH = doc.internal.pageSize.getHeight();
        var margin = 40, top = 40, bottom = pageH - 50;
        var ctx = { margin: margin, width: pageW - margin * 2, tx: tx };
        var title = String(quiz.name || '').trim() || 'EduHoot quiz';
        var y = top;

        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.splitTextToSize(title, ctx.width).forEach(function(line){ doc.text(line, margin, y + 16); y += 20; });
        y += 4;
        if(opts.header){
            doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
            doc.text(tx.name + ':', margin, y + 14);
            doc.setLineWidth(0.6); doc.setDrawColor(0, 0, 0);
            doc.line(margin + 50, y + 15, margin + ctx.width * 0.66, y + 15);
            doc.text(tx.date + ':', margin + ctx.width * 0.7, y + 14);
            doc.line(margin + ctx.width * 0.7 + 36, y + 15, margin + ctx.width, y + 15);
            y += 34;
        }

        for(var i = 0; i < models.length; i++){
            var m = models[i];
            var image = null;
            if(m.image && typeof loadImage === 'function') image = await loadImage(m.image);
            var h = drawQuestion(doc, m, opts, ctx, y, true, image);
            if(y + h > bottom && y > top + 1){
                doc.addPage();
                y = top;
            }
            y += drawQuestion(doc, m, opts, ctx, y, false, image);
        }

        var pages = doc.getNumberOfPages();
        for(var p = 1; p <= pages; p++){
            doc.setPage(p);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(110, 110, 110);
            var foot = title.length > 50 ? title.slice(0, 49) + '…' : title;
            doc.text(foot, margin, pageH - 24);
            doc.text(tx.page.replace('{p}', String(p)).replace('{n}', String(pages)), pageW - margin, pageH - 24, { align: 'right' });
        }
        doc.setTextColor(0, 0, 0);
        return pages;
    }

    async function generate(id, rawOptions, lang){
        var opts = normalizeOptions(rawOptions);
        var JsPdfCtor = typeof getJsPdf === 'function' ? getJsPdf() : null;
        if(!JsPdfCtor){ alert(t('pdfMissingLib')); return false; }
        try{
            var res = await fetch('/api/quizzes/' + id, { credentials: 'include' });
            if(!res.ok){ alert(t('pdfDownloadError')); return false; }
            var quiz = await res.json();
            var helpers = { tfLabels: getTfLabelsForPdf, orderLines: orderExportLines, matchingLines: matchingExportLines };
            var models = buildModels(quiz, opts, helpers);
            var doc = new JsPdfCtor({ unit: 'pt', format: 'a4' });
            await renderTemplate(doc, quiz, models, opts, lang, opts.images ? loadImageForPdf : null);
            doc.save(sanitizeFilename(String(quiz.name || '').trim() || 'quiz', 'quiz') + '_plantilla.pdf');
            return true;
        }catch(err){
            alert(t('pdfDownloadError'));
            return false;
        }
    }

    var api = {
        DEFAULTS: DEFAULTS, MARKINGS: MARKINGS, SHAPE_COLORS: SHAPE_COLORS,
        normalizeOptions: normalizeOptions, loadOptions: loadOptions, saveOptions: saveOptions,
        selectQuestions: selectQuestions, buildQuestionModel: buildQuestionModel, buildModels: buildModels,
        drawQuestion: drawQuestion, renderTemplate: renderTemplate, generate: generate, pdfText: pdfText
    };
    if(typeof module !== 'undefined' && module.exports) module.exports = api;
    root.EduhootPaper = api;
})(typeof window !== 'undefined' ? window : globalThis);
