// Pantalla de un cuestionario (W14): preguntas y respuestas en solo lectura, con las acciones disponibles.
// Se pensó como base de una futura edición en la misma pantalla.
var QV_TYPE_KEYS = {
    'quiz': 'iaTypeQuiz', 'multiple': 'iaTypeMultiple', 'true-false': 'iaTypeTf', 'short-answer': 'iaTypeShort',
    'numeric': 'iaTypeNumeric', 'matching': 'iaTypeMatching', 'order': 'iaTypeOrder', 'poll': 'iaTypePoll'
};

// Pregunta del quiz (API) a lo que se muestra: título, tipo, respuestas y cuáles son correctas.
// tfLang: idioma de las opciones de Verdadero/Falso (el del cuestionario o, si no tiene, el de la interfaz).
function quizQuestionToView(q, idx, tfLang){
    var type = String(q.type || 'quiz');
    var answers = [];
    if(type === 'matching'){
        (q.pairs || []).forEach(function(p){ answers.push({ text: (p.left ? p.left + ' → ' : '') + p.right, correct: true }); });
    }else if(type === 'order'){
        (q.items || []).forEach(function(it, n){ answers.push({ text: (n + 1) + '. ' + it, correct: true }); });
    }else if(type === 'short-answer'){
        (Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers : [q.acceptedAnswers]).forEach(function(a){ if(a) answers.push({ text: String(a), correct: true }); });
    }else if(type === 'numeric'){
        var tol = Number(q.tolerance);
        answers.push({ text: String(q.numericAnswer) + (tol ? ' ± ' + tol : ''), correct: true });
    }else{
        var ok = Array.isArray(q.correctAnswers) ? q.correctAnswers : [];
        var shown = type === 'true-false' ? window.EduhootTf.localize(type, q.answers, tfLang).slice(0, 2) : (q.answers || []);
        shown.forEach(function(a, i){
            if(a) answers.push({ text: a, correct: type !== 'poll' && ok.indexOf(i + 1) !== -1 });
        });
    }
    return { n: idx + 1, text: q.question || '', time: Number(q.time) || 0, points: Number(q.pointsMultiplier) > 1 ? 2 : 1, video: q.video || '', title: (idx + 1) + '. ' + (q.question || ''), type: type, answers: answers, image: q.image || '' };
}

function qvOwnsLocal(id){
    try{
        return JSON.parse(localStorage.getItem('localQuizzes') || '[]').map(String).indexOf(String(id)) !== -1;
    }catch(e){ return false; }
}

var QV_VIEW_KEY = 'eduhoot-view-quiz';
var QV_ANSWERS_KEY = 'eduhoot-view-quiz-answers';   // «mostrar respuestas»: solo durante la sesión (pestaña)
var QV_PAGE_SIZES = [6, 12, 24, 48, 96];
var QV_PAGE_SIZE_KEY = 'eduhoot-quiz-view-page-size';
function qvReadPageSize(){
    try{
        var v = parseInt(localStorage.getItem(QV_PAGE_SIZE_KEY), 10);
        if(QV_PAGE_SIZES.indexOf(v) !== -1) return v;
    }catch(e){}
    return QV_PAGE_SIZES[0];
}

