// Catàlegs de quizzes públics (Solo, Multijugador i biblioteca): mateixa llista d'ordenació,
// mateix criteri per a ordenar, vista de targetes o llista, i recordatori per pantalla (NT23, NT24, NT25).
// Les claus de recordatori són pròpies de cada pantalla: canviar l'ordre en una no altera les altres.
(function(root){
    'use strict';

    // Opcions d'ordenació, les mateixes en els tres catàlegs.
    var SORTS = ['newest', 'oldest', 'rating', 'played', 'alpha-asc', 'alpha-desc'];
    // Valors antics (abans de compartir la llista) que es tradueixen als nous.
    var LEGACY = { recent: 'newest', plays: 'played', alpha: 'alpha-asc', least: 'oldest' };

    // Textos propis del catàleg (la resta ja està en els diccionaris de cada pantalla).
    var TEXT = {
        es: { rememberFilter: 'Recordar filtro', sortOldest: 'Más antiguos primero', viewCards: 'Tarjetas', viewDetail: 'Lista', colName: 'Cuestionario', colQuestions: 'Preg.', colPlays: 'Part.', colRating: 'Valoración', colTags: 'Etiquetas' },
        ca: { rememberFilter: 'Recorda el filtre', sortOldest: 'Els més antics primer', viewCards: 'Targetes', viewDetail: 'Llista', colName: 'Qüestionari', colQuestions: 'Preg.', colPlays: 'Part.', colRating: 'Valoració', colTags: 'Etiquetes' },
        en: { rememberFilter: 'Remember filter', sortOldest: 'Oldest first', viewCards: 'Cards', viewDetail: 'List', colName: 'Quiz', colQuestions: 'Qs', colPlays: 'Plays', colRating: 'Rating', colTags: 'Tags' },
        fr: { rememberFilter: 'Mémoriser le filtre', sortOldest: "Plus anciens d'abord", viewCards: 'Cartes', viewDetail: 'Liste', colName: 'Questionnaire', colQuestions: 'Q.', colPlays: 'Parties', colRating: 'Note', colTags: 'Étiquettes' },
        de: { rememberFilter: 'Filter merken', sortOldest: 'Älteste zuerst', viewCards: 'Karten', viewDetail: 'Liste', colName: 'Quiz', colQuestions: 'Fr.', colPlays: 'Spiele', colRating: 'Bewertung', colTags: 'Schlagwörter' },
        it: { rememberFilter: 'Ricorda il filtro', sortOldest: 'Prima i più vecchi', viewCards: 'Schede', viewDetail: 'Elenco', colName: 'Questionario', colQuestions: 'Dom.', colPlays: 'Partite', colRating: 'Voto', colTags: 'Etichette' },
        pt: { rememberFilter: 'Lembrar filtro', sortOldest: 'Mais antigos primeiro', viewCards: 'Cartões', viewDetail: 'Lista', colName: 'Questionário', colQuestions: 'Perg.', colPlays: 'Jogos', colRating: 'Avaliação', colTags: 'Etiquetas' },
        bg: { rememberFilter: 'Запомни филтъра', sortOldest: 'Първо най-старите', viewCards: 'Карти', viewDetail: 'Списък', colName: 'Въпросник', colQuestions: 'Въпр.', colPlays: 'Игри', colRating: 'Оценка', colTags: 'Етикети' },
        ar: { rememberFilter: 'تذكّر التصفية', sortOldest: 'الأقدم أولاً', viewCards: 'بطاقات', viewDetail: 'قائمة', colName: 'الاختبار', colQuestions: 'أسئلة', colPlays: 'لعبات', colRating: 'التقييم', colTags: 'الوسوم' }
    };

    function langOf(){
        var l = String((root.document && root.document.documentElement && root.document.documentElement.lang) || 'es').toLowerCase();
        if(l.indexOf('va') === 0 || l.indexOf('ca') === 0) return 'ca';
        return l.slice(0, 2);
    }

    function text(key){
        var lang = langOf();
        var d = TEXT[lang] || TEXT.en;
        return d[key] || (TEXT.en[key] || key);
    }

    // Etiquetes de les columnes de la llista (vista «Lista»).
    function labels(){
        return { name: text('colName'), questions: text('colQuestions'), plays: text('colPlays'), rating: text('colRating'), tags: text('colTags') };
    }

    function normalizeSort(value){
        var v = LEGACY[value] || value;
        return SORTS.indexOf(v) === -1 ? 'newest' : v;
    }

    function readSort(screen, fallback){
        var def = normalizeSort(fallback || 'newest');
        try{
            var v = root.sessionStorage.getItem('eduhoot-sort-' + screen);
            return v ? normalizeSort(v) : def;
        }catch(e){ return def; }
    }

    function writeSort(screen, value){
        try{ root.sessionStorage.setItem('eduhoot-sort-' + screen, normalizeSort(value)); }catch(e){}
    }

    // Vista: «cards» (targetes, per defecte) o «detail» (llista). Es recorda al navegador per pantalla.
    function readView(screen){
        try{ return root.localStorage.getItem('eduhoot-view-' + screen) === 'detail' ? 'detail' : 'cards'; }catch(e){ return 'cards'; }
    }

    function writeView(screen, value){
        var v = value === 'detail' ? 'detail' : 'cards';
        try{ root.localStorage.setItem('eduhoot-view-' + screen, v); }catch(e){}
        return v;
    }

    // Filtre de text de la cerca: si la casella «Recordar filtro» està marcada, es guarda en la sessió
    // (clau pròpia de cada pantalla). Sense marcar, no es guarda res.
    function readFilter(screen){
        try{
            if(root.sessionStorage.getItem('eduhoot-filter-remember-' + screen) !== '1') return { remember: false, text: '' };
            return { remember: true, text: root.sessionStorage.getItem('eduhoot-filter-text-' + screen) || '' };
        }catch(e){ return { remember: false, text: '' }; }
    }

    function writeFilter(screen, remember, text){
        try{
            if(!remember){
                root.sessionStorage.removeItem('eduhoot-filter-remember-' + screen);
                root.sessionStorage.removeItem('eduhoot-filter-text-' + screen);
                return;
            }
            root.sessionStorage.setItem('eduhoot-filter-remember-' + screen, '1');
            root.sessionStorage.setItem('eduhoot-filter-text-' + screen, String(text || ''));
        }catch(e){}
    }

    function dateOf(q){ return Date.parse(q && (q.createdAt || q.updatedAt)) || 0; }
    function nameOf(q){ return String((q && q.name) || '').toLowerCase(); }
    function playsOf(q){ return q && typeof q.playsCount === 'number' ? q.playsCount : 0; }
    function ratingOf(q){ return Number(q && q.ratingAvg) || 0; }
    function ratingCountOf(q){ return Number(q && q.ratingCount) || 0; }

    // Ordena una còpia de la llista segons la clau. Sempre estable amb el mateix criteri en els tres catàlegs.
    function sortQuizzes(list, key){
        if(!Array.isArray(list)) return list;
        var mode = normalizeSort(key);
        return list.slice().sort(function(a, b){
            if(mode === 'newest') return dateOf(b) - dateOf(a);
            if(mode === 'oldest') return dateOf(a) - dateOf(b);
            if(mode === 'alpha-asc') return nameOf(a).localeCompare(nameOf(b));
            if(mode === 'alpha-desc') return nameOf(b).localeCompare(nameOf(a));
            if(mode === 'rating'){
                if(ratingOf(a) !== ratingOf(b)) return ratingOf(b) - ratingOf(a);
                return ratingCountOf(b) - ratingCountOf(a);
            }
            return playsOf(b) - playsOf(a); // played
        });
    }

    // Llista de la vista «Lista» (la usen Solo i Multijugador; la biblioteca té la seua).
    var detailTable = {
        props: {
            items: { type: Array, default: function(){ return []; } },
            labels: { type: Object, default: function(){ return {}; } },
            playLabel: { type: String, default: '' }
        },
        emits: ['play'],
        methods: {
            ratingText: function(q){
                var avg = ratingOf(q);
                return avg ? avg.toFixed(1) + ' (' + ratingCountOf(q) + ')' : '—';
            },
            tagsText: function(q){
                return (Array.isArray(q && q.tags) ? q.tags : []).filter(Boolean).join(', ');
            }
        },
        template: '<div class="catalog-table-wrap"><table class="catalog-table" id="catalog-table">' +
            '<thead><tr><th>{{ labels.name }}</th><th>{{ labels.questions }}</th><th>{{ labels.plays }}</th><th>{{ labels.rating }}</th><th>{{ labels.tags }}</th><th></th></tr></thead>' +
            '<tbody><tr v-for="q in items" :key="q.id">' +
            '<td>{{ q.name || "Quiz" }}</td><td>{{ q.questionsCount || 0 }}</td><td>{{ q.playsCount || 0 }}</td>' +
            '<td>{{ ratingText(q) }}</td><td>{{ tagsText(q) }}</td>' +
            '<td><button type="button" class="btn btn-primary btn-small" @click="$emit(\'play\', q.id)">{{ playLabel }}</button></td>' +
            '</tr></tbody></table></div>'
    };

    var api = {
        SORTS: SORTS,
        normalizeSort: normalizeSort,
        sortQuizzes: sortQuizzes,
        readSort: readSort,
        writeSort: writeSort,
        readView: readView,
        writeView: writeView,
        readFilter: readFilter,
        writeFilter: writeFilter,
        text: text,
        labels: labels,
        detailTable: detailTable
    };

    root.EduhootCatalog = api;
    if(typeof module !== 'undefined' && module.exports){
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
