var socket = io();

socket.on('connect', function(){
    socket.emit('requestDbNames');//Get database names to display to user
});

socket.on('gameNamesData', function(data){
    fetchWithFilters(true);
    fetchTags();
});

// Filtros de la biblioteca; reactivos porque la plantilla de Vue los usa.
var currentFilters = Vue.reactive({
    tags: [],
    mineOnly: false,
    search: EduhootCatalog.readFilter('biblioteca').text,
    tagMode: 'all'
});
// «Recordar filtro»: si está marcada, el texto de la búsqueda se guarda en la sesión.
Vue.watch(function(){ return [libState.rememberFilter, currentFilters.search]; }, function(){
    EduhootCatalog.writeFilter('biblioteca', libState.rememberFilter, currentFilters.search);
});
var TAG_SUGGESTIONS_LIMIT = 12;
var PENDING_ACCOUNT_SAVE_KEY = 'eduhoot-pending-account-save';

readFiltersFromUrl();

function setLang(newLang){
    lang = newLang;
    EduhootLang.persist(lang);
    // El idioma del generador IA sigue al de la interfaz mientras la persona no lo haya elegido a mano.
    if(!iaState.idiomaTouched) iaState.idioma = iaLangValue(lang);
    applyStaticTranslations();
    libState.lang += 1;
    socket.emit('requestDbNames');
}

// --- Auth ---
// L'accés és el xip de compte d'EduTicTac (Commons); el pont de sessió està
// en session-bridge.js i es configura en create-auth.js.
var authState = Vue.reactive({ user: null, checked: false });

// Cómo se comparte un cuestionario nuevo (issue #39): con sesión, la elección guardada en el perfil (la primera vez,
// un modal la explica y la pide); sin sesión se queda privado, porque un quiz público anónimo ya no se puede editar.
var sharingState = Vue.reactive({ choice: null, loaded: false });
function refreshSharing(){
    if(!(authState && authState.user)){ sharingState.choice = null; sharingState.loaded = false; return; }
    EduhootSharing.load().then(function(choice){ sharingState.choice = choice; sharingState.loaded = true; });
}
async function currentSharing(){
    if(!(authState && authState.user)) return { visibility: 'private', allowClone: false };
    var choice = await EduhootSharing.ensure();
    sharingState.choice = choice; sharingState.loaded = true;
    return choice;
}
async function appendDefaultSharing(formData){
    var choice = await currentSharing();
    formData.append('visibility', choice.visibility);
    formData.append('allowClone', choice.allowClone ? 'true' : 'false');
}
function changeSharing(){
    return EduhootSharing.open(sharingState.choice).then(function(choice){
        if(choice){ sharingState.choice = choice; sharingState.loaded = true; }
        return choice;
    });
}
Vue.watch(function(){ return authState.user; }, refreshSharing);

var openAccountBtn = document.getElementById('open-account');
if(openAccountBtn) openAccountBtn.addEventListener('click', openAuthModal);

document.addEventListener('keydown', function(e){
    if(e.key === 'Escape' && accountState.modalOpen){
        closeAuthModal();
    }
});

// Tareas de administración que solo informan del resultado.
async function runAdminJob(job, url, workingKey, onOk, errorKey){
    job.text = t(workingKey);
    job.busy = true;
    try{
        var res = await fetch(url, { method: 'POST', credentials: 'include' });
        var data = await res.json();
        if(!res.ok) throw new Error(data.error || '');
        job.text = onOk(data);
    }catch(e){
        job.text = t(errorKey) + (e.message ? ' ' + e.message : '');
    }finally{
        job.busy = false;
    }
}

