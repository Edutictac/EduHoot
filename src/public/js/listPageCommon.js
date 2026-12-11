// Parts comunes de les pàgines de llista (Mis partidas i Mis deberes): vista (tarjetes o detall), imatge de fons
// (la mateixa preferència que la biblioteca) i paginador amb «Ajustar a la finestra». Cada pàgina aporta els seus colors.
// Percentatge d'encerts, igual en Mis partidas i Mis deberes: encerts sobre el total de preguntes
// (encerts + parcials + errors + sense resposta), arredonit i amb espai davant del %.
function eduhootPct(correct, total){
    total = Number(total) || 0;
    return total > 0 ? Math.round(100 * (Number(correct) || 0) / total) + ' %' : '—';
}
// Taula «per pregunta» comuna al detall de Mis partidas i al de Mis deberes. Files normalitzades:
// { number, text, correct, total } i, si es coneix, { partial, wrong, unanswered } (columnes extra).
function eduhootRegisterResultsTables(app){
    app.component('question-stats-table', {
        props: { rows: { type: Array, default: function(){ return []; } }, labels: Object, tableId: String },
        computed: { extras: function(){ return this.rows.some(function(r){ return r.partial !== undefined; }); } },
        methods: { pct: eduhootPct },
        template: '<div class="hw-table-wrap"><table class="hw-table pt-res-table" :id="tableId">' +
            '<thead><tr><th>{{ labels.q }}</th><th>{{ labels.text }}</th><th>{{ labels.ok }}</th>' +
            '<template v-if="extras"><th>{{ labels.partial }}</th><th>{{ labels.wrong }}</th><th>{{ labels.noAnswer }}</th></template></tr></thead>' +
            '<tbody><tr v-for="r in rows" :key="r.number">' +
            '<td :data-label="labels.q">{{ r.number }}</td>' +
            '<td class="pt-res-text hw-q" :data-label="labels.text">{{ r.text || \'—\' }}</td>' +
            '<td :data-label="labels.ok">{{ pct(r.correct, r.total) }} ({{ r.correct }}/{{ r.total }})</td>' +
            '<template v-if="extras"><td :data-label="labels.partial">{{ r.partial }}</td><td :data-label="labels.wrong">{{ r.wrong }}</td><td :data-label="labels.noAnswer">{{ r.unanswered }}</td></template>' +
            '</tr></tbody></table></div>'
    });
    // Taula del alumnat comuna: columnes [{ key, label, text(row)?, sortValue(row)? }] i files qualssevol; ordena per columna.
    app.component('student-stats-table', {
        props: { rows: { type: Array, default: function(){ return []; } }, columns: { type: Array, default: function(){ return []; } }, tableId: String },
        data: function(){ return { sortKey: '', sortDir: 1 }; },
        computed: {
            sorted: function(){
                var rows = this.rows.slice();
                var col = this.columns.filter(function(c){ return c.key === this.sortKey; }, this)[0];
                if(!col) return rows;
                var dir = this.sortDir;
                var val = function(r){ return col.sortValue ? col.sortValue(r) : r[col.key]; };
                var locale = document.documentElement.lang || undefined;
                return rows.sort(function(a, b){
                    var x = val(a), y = val(b);
                    if(typeof x === 'string') return x.localeCompare(y, locale) * dir;
                    return ((x || 0) - (y || 0)) * dir;
                });
            }
        },
        methods: {
            sortBy: function(key){
                if(this.sortKey === key) this.sortDir = -this.sortDir;
                else { this.sortKey = key; this.sortDir = 1; }
            },
            cell: function(col, r){ return col.text ? col.text(r) : r[col.key]; },
            ariaSort: function(key){ return this.sortKey === key ? (this.sortDir === 1 ? 'ascending' : 'descending') : 'none'; }
        },
        template: '<div class="hw-table-wrap"><table class="hw-table pt-res-table" :id="tableId">' +
            '<thead><tr><th v-for="c in columns" :key="c.key" :aria-sort="ariaSort(c.key)" :title="c.tip || null" :class="c.headClass || null">' +
            '<button type="button" class="hw-sort" :class="sortKey === c.key ? (sortDir === 1 ? \'is-asc\' : \'is-desc\') : \'\'" @click="sortBy(c.key)">{{ c.label }}</button></th></tr></thead>' +
            '<tbody><tr v-for="(r, i) in sorted" :key="r.rowKey || i"><td v-for="c in columns" :key="c.key" :data-label="c.label">{{ cell(c, r) }}</td></tr></tbody>' +
            '</table></div>'
    });

    // Capçalera comuna del detall (Mis partidas i Mis deberes): títol, línies d'informació i botonera CSV · actualitzar · tancar.
    // csvHref buit = sense CSV; refreshable = botó d'actualitzar (emet «refresh»); closeHref = tancar com a enllaç, si no emet «close».
    app.component('results-head', {
        props: {
            title: String, lines: { type: Array, default: function(){ return []; } }, badge: Object,
            csvHref: String, refreshable: Boolean, closeHref: String, labels: Object, ids: { type: Object, default: function(){ return {}; } }
        },
        emits: ['refresh', 'close'],
        template: '<div class="pt-results__head-wrap">' +
            '<div class="pt-results__head"><h2>{{ title }}</h2><div class="pt-results__btns">' +
            '<a v-if="csvHref" :id="ids.csv" class="btn btn-primary btn-small pt-csv hw-csv" :title="labels.csv" :href="csvHref"><span class="lp-txt">{{ labels.csv }}</span><span class="lp-ico" aria-hidden="true">⬇</span></a>' +
            '<button v-if="refreshable" type="button" :id="ids.refresh" class="btn btn-ghost btn-small" :title="labels.refresh" @click="$emit(\'refresh\')"><span class="lp-txt">{{ labels.refresh }}</span><span class="lp-ico" aria-hidden="true">🔄</span></button>' +
            '<a v-if="closeHref" :id="ids.close" class="btn btn-ghost btn-small" :title="labels.close" :href="closeHref"><span class="lp-txt">{{ labels.close }}</span><span class="lp-ico" aria-hidden="true">✕</span></a>' +
            '<button v-else type="button" :id="ids.close" class="btn btn-ghost btn-small" :title="labels.close" @click="$emit(\'close\')"><span class="lp-txt">{{ labels.close }}</span><span class="lp-ico" aria-hidden="true">✕</span></button>' +
            '</div></div>' +
            '<div v-if="lines.length" :id="ids.info" class="hw-info"><p v-for="(line, i) in lines" :key="i" class="hw-muted hw-info-line"><span v-if="i === 0 && badge" class="hw-badge" :class="\'is-\' + badge.state">{{ badge.text }}</span> {{ line }}</p></div>' +
            '</div>'
    });
}