var qvApp = Vue.createApp({
    template: '#quiz-view-tpl',
    data: function(){
        return { lang: lang, loading: true, error: '', actionError: '', soloTop: [], exportGroups: LIBRARY_EXPORT_GROUPS, paper: { open: false, busy: false, quizId: null, opts: EduhootPaper.loadOptions() }, cloning: false, showAnswers: (function(){ try{ return sessionStorage.getItem(QV_ANSWERS_KEY) === '1'; }catch(e){ return false; } })(), listView: (function(){ try{ return localStorage.getItem(QV_VIEW_KEY) === 'detail' ? 'detail' : 'cards'; }catch(e){ return 'cards'; } })(), quiz: {}, rawQuestions: [], user: null,
            page: 1, pageSize: qvReadPageSize(), topVisible: false, bottomVisible: false, pagerReady: false };
    },
    computed: {
        questions: function(){
            var self = this;
            self.lang;
            var tfLang = this.tfLang();
            return this.rawQuestions.map(function(q, i){
                var v = quizQuestionToView(q, i, tfLang);
                v.typeLabel = t(QV_TYPE_KEYS[v.type] || 'iaTypeQuiz');
                return v;
            });
        },
        pageSizes: function(){ return QV_PAGE_SIZES; },
        totalPages: function(){ return Math.max(1, Math.ceil(this.questions.length / this.pageSize)); },
        currentPage: function(){ return Math.max(1, Math.min(this.page, this.totalPages)); },
        pageQuestions: function(){
            var start = (this.currentPage - 1) * this.pageSize;
            return this.questions.slice(start, start + this.pageSize);
        },
        showPager: function(){ return this.questions.length > QV_PAGE_SIZES[0]; },
        pageInfo: function(){
            return this.t('paginationPageInfo').replace('{current}', this.currentPage).replace('{total}', this.totalPages);
        },
        pageOptions: function(){
            var out = [];
            for(var n = 1; n <= this.totalPages; n++){
                out.push({ n: n, label: this.t('paginationPageInfo').replace('{current}', n).replace('{total}', this.totalPages) });
            }
            return out;
        },
        // La barra flotante sale cuando hay varias páginas y ni el paginador de arriba ni el de abajo se ven.
        showFixedPager: function(){
            return this.pagerReady && this.showPager && this.totalPages > 1 && !this.topVisible && !this.bottomVisible;
        },
        perms: function(){
            var q = this.quiz, u = this.user, canEdit = false;
            if(u){
                canEdit = u.role === 'admin' || !q.ownerId || (u.id && q.ownerId && String(u.id) === String(q.ownerId));
            }else if(qvOwnsLocal(q.id)){
                canEdit = true;
            }
            return { canEdit: canEdit, canStart: q.visibility !== 'private' || canEdit, canClone: !!(u && (q.allowClone || canEdit)) };
        },
        isAdmin: function(){ return !!(this.user && this.user.role === 'admin'); },
        // Estadísticas del quiz: lo que llega de la API más lo que se calcula con las preguntas.
        stats: function(){
            this.lang;
            var self = this, q = this.quiz, qs = this.rawQuestions;
            var rows = [];
            function add(label, value){ if(value !== '' && value !== null && value !== undefined) rows.push({ label: t(label), value: String(value) }); }
            function date(v){
                if(!v) return '';
                var d = new Date(v);
                if(isNaN(d.getTime())) return '';
                try{ return d.toLocaleDateString(self.lang === 'va' ? 'ca' : self.lang, { year: 'numeric', month: 'short', day: 'numeric' }); }catch(e){ return d.toLocaleDateString(); }
            }
            add('viewOwner', q.ownerNickname || '—');
            if(this.isAdmin) add('viewOwnerEmail', q.ownerEmail || '—');
            add('viewCreated', date(q.createdAt));
            add('viewUpdated', date(q.updatedAt));
            add('viewPlays', q.playsCount || 0);
            add('viewPlayers', q.playersCount || 0);
            var votes = Number(q.ratingCount) || 0;
            add('viewRating', votes ? (Number(q.ratingAvg) || 0).toFixed(1) + ' / 5 · ' + t('viewVotes').replace('{n}', votes) : t('viewNoRating'));
            var seconds = qs.reduce(function(sum, x){ return sum + (Number(x.time) || 20); }, 0);
            add('viewDuration', Math.floor(seconds / 60) + ' min ' + (seconds % 60) + ' s');
            add('viewWithImage', qs.filter(function(x){ return x.image; }).length);
            add('viewWithVideo', qs.filter(function(x){ return x.video; }).length);
            add('viewDoublePoints', qs.filter(function(x){ return Number(x.pointsMultiplier) > 1; }).length);
            add('viewVisibility', { public: t('visibilityPublic'), unlisted: t('visibilityUnlisted'), private: t('visibilityPrivate') }[q.visibility] || q.visibility);
            add('viewClonable', q.allowClone ? t('viewYes') : t('viewNo'));
            add('viewLicense', q.license);
            add('viewSource', q.sourceQuizName ? q.sourceQuizName + (q.sourceOwnerNickname ? ' · ' + q.sourceOwnerNickname : '') : '');
            return rows;
        },
        typeCounts: function(){
            this.lang;
            var counts = {}, order = [];
            this.rawQuestions.forEach(function(x){
                var k = x.type || 'quiz';
                if(!counts[k]){ counts[k] = 0; order.push(k); }
                counts[k]++;
            });
            return order.map(function(k){ return { label: t(QV_TYPE_KEYS[k] || 'iaTypeQuiz'), n: counts[k] }; });
        },
        metaText: function(){
            this.lang;
            var parts = [t('viewCount').replace('{n}', String(this.rawQuestions.length))];
            if(this.quiz.language) parts.push(this.quiz.language);
            if((this.quiz.tags || []).length) parts.push(this.quiz.tags.join(', '));
            return parts.join(' · ');
        }
    },
    methods: {
        t: function(key){ this.lang; return t(key); },
        // Idioma de «Verdadero/Falso»: el del cuestionario si es uno de los de la interfaz; si no, el de la interfaz.
        tfLang: function(){
            var content = EduhootLang.contentLang(this.quiz.language) || '';
            var code = content.indexOf('valencia') !== -1 ? 'va' : content.split('-')[0];
            return EduhootLang.normalize(code) || this.lang;
        },
        onShowAnswers: function(){
            try{ sessionStorage.setItem(QV_ANSWERS_KEY, this.showAnswers ? '1' : '0'); }catch(e){}
        },
        setListView: function(v){
            this.listView = v === 'detail' ? 'detail' : 'cards';
            try{ localStorage.setItem(QV_VIEW_KEY, this.listView); }catch(e){}
        },
        editHref: function(q){
            var back = '/create/quiz/?id=' + encodeURIComponent(this.quiz.id) + '&page=' + this.currentPage;
            return '/create/quiz-creator/?id=' + encodeURIComponent(this.quiz.id) + '&question=' + q.n + '&from=' + encodeURIComponent(back);
        },
        // Exportar: el mismo desplegable y las mismas acciones que en la biblioteca.
        exportAs: function(ev){
            var choice = ev.target.value || '';
            if(!choice) return;
            ev.target.value = '';
            var self = this;
            exportQuizChoice(choice, this.quiz, function(){ self.openPaper(); });
        },
        openPaper: function(){
            this.paper.quizId = this.quiz.id;
            this.paper.opts = EduhootPaper.loadOptions();
            this.paper.open = true;
        },
        closePaper: function(){ this.paper.open = false; },
        generatePaper: async function(){
            var self = this;
            self.paper.busy = true;
            EduhootPaper.saveOptions(self.paper.opts);
            var lang = (window.EduhootLang && EduhootLang.current) ? EduhootLang.current() : '';
            var ok = await EduhootPaper.generate(self.paper.quizId, self.paper.opts, lang);
            self.paper.busy = false;
            if(ok) self.paper.open = false;
        },
        goPage: function(n){
            if(n >= 1 && n <= this.totalPages) this.page = n;
            window.scrollTo({ top: 0 });
        },
        onPageChange: function(ev){
            var v = parseInt(ev.target.value, 10);
            if(v >= 1 && v <= this.totalPages) this.page = v;
        },
        onPageSize: function(ev){
            var v = parseInt(ev.target.value, 10);
            if(QV_PAGE_SIZES.indexOf(v) === -1) return;
            this.pageSize = v;
            this.page = 1;
            try{ localStorage.setItem(QV_PAGE_SIZE_KEY, String(v)); }catch(e){}
        },
        watchPagers: function(){
            var self = this;
            if(typeof IntersectionObserver !== 'function') return;
            var top = this.$refs.pagerTop, bottom = this.$refs.pagerBottom;
            if(!top || !bottom) return;
            var observer = new IntersectionObserver(function(entries){
                entries.forEach(function(e){
                    if(e.target === top) self.topVisible = e.isIntersecting;
                    if(e.target === bottom) self.bottomVisible = e.isIntersecting;
                });
                self.pagerReady = true;
            });
            observer.observe(top);
            observer.observe(bottom);
        },
        clone: async function(){
            this.cloning = true; this.actionError = '';
            try{
                var res = await fetch('/api/quizzes/' + encodeURIComponent(this.quiz.id) + '/clone', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' } });
                var body = await res.json();
                if(!res.ok || !body.id){ this.actionError = body.error || t('cloneError'); return; }
                window.location.href = '/create/quiz/?id=' + encodeURIComponent(body.id);
            }catch(err){
                this.actionError = t('cloneError');
            }finally{
                this.cloning = false;
            }
        },
        loadSoloTop: async function(){
            if(this.quiz.visibility !== 'public') return;
            try{
                var res = await fetch('/api/quizzes/' + encodeURIComponent(this.quiz.id) + '/solo-ranking', { credentials: 'include' });
                if(res.ok){ var body = await res.json(); this.soloTop = Array.isArray(body.top) ? body.top : []; }
            }catch(e){}
        },
        load: async function(){
            var id = new URLSearchParams(window.location.search).get('id');
            if(!id){ this.error = t('viewError'); this.loading = false; return; }
            try{
                var results = await Promise.all([
                    fetch('/api/quizzes/' + encodeURIComponent(id), { credentials: 'include' }),
                    fetch('/api/auth/me', { credentials: 'include' }).catch(function(){ return null; })
                ]);
                var res = results[0], me = results[1];
                if(me && me.ok){ try{ this.user = await me.json(); }catch(e){} }
                // Partidas y Deberes del menú superior, solo con sesión (igual que en la biblioteca).
                ['my-games', 'my-homework'].forEach(function(nid){
                    var nav = document.getElementById(nid);
                    if(nav) nav.classList.toggle('hidden', !(me && me.ok));
                });
                var body = await res.json();
                if(!res.ok){ this.error = body.error || t('viewError'); return; }
                this.quiz = body;
                this.rawQuestions = body.questions || [];
                this.loadSoloTop();
                var wanted = parseInt(new URLSearchParams(window.location.search).get('page'), 10);
                if(wanted >= 1) this.page = wanted;
                var viewTitle = (body.name || 'Quiz') + ' | EduHoot';
                if(window.EduhootTitle) window.EduhootTitle.setBase(viewTitle); else document.title = viewTitle;
            }catch(err){
                this.error = t('viewError');
            }finally{
                this.loading = false;
                this.$nextTick(this.watchPagers);
            }
        }
    },
    mounted: function(){ this.load(); }
});
var qvVm = qvApp.mount('#quiz-view-app');

var qvLangSelect = document.getElementById('lang-select');
function qvSetLang(next){
    lang = next;
    EduhootLang.persist(lang);
    applyStaticTranslations();
    qvVm.lang = lang;
}
if(qvLangSelect){
    qvLangSelect.value = lang;
    qvLangSelect.addEventListener('change', function(){ qvSetLang(qvLangSelect.value); });
}
applyStaticTranslations();
