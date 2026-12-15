// Generador de quizzes con IA de /create/: prompt, limpieza y vista previa del CSV, extraído de create.js
// --- Generador IA ---
// Estado del generador IA y de las importaciones (Subfase B, bloque 2); la
// plantilla #tools-tpl lo lee directamente.
// Idiomas que ofrece el generador: los mismos que la interfaz. «value» es el nombre que viaja en el prompt y
// en las etiquetas (los cinco primeros ya existían); el nombre visible son las dos letras del selector de idioma.
var IA_LANGS = [
    { code: 'ca', value: 'Catalán' }, { code: 'va', value: 'Valencià' }, { code: 'es', value: 'Español' },
    { code: 'en', value: 'Inglés' }, { code: 'fr', value: 'Francés' }, { code: 'de', value: 'Alemán' },
    { code: 'it', value: 'Italiano' }, { code: 'pt', value: 'Portugués' }, { code: 'bg', value: 'Búlgaro' },
    { code: 'ar', value: 'Árabe (darija marroquí)' }
];
function iaLangValue(code){
    var found = IA_LANGS.filter(function(l){ return l.code === code; })[0];
    return found ? found.value : 'Español';
}
function iaLangOptions(){
    var names = {};
    ((window.EduhootLang && EduhootLang.LANGUAGES) || []).forEach(function(l){ names[l.code] = l.short; });
    return IA_LANGS.map(function(l){ return { value: l.value, label: names[l.code] || l.value }; });
}

// Tipos de pregunta del generador: clave interna, código del CSV y sufijo de los textos (iaType…, tipType…).
var IA_TYPES = [
    { key: 'quiz', code: 'quiz', label: 'Quiz' }, { key: 'multiple', code: 'multiple', label: 'Multiple' },
    { key: 'tf', code: 'true-false', label: 'Tf' }, { key: 'short', code: 'short-answer', label: 'Short' },
    { key: 'numeric', code: 'numeric', label: 'Numeric' }, { key: 'matching', code: 'matching', label: 'Matching' },
    { key: 'order', code: 'order', label: 'Order' }, { key: 'poll', code: 'poll', label: 'Poll' }
];
// Tipos marcados (si no hay ninguno, «quiz», como en el resto del generador).
function iaActiveTypeKeys(){
    var keys = IA_TYPES.filter(function(x){ return iaState.types[x.key]; }).map(function(x){ return x.key; });
    return keys.length ? keys : ['quiz'];
}
function iaCountsTotal(){
    return iaActiveTypeKeys().reduce(function(sum, k){ return sum + (parseInt(iaState.counts[k], 10) || 0); }, 0);
}
// Con la opción activa, el cuadro «Preguntas» muestra la suma.
function iaSyncTotal(){
    if(iaState.perType) iaState.num = iaCountsTotal();
}
// Reparto a partes iguales entre los tipos marcados (el resto, a los primeros).
function iaDistributeCounts(){
    var keys = iaActiveTypeKeys();
    var n = Math.max(1, parseInt(iaState.num, 10) || 10);
    IA_TYPES.forEach(function(x){ iaState.counts[x.key] = 0; });
    keys.forEach(function(k, i){ iaState.counts[k] = Math.floor(n / keys.length) + (i < n % keys.length ? 1 : 0); });
    iaSyncTotal();
}

var iaState = Vue.reactive({
    name: '', nivel: '', tema: '', idioma: iaLangValue(typeof lang !== 'undefined' ? lang : 'es'), idiomaTouched: false, idiomaCustom: '', num: 10, extra: '',
    types: { quiz: true, multiple: false, tf: false, short: false, numeric: false, matching: false, order: false, poll: false },
    // «Indicar cantidad según tipo»: preguntas de cada tipo; con la opción marcada, el total es la suma.
    perType: false,
    counts: { quiz: 0, multiple: 0, tf: 0, short: 0, numeric: 0, matching: 0, order: 0, poll: 0 },
    countsTouched: false,
    useDocs: false,
    genSvg: false,
    keepUrls: true,
    imageNotice: '',
    prompt: '',
    csv: '',
    preview: { visible: false, questions: [] },
    status: { text: '', playId: null },
    lastUploadedId: null,
    // Disposición del generador (NT26): 'wizard' (por defecto) o 'full' (Datos). Paso del asistente.
    layout: 'wizard',
    step: 1,
    tab: 'data',
    stepError: ''
});