// App de Vue de la zona de cuenta (#account-tpl): aviso de entrada, mensaje
// de sesión y modal de preferencias con las herramientas de administración.
var accountApp = {
    template: '#account-tpl',
    data: function(){
        return { acc: accountState, auth: authState, lib: libState, sharing: sharingState };
    },
    computed: {
        // Cómo se crean los cuestionarios nuevos (issue #39), en «Preferencias».
        sharingSummary: function(){ this.lib.lang; return EduhootSharing.summary(this.sharing.choice); },
        sharingClass: function(){ return this.sharing.choice ? 'sharing-' + this.sharing.choice.visibility : ''; },
        sharingTitle: function(){ this.lib.lang; return EduhootSharing.t('prefTitle'); },
        sharingChangeLabel: function(){ this.lib.lang; return EduhootSharing.t('change'); },
        isAdmin: function(){
            return !!(this.auth.user && this.auth.user.role === 'admin');
        },
        statusText: function(){
            var user = this.auth.user;
            if(!user) return this.t('authStatus');
            return user.email + (user.nickname ? ' · ' + user.nickname : '') + ' (' + user.role + ')';
        }
    },
    watch: {
        isAdmin: { immediate: true, handler: function(value){ if(value) this.loadReportTtl(); } }
    },
    methods: {
        changeSharing: function(){ return changeSharing(); },
        t: function(key){
            this.lib.lang;
            return t(key);
        },
        loadReportTtl: function(){
            var rt = this.acc.reportTtl;
            fetch('/api/admin/settings/reports', { credentials: 'include' })
                .then(function(res){ return res.ok ? res.json() : null; })
                .then(function(body){
                    var d = body && body.data;
                    if(!d) return;
                    rt.hours = d.reportTtlHours; rt.min = d.min; rt.max = d.max;
                })
                .catch(function(){});
        },
        saveReportTtl: function(){
            var rt = this.acc.reportTtl;
            rt.status = '';
            fetch('/api/admin/settings/reports', {
                method: 'POST', credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ reportTtlHours: Number(rt.hours) })
            })
                .then(function(res){ return res.json().then(function(b){ return { ok: res.ok, body: b }; }); })
                .then(function(r){
                    if(r.ok && r.body && r.body.data){ rt.hours = r.body.data.reportTtlHours; rt.status = t('adminReportsSaved'); }
                    else rt.status = (r.body && r.body.error) || t('adminReportsError');
                })
                .catch(function(){ rt.status = t('adminReportsError'); });
        },
        openAccountMenu: function(){ openCentralAccountMenu(); },
        close: function(){ closeAuthModal(); },
        saveNickname: function(){ saveNickname(); },
        exportAll: function(){ exportAllQuizzesAsAdmin(); },
        importAll: function(){ importAllQuizzesAsAdmin(this.$refs.adminImportFile); },
        mirrorKahoot: function(){
            runAdminJob(this.acc.jobs.kahoot, '/api/admin/mirror-kahoot-images', 'mirrorKahootWorking',
                function(){ return t('mirrorKahootOk'); }, 'mirrorKahootError');
        },
        mirrorExternal: function(){
            runAdminJob(this.acc.jobs.external, '/api/admin/mirror-external-images', 'mirrorExternalWorking',
                function(){ return t('mirrorExternalOk'); }, 'mirrorExternalError');
        },
        importPublic: function(){
            runAdminJob(this.acc.jobs.importPublic, '/api/admin/import-public-activities', 'importPublicWorking', function(data){
                socket.emit('requestDbNames');
                return t('importPublicOk') + ': ' + data.imported + ' / ' + data.total + ' (' + data.skipped + ' ' + t('importPublicSkipped') + ')';
            }, 'importPublicError');
        }
    }
};
Vue.createApp(accountApp).mount('#account-app');

// Tornada d'Authentik (?authentik=…)
var authentikResult = sessionBridge.handleReturnParam();
if(authentikResult && authentikResult !== 'ok'){
    accountState.authMessage = t('loginError');
}
fetchMe().then(syncCentralSession);
fetchTags();