var EDUHOOT_COVER_KEY = 'eduhoot-library-cover-level';
var EDUHOOT_COVER_LEVELS = [0, 10, 20, 30, 40, 50];

function eduhootReadCoverLevel(){
    try{
        var v = parseInt(localStorage.getItem(EDUHOOT_COVER_KEY), 10);
        if(EDUHOOT_COVER_LEVELS.indexOf(v) !== -1) return v;
    }catch(e){}
    return 20;
}
// Amb sessió, es guarda a la compta (la mateixa preferència que la biblioteca).
function eduhootSaveCoverLevel(v, loggedIn){
    try{ localStorage.setItem(EDUHOOT_COVER_KEY, String(v)); }catch(e){}
    if(!loggedIn) return;
    fetch('/api/auth/preferences', {
        method: 'PATCH', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ libraryCoverLevel: v })
    }).catch(function(){});
}
function eduhootReadView(key){
    try{ return localStorage.getItem('eduhoot-view-' + key) === 'detail' ? 'detail' : 'cards'; }catch(e){ return 'cards'; }
}
function eduhootSaveView(key, v){
    try{ localStorage.setItem('eduhoot-view-' + key, v); }catch(e){}
}
// Per defecte 6 per pàgina (W24), com la biblioteca; «Ajustar a la finestra» (auto) continua sent una opció.
var EDUHOOT_DEFAULT_PAGE_SIZE = '6';
function eduhootReadSizeChoice(key){
    try{
        var v = localStorage.getItem('eduhoot-pagesize-' + key) || EDUHOOT_DEFAULT_PAGE_SIZE;
        if(v === 'auto' || [6, 12, 24, 48].indexOf(Number(v)) !== -1) return v;
    }catch(e){}
    return EDUHOOT_DEFAULT_PAGE_SIZE;
}
// Pàgina de la llista, recordada mentre dure la pestanya: en tornar del detall (o en recarregar) es queda on estava.
function eduhootReadPage(key){
    try{
        var n = parseInt(sessionStorage.getItem('eduhoot-page-' + key), 10);
        return n >= 1 ? n : 1;
    }catch(e){ return 1; }
}
function eduhootSavePage(key, n){
    try{ sessionStorage.setItem('eduhoot-page-' + key, String(n)); }catch(e){}
}
// «Mostra tots els usuaris» (admin): una sola casella per a «Partides» i «Deures», recordada mentre dure la pestanya.
function eduhootReadShowAll(){
    try{ return sessionStorage.getItem('eduhoot-show-all') === '1'; }catch(e){ return false; }
}
function eduhootSaveShowAll(on){
    try{ sessionStorage.setItem('eduhoot-show-all', on ? '1' : '0'); }catch(e){}
}
function eduhootSaveSizeChoice(key, v){
    try{ localStorage.setItem('eduhoot-pagesize-' + key, v); }catch(e){}
}

