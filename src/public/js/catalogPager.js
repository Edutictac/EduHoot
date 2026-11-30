// Paginador compartit del catàleg de solo i multijugador: el mateix comportament que el de la biblioteca.
// La barra flotant apareix quan el paginador de baix no es veu (IntersectionObserver).
var catalogFixedPager = Vue.reactive({ ready: false, bottomVisible: false });

var CATALOG_PAGER_I18N = {
    es: { prev: 'Anterior', next: 'Siguiente', info: 'Página {page} de {total}', size: 'Por página' },
    en: { prev: 'Previous', next: 'Next', info: 'Page {page} of {total}', size: 'Per page' },
    ca: { prev: 'Anterior', next: 'Següent', info: 'Pàgina {page} de {total}', size: 'Per pàgina' },
    va: { prev: 'Anterior', next: 'Següent', info: 'Pàgina {page} de {total}', size: 'Per pàgina' },
    fr: { prev: 'Précédent', next: 'Suivant', info: 'Page {page} sur {total}', size: 'Par page' },
    de: { prev: 'Zurück', next: 'Weiter', info: 'Seite {page} von {total}', size: 'Pro Seite' },
    it: { prev: 'Precedente', next: 'Successivo', info: 'Pagina {page} di {total}', size: 'Per pagina' },
    pt: { prev: 'Anterior', next: 'Seguinte', info: 'Página {page} de {total}', size: 'Por página' },
    bg: { prev: 'Назад', next: 'Напред', info: 'Страница {page} от {total}', size: 'На страница' },
    ar: { prev: 'السابق', next: 'التالي', info: 'الصفحة {page} من {total}', size: 'لكل صفحة' }
};

// Pàgina del catàleg (base 0), recordada mentre dure la pestanya: en tornar de jugar o en recarregar es queda on estava.
function catalogReadPage(key){
    try{
        var n = parseInt(sessionStorage.getItem('eduhoot-page-' + key), 10);
        return n >= 0 ? n : 0;
    }catch(e){ return 0; }
}
function catalogSavePage(key, n){
    try{ sessionStorage.setItem('eduhoot-page-' + key, String(n)); }catch(e){}
}

// El catàleg es barreja perquè no isca sempre igual, però l'ordre es guarda per pestanya: si no, en recarregar o tornar
// la pàgina recordada tindria uns altres quizzes. Una pestanya nova (o una altra sessió) torna a barrejar-ho.
// Els quizzes nous (que no estaven en l'ordre guardat) van al final, barrejats.
function catalogSessionShuffle(arr, key){
    var shuffle = function(list){
        var copy = list.slice();
        for(var i = copy.length - 1; i > 0; i--){
            var j = Math.floor(Math.random() * (i + 1));
            var tmp = copy[i];
            copy[i] = copy[j];
            copy[j] = tmp;
        }
        return copy;
    };
    var storeKey = 'eduhoot-catalog-order-' + key;
    var stored = [];
    try{ stored = JSON.parse(sessionStorage.getItem(storeKey) || '[]'); }catch(e){ stored = []; }
    var index = {};
    if(Array.isArray(stored)) stored.forEach(function(id, i){ index[String(id)] = i; });
    var known = arr.filter(function(q){ return index[String(q.id)] !== undefined; })
        .sort(function(a, b){ return index[String(a.id)] - index[String(b.id)]; });
    var fresh = shuffle(arr.filter(function(q){ return index[String(q.id)] === undefined; }));
    var ordered = known.concat(fresh);
    try{ sessionStorage.setItem(storeKey, JSON.stringify(ordered.map(function(q){ return q.id; }))); }catch(e){}
    return ordered;
}

function catalogPagerT(key, vars){
    var code = String(document.documentElement.lang || 'es').toLowerCase();
    code = code.indexOf('valencia') !== -1 ? 'va' : code.split('-')[0];
    var dict = CATALOG_PAGER_I18N[code] || CATALOG_PAGER_I18N.es;
    var text = dict[key] || CATALOG_PAGER_I18N.es[key] || '';
    if(vars) Object.keys(vars).forEach(function(k){ text = text.replace('{' + k + '}', vars[k]); });
    return text;
}

function watchCatalogPager(el){
    if(typeof IntersectionObserver !== 'function' || !el) return;
    var observer = new IntersectionObserver(function(entries){
        entries.forEach(function(entry){
            if(entry.target === el) catalogFixedPager.bottomVisible = entry.isIntersecting;
        });
        catalogFixedPager.ready = true;
    });
    observer.observe(el);
}