fetch('/api/auth/authentik/config', { credentials: 'include' })
    .then(function(res){ return res.ok ? res.json() : { enabled: false }; })
    .then(function(cfg){
        accountState.authentikEnabled = !!cfg.enabled;
        updateAuthUI();
        syncCentralSession();
    })
    .catch(function(){});

fetch('/api/admin/import-public-activities/config', { credentials: 'include' })
    .then(function(res){ return res.ok ? res.json() : { enabled: false }; })
    .then(function(cfg){
        accountState.importPublicEnabled = !!cfg.enabled;
    })
    .catch(function(){});


var langSelector = document.getElementById('lang-select');
if(langSelector){
    langSelector.value = lang;
    langSelector.addEventListener('change', function(){
        setLang(langSelector.value);
    });
}
applyStaticTranslations();

function reconnectSocket(){
    try{
        socket.disconnect();
        socket.connect();
    }catch(e){}
}

Vue.createApp(libraryApp).mount('#library-app');

// --- Generador IA e importaciones (Subfase B, bloque 2) ---
// Estado de las importaciones (CSV y Kahoot); el del generador IA es iaState.
var importState = Vue.reactive({
    csvName: '',
    csvStatus: { text: '', playId: null },
    kahootUrl: '',
    kahootVisibility: 'public',
    kahootVisibilityTouched: false,
    kahootBusy: false,
    kahootStatus: { text: '', playId: null, editId: null }
});

try{
    iaState.useDocs = localStorage.getItem('eduh_ia_use_docs') === '1';
    iaState.genSvg = localStorage.getItem('eduh_ia_gen_svg') === '1';
    // Por defecto se conservan las imágenes con URL; solo se desmarca si el usuario lo decide.
    iaState.keepUrls = localStorage.getItem('eduh_ia_keep_urls') !== '0';
}catch(e){}
applyIaDocsMode();

// Normaliza el CSV del cuadro y avisa de las imágenes con URL externa (conservadas o quitadas según la casilla).
// Si se han quitado, el cuadro no se reescribe: así, al marcar la casilla de nuevo, las URL siguen ahí.
function cleanIaCsv(){
    var res = sanitizeIaCsvDetailed(iaState.csv, { keepUrls: iaState.keepUrls });
    if(res.csv && res.removed === 0) iaState.csv = res.csv;
    iaState.imageNotice = res.external
        ? t(iaState.keepUrls ? 'iaImageUrlsKept' : 'iaImageUrlsRemoved').replace('{n}', String(res.external))
        : '';
    return res.csv;
}

// Faltan el nombre o las etiquetas (nivel o tema) para subir el quiz del cuadro de IA.
function iaMissingNameOrTags(){
    if(!iaState.name.trim()) return true;
    return buildIaTags({ topicOnly: true }).length === 0;
}