var IA_LAYOUTS = ['wizard', 'full'];
var IA_LAYOUT_KEY = 'eduhoot-ia-layout';
function readIaLayout(){
    try{
        var v = localStorage.getItem(IA_LAYOUT_KEY);
        if(IA_LAYOUTS.indexOf(v) !== -1) return v;
    }catch(e){}
    return 'wizard';
}
iaState.layout = readIaLayout();

// Con sesión, la disposición elegida se guarda en la cuenta (como el tamaño de página de la biblioteca); errores en silencio.
function saveUserIaLayout(v){
    return fetch('/api/auth/preferences', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ iaLayout: v })
    }).catch(function(){});
}

function buildPrompt(params){
    var idioma = params.idioma === 'otro' && params.idiomaCustom ? params.idiomaCustom : params.idioma;
    var tipos = Array.isArray(params.tipos) && params.tipos.length ? params.tipos : ['quiz'];
    var useDocs = !!params.useDocs;
    var genSvg = !!params.genSvg;
    var tema = useDocs ? '' : (params.tema || '');
    var prompt = {
        objetivo: "Generar un cuestionario en CSV con separador ';' siguiendo el formato: tipo;pregunta;r1;r2;r3;r4;tiempo;correcta;imagen;video;texto;numero;tolerancia",
        nivel: params.nivel || '',
        tema: tema,
        idioma: idioma || 'Español',
        numero_preguntas: params.num,
        tipos: tipos,
        usar_documentos: useDocs,
        generar_imagenes_svg: genSvg,
        instrucciones: params.extra || '',
        notas: [
            "Usa el punto y coma ';' como separador.",
            "Cada fila debe contener exactamente las 13 columnas de la cabecera, incluidos los campos vacíos. No omitas separadores: 'imagen', 'video' y 'texto' son columnas distintas.",
            "Si algún campo contiene ';' o comillas o saltos de línea, envuélvelo en comillas dobles y escapa comillas internas como \"\" (CSV estándar).",
            "Columna 'tipo': usa uno de: quiz | multiple | true-false | short-answer | numeric | matching | order | poll.",
            "Tipos quiz/multiple/true-false: usa r1..r4 y 'correcta' (quiz/tf: índice; multiple: lista 1,3).",
            "Tipo short-answer: deja r1..r4 vacío y pon respuestas válidas en 'texto' separadas por '|' (ej: madrid|barcelona).",
            "Tipo numeric: deja r1..r4 vacío y pon la respuesta en 'numero' (acepta coma decimal) y la tolerancia en 'tolerancia' (0 si exacta).",
            "Tipo matching (correspondencia): deja r1..r4 y 'correcta' vacíos y pon en 'texto' entre 3 y 8 parejas con la forma izquierda->derecha separadas por '|' (ej: España->Madrid|Francia->París|Italia->Roma). La parte derecha no puede repetirse.",
            "Tipo order (ordenación): deja r1..r4 y 'correcta' vacíos y pon en 'texto' entre 2 y 8 elementos en su ORDEN CORRECTO separados por '|' (ej: Larva|Pupa|Mariposa); la aplicación los mezclará. Deja 'numero' y 'tolerancia' vacíos. Si un elemento contiene '|' escríbelo como '\\|'.",
            "Tipo poll (encuesta): usa r1..r4 con las opciones (mínimo 2) y deja 'correcta' vacío: no hay respuesta correcta.",
            "Si 'usar_documentos' es true, genera las preguntas SOLO a partir de los documentos adjuntos en la IA (no inventes contenido fuera de ellos).",
            "Imágenes: PROHIBIDO usar URLs externas (http/https) y PROHIBIDO Wikimedia. Si no puedes generar una imagen embebida, deja 'imagen' vacío.",
            (genSvg
                ? "Columna 'imagen': genera SVG como data URL con el SVG URL-encoded una sola vez ('#' se convierte en '%23', nunca en '%2523'). Ejemplo: \"data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2010%2010%22%3E%3Crect%20width%3D%2210%22%20height%3D%2210%22%20fill%3D%22%23ff0000%22%2F%3E%3C%2Fsvg%3E\". Si contiene ';', pon el campo entrecomillado."
                : "Columna 'imagen': déjala VACÍA (no uses URLs externas)."),
            "Columna 'video': URLs de vídeo (YouTube/Vimeo/MP4). Si hay vídeo, deja 'imagen' vacía.",
            "Tiempo: en segons (ex: 20)."
        ]
    };
    if(params.porTipo){
        prompt.preguntas_por_tipo = params.porTipo;
        prompt.numero_preguntas = Object.keys(params.porTipo).reduce(function(sum, k){ return sum + params.porTipo[k]; }, 0);
        prompt.notas.push("Genera EXACTAMENTE la cantidad de preguntas de cada tipo que indica 'preguntas_por_tipo' (clave = valor de la columna 'tipo'), sumando 'numero_preguntas' en total. No generes tipos que no aparezcan en esa lista.");
    }
    if(idioma === 'Árabe (darija marroquí)'){
        prompt.notas.push("Idioma: escribe TODO el cuestionario en árabe dialectal marroquí (darija) con escritura árabe, no en árabe estándar moderno ni en caracteres latinos. La columna 'tipo' y los valores de 'correcta', 'tiempo', 'numero' y 'tolerancia' se escriben igual que en el resto de idiomas (cifras y palabras clave sin traducir).");
    }
    if(idioma === 'Valencià'){
        prompt.notas.push("Idioma: escribe TODO el cuestionario en valenciano normativo (normativa de l'AVL), no en catalán general: usa «este/esta/estos», «eixir» («ixen»), «servir» («servix»), «aquell», «huitanta», «fer-ho», «tu/vosté» como corresponda, y evita formas como «aquest», «surten», «serveix», «teva».");
    }
    return JSON.stringify(prompt, null, 2);
}