// Mixin de Vue: paginació de `list` amb el mateix comportament que la biblioteca.
// La pàgina ha de definir al seu data(): `listKey` (nom de les preferències), `list`, i les
// preferències llegides amb eduhootReadView/eduhootReadSizeChoice/eduhootReadCoverLevel.
var EduhootListMixin = {
    watch: {
        page: function(n){ if(this.listKey) eduhootSavePage(this.listKey, n); }
    },
    // Valors per defecte; cada pàgina fixa `listKey`, `list`, `view`, `pageSizeChoice` i `coverLevel` al seu data().
    data: function(){
        return {
            page: 1, pageSizeChoice: 'auto', listView: 'cards',
            viewH: window.innerHeight, areaTop: 0, rowPx: 52, chromeH: 260, cols: 1,
            pagerVisible: true, pagerReady: false, coverLevel: 20
        };
    },
    computed: {
        sizes: function(){ return [6, 12, 24, 48]; },
        // Elements que caben entre la llista i el borde inferior de la finestra (tarjetes: files × columnes).
        fitItems: function(){
            var avail = this.viewH - this.areaTop - this.chromeH;
            var rows = Math.max(1, Math.floor(avail / this.rowPx));
            return this.listView === 'cards' ? Math.max(this.cols, rows * this.cols) : Math.max(3, Math.min(40, rows));
        },
        pageSize: function(){
            return this.pageSizeChoice === 'auto' ? this.fitItems : Number(this.pageSizeChoice);
        },
        totalPages: function(){ return Math.max(1, Math.ceil(this.list.length / this.pageSize)); },
        currentPage: function(){ return Math.max(1, Math.min(this.page, this.totalPages)); },
        pageItems: function(){
            var start = (this.currentPage - 1) * this.pageSize;
            return this.list.slice(start, start + this.pageSize);
        },
        pageNumbers: function(){
            var out = [];
            for(var n = 1; n <= this.totalPages; n++) out.push(n);
            return out;
        },
        pageInfo: function(){
            this.langTick;
            return this.t('paginationPageInfo').replace('{current}', this.currentPage).replace('{total}', this.totalPages);
        },
        // La barra flotant només si el paginador de la llista no es veu.
        showFixed: function(){
            return this.pagerReady && !this.pagerVisible && this.totalPages > 1 && this.list.length > 0;
        }
    },
    methods: {
        pageLabel: function(n){
            return this.t('paginationPageInfo').replace('{current}', n).replace('{total}', this.totalPages);
        },
        measure: function(){
            this.viewH = window.innerHeight;
            var area = document.getElementById('lpArea');
            if(area) this.areaTop = area.getBoundingClientRect().top + window.scrollY;
            var first = area && (area.querySelector('tbody tr') || area.querySelector('.game-card, .hw-item'));
            if(first && first.getBoundingClientRect().height > 0) this.rowPx = first.getBoundingClientRect().height;
            var grid = area && area.querySelector('.game-grid, .hw-list');
            if(grid){
                var cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length;
                if(cols > 0) this.cols = cols;
            }
            var pager = document.getElementById('lpPager');
            var pagerH = pager ? pager.getBoundingClientRect().height + 14 : 60;
            var head = area && area.querySelector('thead');
            // Relleno i reborde de la targeta que envolta la taula (vista detall).
            var card = area && area.querySelector('.hw-card');
            var cardExtra = 0;
            if(card){ var cs = getComputedStyle(card); cardExtra = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth); }
            this.chromeH = (head ? head.getBoundingClientRect().height : 0) + pagerH + 120 + cardExtra;
        },
        // Observa el paginador de la llista: si surt de la pantalla, es mostra la barra flotant.
        observePager: function(){
            if(typeof IntersectionObserver !== 'function') return;
            var el = document.getElementById('lpPager');
            if(!el) return;
            var self = this;
            if(this.pagerObserver) this.pagerObserver.disconnect();
            this.pagerObserver = new IntersectionObserver(function(entries){
                self.pagerVisible = entries[0].isIntersecting;
                self.pagerReady = true;
            });
            this.pagerObserver.observe(el);
        },
        prevPage: function(){ if(this.currentPage > 1) this.page = this.currentPage - 1; },
        nextPage: function(){ if(this.currentPage < this.totalPages) this.page = this.currentPage + 1; },
        onPage: function(ev){
            var v = parseInt(ev.target.value, 10);
            if(v >= 1 && v <= this.totalPages) this.page = v;
        },
        onPageSize: function(ev){
            var v = ev.target.value;
            if(v !== 'auto' && [6, 12, 24, 48].indexOf(Number(v)) === -1) return;
            this.pageSizeChoice = v;
            this.page = 1;
            eduhootSaveSizeChoice(this.listKey, v);
        },
        setView: function(v){
            this.listView = v;
            this.page = 1;
            eduhootSaveView(this.listKey, v);
            var self = this;
            this.$nextTick(function(){ self.measure(); self.observePager(); });
        },
        setCoverLevel: function(ev){
            var v = Number(ev.target.value);
            if(EDUHOOT_COVER_LEVELS.indexOf(v) === -1) return;
            this.coverLevel = v;
            eduhootSaveCoverLevel(v, !!(this.user));
        },
        coverSrc: function(item){
            return '/api/quizzes/' + encodeURIComponent(item.quizId || '') + '/cover';
        },
        onCoverError: function(ev){
            if(ev.target.getAttribute('src') !== '/icons/logo.svg') ev.target.src = '/icons/logo.svg';
        }
    }
};