var toolsApp = {
    template: '#tools-tpl',
    data: function(){
        return { ia: iaState, imp: importState, auth: authState, lib: libState, sharing: sharingState, iaLangs: iaLangOptions(), iaTypes: IA_TYPES };
    },
    computed: {
        // Aviso de cómo se creará el cuestionario (issue #39): la elección guardada o, si no hay, la recomendada.
        sharingNotice: function(){ this.lib.lang; return EduhootSharing.notice(this.sharing.choice || EduhootSharing.DEFAULT); },
        // Color de l'avís segons la tria: verd (públic), taronja (per enllaç), roig (privat).
        sharingClass: function(){ return 'sharing-' + (this.sharing.choice || EduhootSharing.DEFAULT).visibility; },
        sharingChangeLabel: function(){ this.lib.lang; return EduhootSharing.t('change'); }
    },
    methods: {
        changeSharing: function(){ return changeSharing(); },
        t: function(key){
            this.lib.lang;
            return t(key);
        },
        startGame: function(id){ startGame(id); },
        editQuiz: function(id){ window.location.href = '/create/quiz-creator/?id=' + id; },
        // Generador IA
        onIdioma: function(){
            this.ia.idiomaTouched = true;
            if(this.ia.idioma !== 'otro') this.ia.idiomaCustom = '';
        },
        // «Indicar cantidad según tipo»: al activarla, si aún no hay cantidades, se reparte el total entre los tipos marcados.
        onPerType: function(){
            if(this.ia.perType){
                if(!this.ia.countsTouched || iaCountsTotal() < 1) iaDistributeCounts();
                else iaSyncTotal();
            }
            this.ia.stepError = '';
        },
        onTypeToggle: function(){
            if(!this.ia.perType) return;
            if(!this.ia.countsTouched) iaDistributeCounts();
            else iaSyncTotal();
        },
        onCountInput: function(){
            this.ia.countsTouched = true;
            iaSyncTotal();
        },
        onUseDocs: function(){
            try{ localStorage.setItem('eduh_ia_use_docs', this.ia.useDocs ? '1' : '0'); }catch(e){}
            applyIaDocsMode();
        },
        onKeepUrls: function(){
            try{ localStorage.setItem('eduh_ia_keep_urls', this.ia.keepUrls ? '1' : '0'); }catch(e){}
            this.ia.imageNotice = '';
        },
        onGenSvg: function(){
            try{ localStorage.setItem('eduh_ia_gen_svg', this.ia.genSvg ? '1' : '0'); }catch(e){}
        },
        // Disposición del generador: se recuerda en el navegador y, con sesión, en la cuenta.
        setLayout: function(v){
            if(IA_LAYOUTS.indexOf(v) === -1) return;
            this.ia.layout = v;
            this.ia.stepError = '';
            try{ localStorage.setItem(IA_LAYOUT_KEY, v); }catch(e){}
            if(this.auth.user) saveUserIaLayout(v);
            this.maybeShowHelp('ia');
        },
        // Ayuda de la sección (modal): se muestra sola la primera vez (en el generador, por cada vista) y desde el icono «?».
        helpKey: function(section){
            return section === 'ia' ? 'ia-' + this.ia.layout : 'import';
        },
        showHelp: function(section){
            var key = this.helpKey(section);
            var names = { 'ia-wizard': 'helpIaWizard', 'ia-full': 'helpIaFull', 'import': 'helpImport' };
            var title = section === 'ia'
                ? t('helpIaTitle') + ' · ' + t({ wizard: 'iaLayoutWizard', full: 'iaLayoutFull' }[this.ia.layout])
                : t('helpImportTitle');
            return EduhootDialog.alert('', {
                title: title,
                items: t(names[key]).split('|'),
                ordered: true,
                checkbox: t('helpNever'),
                okLabel: t('helpClose')
            }).then(function(never){
                if(never){ try{ localStorage.setItem('eduhoot-help-off-' + key, '1'); }catch(e){} }
            });
        },
        maybeShowHelp: function(section){
            var off = false;
            try{ off = localStorage.getItem('eduhoot-help-off-' + this.helpKey(section)) === '1'; }catch(e){}
            if(!off) this.showHelp(section);
        },
        onHelpToggle: function(ev, section){
            if(ev.target.open) this.maybeShowHelp(section);
        },
        goStep: function(n){
            if(n < 1 || n > 3) return;
            this.ia.stepError = '';
            this.ia.step = n;
        },
        generatePrompt: function(){
            var ia = this.ia;
            // En el asistente, nombre y nivel o tema son obligatorios para avanzar (como al subir el quiz).
            if(ia.layout === 'wizard' && iaMissingNameOrTags()){
                var missingName = !ia.name.trim();
                ia.stepError = t(missingName ? 'iaNeedName' : 'iaNeedTag');
                var field = document.getElementById(missingName ? 'ia-name' : 'ia-nivel');
                if(field) field.focus();
                return;
            }
            if(ia.perType && iaCountsTotal() < 1){
                ia.stepError = t('iaNeedCounts');
                return;
            }
            ia.stepError = '';
            var porTipo = ia.perType ? getIaCountsByType() : null;
            this.ia.prompt = buildPrompt({
                nombre: ia.name.trim(),
                nivel: ia.nivel.trim(),
                tema: ia.tema.trim(),
                idioma: ia.idioma,
                idiomaCustom: ia.idiomaCustom.trim(),
                num: parseInt(ia.num, 10) || 10,
                extra: ia.extra.trim(),
                tipos: porTipo ? iaActiveTypeKeys().map(function(k){ return IA_TYPES.filter(function(x){ return x.key === k; })[0].code; }).filter(function(c){ return porTipo[c]; }) : getSelectedIaTypes(),
                porTipo: porTipo,
                useDocs: ia.useDocs,
                genSvg: ia.genSvg
            });
            if(ia.layout === 'wizard') ia.step = 2;
        },
        copyPrompt: function(){
            if(!this.ia.prompt.trim()) return;
            navigator.clipboard.writeText(this.ia.prompt).catch(function(){});
        },
        preview: function(){
            var raw = this.ia.csv;
            var cleaned = cleanIaCsv();
            renderIaPreview(cleaned || raw);
        },
        openCsv: function(){
            this.$refs.iaCsvFile.click();
        },
        onCsvFile: function(e){
            var file = e.target.files && e.target.files[0];
            if(!file) return;
            var reader = new FileReader();
            reader.onload = function(ev){
                iaState.csv = String(ev.target.result || '');
                iaState.preview.visible = false;
                iaState.imageNotice = '';
            };
            reader.readAsText(file, 'UTF-8');
            e.target.value = '';
        },
        downloadCsv: function(){
            var raw = this.ia.csv;
            var cleaned = cleanIaCsv();
            var normalized = normalizeCsvForDownload(cleaned || raw);
            if(!normalized){
                alert(t('alertNothingToSave'));
                return;
            }
            var blob = new Blob(['﻿' + normalized], { type: 'text/csv;charset=utf-8;' });
            var url = window.URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = 'quiz.csv';
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        },
        goLibrary: function(){
            var el = document.getElementById('library');
            if(el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        },
        editIaQuiz: function(){
            if(!this.ia.lastUploadedId) return;
            window.location.href = 'quiz-creator/?id=' + encodeURIComponent(this.ia.lastUploadedId);
        },
        uploadIa: async function(){
            var ia = this.ia;
            var csvText = ia.csv.trim();
            var cleaned = cleanIaCsv();
            if(cleaned) csvText = cleaned.trim();
            var quizName = ia.name.trim();
            if(!csvText){
                ia.status = { text: t('selectCsv'), playId: null };
                return;
            }
            if(iaMissingNameOrTags()){
                ia.status = { text: t('iaNeedNameTags'), playId: null };
                return;
            }
            ia.status = { text: t('importing'), playId: null };
            ia.lastUploadedId = null;
            try{
                // El nombre del fichero es el del quiz: el servidor lo usaría como nombre si faltara el campo.
                var fileBase = normalizeTagSlug(quizName) || 'quiz';
                var file = new File([new Blob([csvText], { type: 'text/csv' })], fileBase + '.csv', { type: 'text/csv' });
                var formData = new FormData();
                formData.append('file', file);
                if(quizName) formData.append('name', quizName);
                formData.append('ownerToken', getAnonOwnerToken());
                await appendDefaultSharing(formData);
                buildIaTags().forEach(function(tag){ formData.append('tags', tag); });
                var response = await fetch('/api/upload-csv', { method: 'POST', body: formData });
                var result = await response.json();
                if(!response.ok){
                    ia.status = { text: result.error || t('uploadCsvError'), playId: null };
                    return;
                }
                ia.status = { text: t('importSuccess') + ': ' + result.name + ' (' + result.count + ')', playId: result.id || null };
                if(result.id){
                    ia.lastUploadedId = result.id;
                    rememberClaimableQuizId(result.id);
                }
                currentFilters.tags = [];
                socket.emit('requestDbNames');
                fetchWithFilters();
            }catch(err){
                ia.status = { text: t('uploadCsvError'), playId: null };
            }
        },
        // Importar CSV
        uploadCsv: async function(){
            var imp = this.imp;
            var fileInput = this.$refs.csvFile;
            if(!fileInput.files || fileInput.files.length === 0){
                imp.csvStatus = { text: t('selectImportFile'), playId: null };
                return;
            }
            var formData = new FormData();
            formData.append('file', fileInput.files[0]);
            if(imp.csvName && imp.csvName.trim()){
                formData.append('name', imp.csvName.trim());
            }
            formData.append('ownerToken', getAnonOwnerToken());
            await appendDefaultSharing(formData);
            imp.csvStatus = { text: t('uploadCsv'), playId: null };
            try{
                var response = await fetch('/api/upload-csv', { method: 'POST', body: formData });
                var result = await response.json();
                if(!response.ok){
                    imp.csvStatus = { text: result.error || t('uploadCsvError'), playId: null };
                    return;
                }
                // Preguntas que el XML de Moodle trae y no se importan: el docente debe verlas.
                var skippedList = Array.isArray(result.skipped) ? result.skipped : [];
                var skippedText = skippedList.length
                    ? ' · Omitidas (' + skippedList.length + '): ' + skippedList.map(function(s){ return '«' + s.name + '» (' + s.reason + ')'; }).join('; ')
                    : '';
                imp.csvStatus = { text: t('importSuccess') + ': ' + result.name + ' (' + result.count + ')' + skippedText + ' ', playId: result.id };
                this.$refs.csvForm.reset();
                imp.csvName = '';
                rememberClaimableQuizId(result.id);
                socket.emit('requestDbNames');
                fetchWithFilters();
            }catch(err){
                imp.csvStatus = { text: t('uploadCsvError'), playId: null };
            }
        },
        // Importar Kahoot público
        importKahoot: async function(){
            var imp = this.imp;
            var raw = (imp.kahootUrl || '').trim();
            if(!raw) return;
            var token = getAnonOwnerToken();
            // Visibilidad: la del desplegable si se ha tocado; si no, la elección guardada (o el modal, la primera vez).
            var sharing = await currentSharing();
            var visibility = imp.kahootVisibilityTouched ? (imp.kahootVisibility || 'public') : sharing.visibility;
            imp.kahootVisibility = visibility;
            var payload = { visibility: visibility, allowClone: visibility !== 'private' && sharing.allowClone, ownerToken: token };
            if(/^https?:\/\//i.test(raw)) payload.url = raw;
            else payload.id = raw;
            imp.kahootBusy = true;
            imp.kahootStatus = { text: t('importing'), playId: null, editId: null };
            try{
                var headers = { 'Content-Type': 'application/json' };
                if(token) headers['X-Owner-Token'] = token;
                var res = await fetch('/api/import/kahoot', { method: 'POST', headers: headers, body: JSON.stringify(payload) });
                var body = {};
                try{ body = await res.json(); }catch(e){}
                if(!res.ok){
                    imp.kahootStatus = { text: body.error || t('importError'), playId: null, editId: null };
                    return;
                }
                imp.kahootStatus = { text: t('importSuccess') + ': ' + (body.name || '') + ' (' + body.count + ') ', playId: body.id, editId: body.id || null };
                if(body.id) rememberClaimableQuizId(body.id);
                socket.emit('requestDbNames');
            }catch(err){
                imp.kahootStatus = { text: t('importError'), playId: null, editId: null };
            }finally{
                imp.kahootBusy = false;
            }
        }
    }
};

Vue.createApp(toolsApp).mount('#tools-app');