function getSelectedIaTypes(){
    var selected = [];
    if(iaState.types.quiz) selected.push('quiz');
    if(iaState.types.multiple) selected.push('multiple');
    if(iaState.types.tf) selected.push('true-false');
    if(iaState.types.short) selected.push('short-answer');
    if(iaState.types.numeric) selected.push('numeric');
    if(iaState.types.matching) selected.push('matching');
    if(iaState.types.order) selected.push('order');
    if(iaState.types.poll) selected.push('poll');
    if(!selected.length) selected.push('quiz');
    return selected;
}

function buildIaTags(opts){
    var topicOnly = !!(opts && opts.topicOnly);
    // Objetivo: pocas tags útiles (sin ruido tipo "generado-ia" o prefijos "ia-").
    // Priorizamos: tema(s), nivel(es), idioma, y si usa documentos.
    var tags = [];
    var seen = new Set();

    function addTag(text){
        var clean = normalizeTagSlug(text);
        if(!clean) return;
        // filtros anti-ruido
        if(clean === 'generado-ia') return;
        if(clean.indexOf('ia-') === 0) return;
        if(clean.indexOf('ai-') === 0) return;
        if(seen.has(clean)) return;
        seen.add(clean);
        tags.push(clean);
    }

    function addFromList(text){
        (text || '').split(/[,;]+/).forEach(function(part){
            addTag(part);
        });
    }

    function addSingleFromList(text){
        // Para campos como "nivel educativo": nos interesa solo 1 etiqueta.
        var raw = (text || '').toString();
        var parts = raw.split(/[,;|]+/);
        for(var i=0;i<parts.length;i++){
            var p = (parts[i] || '').toString().trim();
            if(p){
                addTag(p);
                return;
            }
        }
    }

    var temaVal = iaState.tema;
    var nivelVal = iaState.nivel;
    // Nivel: solo una etiqueta (la primera si hay varias)
    addSingleFromList(nivelVal);
    // Tema: puede aportar 1-2 tags útiles
    addFromList(temaVal);

    if(!topicOnly){
        addTag(iaState.idioma === 'otro' ? iaState.idiomaCustom : iaState.idioma);

        if(iaState.useDocs){
            addTag('con-documentos');
        }
    }

    // límite: suficientemente informativas sin volverse repetitivas
    return tags.slice(0, 4);
}

// Con «Usar documentos» el tema sale de los documentos: se vacía el campo.
function applyIaDocsMode(){
    if(iaState.useDocs) iaState.tema = '';
}

function normalizeCsvForDownload(csvText){
    var text = (csvText || '').trim();
    if(!text) return '';
    var header = 'Tipo;Pregunta;R1;R2;R3;R4;Tiempo;Correcta;URL Imagen;Video;Texto;Numero;Tolerancia';
    if(!text.toLowerCase().includes('tipo;pregunta')){
        text = header + '\n' + text;
    }
    return text;
}

function escapeCsvField(value){
    var s = (value === undefined || value === null) ? '' : String(value);
    if(/[";\r\n]/.test(s)){
        return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
}

// Imagen con URL externa: http(s) o Wikimedia sin protocolo.
function isExternalImageUrl(value){
    var img = (value || '').toString().trim();
    return /^https?:\/\//i.test(img) || /upload\.wikimedia\.org/i.test(img);
}

// Normaliza el CSV del cuadro (13 columnas, comillas) y cuenta las imágenes con URL externa.
// Con keepUrls las deja; sin ello las vacía. Devuelve { csv, external, removed }.
function sanitizeIaCsvDetailed(csvText, opts){
    var keepUrls = !opts || opts.keepUrls !== false;
    var raw = (csvText || '').trim();
    var result = { csv: '', external: 0, removed: 0 };
    if(!raw) return result;

    var linesRaw = raw.split(/\r?\n/);
    var headerIndex = -1;
    for(var i=0;i<linesRaw.length;i++){
        if((linesRaw[i] || '').toLowerCase().includes('tipo;pregunta')){ headerIndex = i; break; }
    }

    var outLines = [];
    if(headerIndex !== -1){
        for(var h=0;h<=headerIndex;h++) outLines.push(linesRaw[h]);
    }

    var start = headerIndex !== -1 ? headerIndex + 1 : 0;
    for(var li=start; li<linesRaw.length; li++){
        var line = (linesRaw[li] || '').trim();
        if(!line) continue;
        var fields = splitSemicolons(line);
        if(!fields || fields.length < 8){
            outLines.push(linesRaw[li]);
            continue;
        }
        while(fields.length < 13) fields.push('');

        // Con más de 13 columnas el exceso es un «;» dentro de la imagen sin comillas (URL o data:): se une.
        var extra = fields.length - 13;
        var img = fields.slice(8, 9 + extra).join(';').trim();
        if(isExternalImageUrl(img)){
            result.external += 1;
            if(!keepUrls){
                fields.splice(8, 1 + extra, '');
                result.removed += 1;
            }
        }

        outLines.push(fields.map(escapeCsvField).join(';'));
    }

    result.csv = outLines.join('\n');
    return result;
}

function sanitizeIaCsv(csvText, opts){
    return sanitizeIaCsvDetailed(csvText, opts).csv;
}

function splitSemicolons(line){
    var parts = [];
    var current = '';
    var inQuotes = false;
    for(var i=0;i<line.length;i++){
        var ch = line[i];
        if(ch === '"'){
            if(inQuotes && line[i+1] === '"'){
                current += '"';
                i += 1;
                continue;
            }
            inQuotes = !inQuotes;
            continue;
        }
        if(ch === ';' && !inQuotes){
            parts.push(current);
            current = '';
        }else{
            current += ch;
        }
    }
    parts.push(current);
    return parts.map(function(field){
        return (field || '').toString().trim();
    });
}

function parseCsvLines(csvText){
    var text = (csvText || '').trim();
    if(!text) return [];
    var linesRaw = text.split(/\r?\n/);
    var headerIndex = -1;
    for(var i=0;i<linesRaw.length;i++){
        if((linesRaw[i] || '').toLowerCase().includes('tipo;pregunta')){ headerIndex = i; break; }
    }
    var lines = headerIndex !== -1 ? linesRaw.slice(headerIndex + 1) : linesRaw;
    var out = [];
    lines.forEach(function(line){
        var l = (line || '').trim();
        if(!l) return;
        var fields = splitSemicolons(l);
        if(!fields || fields.length < 8) return;
        out.push({
            tipo: fields[0],
            pregunta: fields[1],
            respuestas: fields.slice(2, 6).concat(['','','','']).slice(0,4),
            tiempo: fields[6],
            correcta: fields[7],
            imagen: fields[8] || '',
            video: fields[9] || '',
            texto: fields[10] || '',
            numero: fields[11] || '',
            tolerancia: fields[12] || ''
        });
    });
    return out;
}

// Elementos de «order» separados por «|» (\| y \\ escapados), como en server/services/orderQuestion.js.
function splitOrderItems(text){
    var str = String(text || ''), parts = [], cur = '';
    for(var i = 0; i < str.length; i++){
        var ch = str[i];
        if(ch === '\\' && (str[i + 1] === '|' || str[i + 1] === '\\')){ cur += str[i + 1]; i++; }
        else if(ch === '|'){ parts.push(cur); cur = ''; }
        else cur += ch;
    }
    parts.push(cur);
    return parts.map(function(v){ return v.trim(); }).filter(Boolean);
}

// Vista previa: cada pregunta con sus respuestas y cuáles son correctas.
function renderIaPreview(csvText){
    var questions = parseCsvLines(csvText).map(function(q, idx){
        var qType = (q.tipo || '').toString().toLowerCase().trim();
        var answers = [];

        function splitAccepted(raw){
            var s = (raw || '').toString().trim();
            if(!s) return [];
            var out = [];
            s.split(/[|\n]+/g).forEach(function(p){
                p.split(',').forEach(function(pp){
                    var clean = (pp || '').toString().trim();
                    if(clean) out.push(clean);
                });
            });
            return out;
        }

        if(qType === 'matching'){
            (q.texto || '').split(/[|\n]+/g).forEach(function(chunk){
                var i = chunk.indexOf('->');
                if(i === -1) return;
                var l = chunk.slice(0, i).trim(), r = chunk.slice(i + 2).trim();
                if(r) answers.push({ text: (l ? l + ' → ' : '') + r, correct: true });
            });
        }else if(qType === 'order'){
            splitOrderItems(q.texto).forEach(function(it, n){ answers.push({ text: (n + 1) + '. ' + it, correct: true }); });
        }else if(qType === 'poll'){
            q.respuestas.forEach(function(a){ if(a) answers.push({ text: a, correct: false }); });
        }else if(qType === 'short-answer' || qType === 'shortanswer'){
            var accepted = splitAccepted(q.texto || q.correcta);
            if(!accepted.length) accepted = [''];
            answers = accepted.map(function(a){ return { text: a, correct: true }; });
        }else if(qType === 'numeric' || qType === 'numerical'){
            var n = (q.numero || q.correcta || '').toString().trim();
            var tol = (q.tolerancia || '').toString().trim();
            answers = [{ text: (tol && tol !== '0') ? n + ' ± ' + tol : n, correct: true }];
        }else{
            var correctIdx = [];
            (q.correcta || '').split(',').forEach(function(n){
                var i = parseInt(String(n).trim(), 10);
                if(!isNaN(i)) correctIdx.push(i - 1);
            });
            q.respuestas.forEach(function(a, i){
                if(a) answers.push({ text: a, correct: correctIdx.indexOf(i) !== -1 });
            });
        }
        return { title: (idx + 1) + '. ' + (q.pregunta || ''), answers: answers };
    });
    iaState.preview = { visible: true, questions: questions };
}


// Cantidades por tipo para el prompt: { codigo: n } solo con los tipos marcados y n > 0.
function getIaCountsByType(){
    var out = {};
    var keys = iaActiveTypeKeys();
    IA_TYPES.forEach(function(x){
        var n = parseInt(iaState.counts[x.key], 10) || 0;
        if(keys.indexOf(x.key) !== -1 && n > 0) out[x.code] = n;
    });
    return out;
}
