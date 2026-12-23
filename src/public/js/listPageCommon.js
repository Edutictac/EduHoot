// Parts comunes de les pàgines de llista (Mis partidas i Mis deberes): vista (tarjetes o detall), imatge de fons
// (la mateixa preferència que la biblioteca) i paginador amb «Ajustar a la finestra». Cada pàgina aporta els seus colors.
// Percentatge d'encerts, igual en Mis partidas i Mis deberes: encerts sobre el total de preguntes
// (encerts + parcials + errors + sense resposta), arredonit i amb espai davant del %.
function eduhootPct(correct, total){
    total = Number(total) || 0;
    return total > 0 ? Math.round(100 * (Number(correct) || 0) / total) + ' %' : '—';
}
// Número con un decimal como máximo, según el idioma («1,5» o «1.5»).
function eduhootNum(n){
    var l = (typeof lang === 'string' && lang) || document.documentElement.lang || undefined;
    if(l === 'va') l = 'ca';
    try{ return Number(n).toLocaleString(l, { maximumFractionDigits: 1 }); }catch(e){ return String(Math.round(n * 10) / 10); }
}
// «% de acierto» con las respuestas parciales por su valor: «67 % (2/3) · 1 parc.» (weighted = aciertos + valor de los parciales).
function eduhootPctW(weighted, total, partial, showPartial){
    total = Number(total) || 0;
    if(!total) return '—';
    var text = eduhootPct(weighted, total) + ' (' + eduhootNum(weighted) + '/' + total + ')';
    if(showPartial !== false && partial > 0) text += ' · ' + partial + ' ' + eduhootQfText('partialShort');
    return text;
}
// Taula «per pregunta» comuna al detall de Mis partidas i al de Mis deberes. Files normalitzades:
// { number, text, correct, total } i, si es coneix, { partial, wrong, unanswered } (columnes extra).
function eduhootRegisterResultsTables(app){
    app.component('question-stats-table', {
        props: { rows: { type: Array, default: function(){ return []; } }, labels: Object, tableId: String },
        data: function(){ return { sortKey: '', sortDir: 1 }; },
        computed: {
            extras: function(){ return this.rows.some(function(r){ return r.partial !== undefined; }); },
            // Columnas ordenables: #, pregunta, % de acierto y, si existen, parciales, fallos y sin responder.
            columns: function(){
                var cols = [
                    { key: 'number', label: this.labels.q, value: function(r){ return r.number; } },
                    { key: 'text', label: this.labels.text, value: function(r){ return r.text || ''; } },
                    { key: 'ok', label: this.labels.ok, value: function(r){ return r.total ? (r.weighted !== undefined ? r.weighted : r.correct) / r.total : 0; } }
                ];
                if(this.extras){
                    cols.push({ key: 'partial', label: this.labels.partial, value: function(r){ return r.partial || 0; } });
                    cols.push({ key: 'wrong', label: this.labels.wrong, value: function(r){ return r.wrong || 0; } });
                    cols.push({ key: 'unanswered', label: this.labels.noAnswer, value: function(r){ return r.unanswered || 0; } });
                }
                return cols;
            },
            sorted: function(){
                var col = this.columns.filter(function(c){ return c.key === this.sortKey; }, this)[0];
                var rows = this.rows.slice();
                if(!col) return rows;
                var dir = this.sortDir;
                var locale = document.documentElement.lang || undefined;
                return rows.map(function(r, i){ return { r: r, i: i, v: col.value(r) }; }).sort(function(a, b){
                    var c = typeof a.v === 'string' ? a.v.localeCompare(b.v, locale, { numeric: true, sensitivity: 'base' }) : a.v - b.v;
                    return c * dir || a.i - b.i;
                }).map(function(e){ return e.r; });
            }
        },
        methods: {
            pct: eduhootPct,
            sortBy: function(key){
                if(this.sortKey === key) this.sortDir = -this.sortDir;
                else { this.sortKey = key; this.sortDir = 1; }
            },
            ariaSort: function(key){ return this.sortKey === key ? (this.sortDir === 1 ? 'ascending' : 'descending') : 'none'; },
            // Con el valor de los parciales (weighted) si se conoce; los parciales se nombran aquí solo si la tabla no tiene su columna.
            okText: function(r){
                if(r.weighted === undefined) return eduhootPct(r.correct, r.total) + ' (' + r.correct + '/' + r.total + ')';
                return eduhootPctW(r.weighted, r.total, r.partialCount !== undefined ? r.partialCount : r.partial, !this.extras);
            }
        },
        template: '<div class="hw-table-wrap"><table class="hw-table pt-res-table" :id="tableId">' +
            '<thead><tr><th v-for="c in columns" :key="c.key" :aria-sort="ariaSort(c.key)">' +
            '<button type="button" class="hw-sort" :class="sortKey === c.key ? (sortDir === 1 ? \'is-asc\' : \'is-desc\') : \'\'" @click="sortBy(c.key)">{{ c.label }}</button></th></tr></thead>' +
            '<tbody><tr v-for="r in sorted" :key="r.number">' +
            '<td :data-label="labels.q">{{ r.number }}</td>' +
            '<td class="pt-res-text hw-q" :data-label="labels.text">{{ r.text || \'—\' }}</td>' +
            '<td :data-label="labels.ok">{{ okText(r) }}</td>' +
            '<template v-if="extras"><td :data-label="labels.partial">{{ r.partial }}</td><td :data-label="labels.wrong">{{ r.wrong }}</td><td :data-label="labels.noAnswer">{{ r.unanswered }}</td></template>' +
            '</tr></tbody></table></div>'
    });
    // Taula del alumnat comuna: columnes [{ key, label, text(row)?, sortValue(row)? }] i files qualssevol; ordena per columna.
    app.component('student-stats-table', {
        props: { rows: { type: Array, default: function(){ return []; } }, columns: { type: Array, default: function(){ return []; } }, tableId: String, actions: { type: Array, default: function(){ return []; } } },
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
            '<button type="button" class="hw-sort" :class="sortKey === c.key ? (sortDir === 1 ? \'is-asc\' : \'is-desc\') : \'\'" @click="sortBy(c.key)">{{ c.label }}</button></th><th v-if="actions.length" class="hw-row-actions-head"></th></tr></thead>' +
            '<tbody><tr v-for="(r, i) in sorted" :key="r.rowKey || i"><td v-for="c in columns" :key="c.key" :data-label="c.label">{{ cell(c, r) }}</td>' +
            '<td v-if="actions.length" class="hw-row-actions"><button v-for="a in actions" :key="a.key" type="button" class="btn btn-small" :class="[a.danger ? \'btn-danger\' : \'btn-ghost\', \'hw-row-\' + a.key]" :title="a.title" :aria-label="a.title" @click="a.run(r)"><span aria-hidden="true">{{ a.icon }}</span></button></td></tr></tbody>' +
            '</table></div>'
    });

    // Aviso de la lista filtrada por un quiz, con enlace para volver a verlos todos.
    app.component('quiz-filter-bar', {
        props: { name: String, quizHref: String, clearHref: String, otherKind: String, otherHref: String, tick: { type: Number, default: 0 } },
        template: '<p class="lp-quizfilter" role="status"><span class="lp-quizfilter__txt">{{ parts()[0] }}<a class="lp-quizfilter__quiz" :href="quizHref">{{ name }}</a>{{ parts()[1] }}</span> ' +
            '<a class="btn btn-ghost btn-small lp-quizfilter__clear" :href="clearHref">{{ all() }}</a> ' +
            '<a v-if="otherHref" class="btn btn-ghost btn-small lp-quizfilter__other" :class="otherKind === \'games\' ? \'nav-games\' : \'nav-homework\'" :href="otherHref" :title="tip()" :aria-label="tip()"><span aria-hidden="true">{{ otherKind === \'games\' ? \'🕹️\' : \'🗂️\' }}</span></a></p>',
        methods: {
            // El nombre del quiz es un enlace a su visualización: el texto se parte en lo que va antes y después de {name}.
            parts: function(){ this.tick; var p = eduhootQfText('only').split('{name}'); return [p[0] || '', p[1] || '']; },
            all: function(){ this.tick; return eduhootQfText('all'); },
            tip: function(){ this.tick; return eduhootQfText(this.otherKind === 'games' ? 'tipGames' : 'tipHomework'); }
        }
    });

    // Capçalera comuna del detall (Mis partidas i Mis deberes): títol, línies d'informació i botonera CSV · actualitzar · tancar.
    // csvHref buit = sense CSV; refreshable = botó d'actualitzar (emet «refresh»); closeHref = tancar com a enllaç, si no emet «close».
    app.component('results-head', {
        props: {
            title: String, lines: { type: Array, default: function(){ return []; } }, badge: Object,
            csvHref: String, titleHref: String, refreshable: Boolean, closeHref: String, labels: Object, ids: { type: Object, default: function(){ return {}; } }
        },
        emits: ['refresh', 'close'],
        template: '<div class="pt-results__head-wrap">' +
            '<div class="pt-results__head"><h2><a v-if="titleHref" class="quiz-link" :href="titleHref">{{ title }}</a><template v-else>{{ title }}</template></h2><div class="pt-results__btns">' +
            '<a v-if="csvHref" :id="ids.csv" class="btn btn-primary btn-small pt-csv hw-csv" :title="labels.csv" :href="csvHref"><span class="lp-txt">{{ labels.csv }}</span><span class="lp-ico" aria-hidden="true">⬇</span></a>' +
            '<button v-if="refreshable" type="button" :id="ids.refresh" class="btn btn-ghost btn-small" :title="labels.refresh" @click="$emit(\'refresh\')"><span class="lp-txt">{{ labels.refresh }}</span><span class="lp-ico" aria-hidden="true">🔄</span></button>' +
            '<a v-if="closeHref" :id="ids.close" class="btn btn-ghost btn-small" :title="labels.close" :href="closeHref"><span class="lp-txt">{{ labels.close }}</span><span class="lp-ico" aria-hidden="true">✕</span></a>' +
            '<button v-else type="button" :id="ids.close" class="btn btn-ghost btn-small" :title="labels.close" @click="$emit(\'close\')"><span class="lp-txt">{{ labels.close }}</span><span class="lp-ico" aria-hidden="true">✕</span></button>' +
            '</div></div>' +
            '<div v-if="lines.length" :id="ids.info" class="hw-info"><p v-for="(line, i) in lines" :key="i" class="hw-muted hw-info-line"><span v-if="i === 0 && badge" class="hw-badge" :class="\'is-\' + badge.state">{{ badge.text }}</span> {{ line }}</p></div>' +
            '</div>'
    });
}

var EDUHOOT_QF_TEXTS = {
    es: { quizWord: 'Cuestionario', countAll: 'Total: {n}', countOf: 'Total: {n} de {all}', partialShort: 'parc.', tipGames: 'Ver las partidas de este cuestionario', tipHomework: 'Ver los deberes de este cuestionario', placeholder: 'Filtrar por cuestionario o autor', none: 'Ningún resultado coincide con el filtro.', only: 'Solo se muestra el cuestionario «{name}»', all: 'Ver todos' },
    en: { quizWord: 'Quiz', countAll: 'Total: {n}', countOf: 'Total: {n} of {all}', partialShort: 'part.', tipGames: 'See the games of this quiz', tipHomework: 'See the homework of this quiz', placeholder: 'Filter by quiz or author', none: 'No results match the filter.', only: 'Showing only the quiz “{name}”', all: 'Show all' },
    de: { quizWord: 'Quiz', countAll: 'Gesamt: {n}', countOf: 'Gesamt: {n} von {all}', partialShort: 'teilw.', tipGames: 'Die Spiele dieses Quiz ansehen', tipHomework: 'Die Hausaufgaben dieses Quiz ansehen', placeholder: 'Nach Quiz oder Autor filtern', none: 'Keine Treffer für den Filter.', only: 'Nur das Quiz „{name}“', all: 'Alle anzeigen' },
    it: { quizWord: 'Questionario', countAll: 'Totale: {n}', countOf: 'Totale: {n} di {all}', partialShort: 'parz.', tipGames: 'Vedi le partite di questo quiz', tipHomework: 'Vedi i compiti di questo quiz', placeholder: 'Filtra per quiz o autore', none: 'Nessun risultato per il filtro.', only: 'Solo il quiz «{name}»', all: 'Mostra tutti' },
    pt: { quizWord: 'Questionário', countAll: 'Total: {n}', countOf: 'Total: {n} de {all}', partialShort: 'parc.', tipGames: 'Ver os jogos deste quiz', tipHomework: 'Ver os trabalhos deste quiz', placeholder: 'Filtrar por quiz ou autor', none: 'Nenhum resultado corresponde ao filtro.', only: 'Apenas o quiz «{name}»', all: 'Ver todos' },
    bg: { quizWord: 'Въпросник', countAll: 'Общо: {n}', countOf: 'Общо: {n} от {all}', partialShort: 'част.', tipGames: 'Виж игрите на този куиз', tipHomework: 'Виж домашните на този куиз', placeholder: 'Филтър по куиз или автор', none: 'Няма резултати за филтъра.', only: 'Само куизът „{name}“', all: 'Покажи всички' },
    ar: { quizWord: 'الاختبار', countAll: 'المجموع: {n}', countOf: 'المجموع: {n} من {all}', partialShort: 'جزئ.', tipGames: 'عرض ألعاب هذا الاختبار', tipHomework: 'عرض واجبات هذا الاختبار', placeholder: 'تصفية حسب الاختبار أو المؤلف', none: 'لا توجد نتائج مطابقة للتصفية.', only: 'يُعرض الاختبار «{name}» فقط', all: 'عرض الكل' },
    fr: { quizWord: 'Questionnaire', countAll: 'Total : {n}', countOf: 'Total : {n} sur {all}', partialShort: 'part.', tipGames: 'Voir les parties de ce quiz', tipHomework: 'Voir les devoirs de ce quiz', placeholder: 'Filtrer par quiz ou auteur', none: 'Aucun résultat pour ce filtre.', only: 'Uniquement le quiz « {name} »', all: 'Tout afficher' },
    ca: { quizWord: 'Qüestionari', countAll: 'Total: {n}', countOf: 'Total: {n} de {all}', partialShort: 'parc.', tipGames: 'Veure les partides d\'aquest qüestionari', tipHomework: 'Veure els deures d\'aquest qüestionari', placeholder: 'Filtra per qüestionari o autor', none: 'Cap resultat coincideix amb el filtre.', only: 'Només el qüestionari «{name}»', all: 'Veure tots' },
    va: { quizWord: 'Qüestionari', countAll: 'Total: {n}', countOf: 'Total: {n} de {all}', partialShort: 'parc.', tipGames: 'Vore les partides d\'este qüestionari', tipHomework: 'Vore els deures d\'este qüestionari', placeholder: 'Filtra per qüestionari o autor', none: 'Cap resultat coincideix amb el filtre.', only: 'Només el qüestionari «{name}»', all: 'Vore tots' }
};
function eduhootQfText(key){
    var current = (typeof lang === 'string' && lang) || document.documentElement.lang || 'es';
    var chain = current === 'va' ? ['va', 'ca', 'es'] : [current, 'en', 'es'];
    for(var i = 0; i < chain.length; i++){ var d = EDUHOOT_QF_TEXTS[chain[i]]; if(d && d[key]) return d[key]; }
    return key;
}
// Palabra «quiz» en el idioma de la interfaz (cuestionario, qüestionari…), para «Cuestionario #146».
function eduhootQuizWord(){ return eduhootQfText('quizWord'); }
// Textos de las correcciones de administración (cambiar nombre, quitar participantes e intentos), en los 10 idiomas.
var EDUHOOT_ADMIN_TEXTS = {
    es: { renameTip: 'Cambiar el nombre', renameTitle: 'Cambiar el nombre', renamePrompt: 'Nuevo nombre para «{name}» (de 1 a 30 caracteres). Se cambia en todo el registro.', renameOk: 'Cambiar', deleteTip: 'Quitar del registro', deleteGameConfirm: '¿Quitar a «{name}» del informe de esta partida? No se puede deshacer.', deleteStudentConfirm: '¿Quitar a «{name}» con todos sus intentos? No se puede deshacer.', deleteAttemptTip: 'Quitar este intento', deleteAttemptConfirm: '¿Quitar el intento {n} de «{name}»? Los siguientes se renumeran. No se puede deshacer.', deleteOk: 'Quitar', cancel: 'Cancelar', errBadName: 'El nombre no es válido: de 1 a 30 caracteres.', errTaken: 'Ya hay un participante con ese nombre.', errGeneric: 'No se pudo guardar el cambio.' },
    en: { renameTip: 'Change the name', renameTitle: 'Change the name', renamePrompt: 'New name for “{name}” (1 to 30 characters). It changes across the whole record.', renameOk: 'Change', deleteTip: 'Remove from the record', deleteGameConfirm: 'Remove “{name}” from this game’s report? This cannot be undone.', deleteStudentConfirm: 'Remove “{name}” with all their attempts? This cannot be undone.', deleteAttemptTip: 'Remove this attempt', deleteAttemptConfirm: 'Remove attempt {n} of “{name}”? The following ones are renumbered. This cannot be undone.', deleteOk: 'Remove', cancel: 'Cancel', errBadName: 'The name is not valid: 1 to 30 characters.', errTaken: 'There is already a participant with that name.', errGeneric: 'The change could not be saved.' },
    de: { renameTip: 'Namen ändern', renameTitle: 'Namen ändern', renamePrompt: 'Neuer Name für „{name}“ (1 bis 30 Zeichen). Er wird im gesamten Protokoll geändert.', renameOk: 'Ändern', deleteTip: 'Aus dem Protokoll entfernen', deleteGameConfirm: '„{name}“ aus dem Bericht dieses Spiels entfernen? Das kann nicht rückgängig gemacht werden.', deleteStudentConfirm: '„{name}“ mit allen Versuchen entfernen? Das kann nicht rückgängig gemacht werden.', deleteAttemptTip: 'Diesen Versuch entfernen', deleteAttemptConfirm: 'Versuch {n} von „{name}“ entfernen? Die folgenden werden neu nummeriert. Das kann nicht rückgängig gemacht werden.', deleteOk: 'Entfernen', cancel: 'Abbrechen', errBadName: 'Der Name ist ungültig: 1 bis 30 Zeichen.', errTaken: 'Es gibt bereits einen Teilnehmer mit diesem Namen.', errGeneric: 'Die Änderung konnte nicht gespeichert werden.' },
    it: { renameTip: 'Cambia il nome', renameTitle: 'Cambia il nome', renamePrompt: 'Nuovo nome per «{name}» (da 1 a 30 caratteri). Cambia in tutto il registro.', renameOk: 'Cambia', deleteTip: 'Rimuovi dal registro', deleteGameConfirm: 'Rimuovere «{name}» dal rapporto di questa partita? Non si può annullare.', deleteStudentConfirm: 'Rimuovere «{name}» con tutti i suoi tentativi? Non si può annullare.', deleteAttemptTip: 'Rimuovi questo tentativo', deleteAttemptConfirm: 'Rimuovere il tentativo {n} di «{name}»? I successivi vengono rinumerati. Non si può annullare.', deleteOk: 'Rimuovi', cancel: 'Annulla', errBadName: 'Il nome non è valido: da 1 a 30 caratteri.', errTaken: 'Esiste già un partecipante con questo nome.', errGeneric: 'Non è stato possibile salvare la modifica.' },
    pt: { renameTip: 'Mudar o nome', renameTitle: 'Mudar o nome', renamePrompt: 'Novo nome para «{name}» (de 1 a 30 caracteres). Muda em todo o registo.', renameOk: 'Mudar', deleteTip: 'Retirar do registo', deleteGameConfirm: 'Retirar «{name}» do relatório desta partida? Não se pode desfazer.', deleteStudentConfirm: 'Retirar «{name}» com todas as suas tentativas? Não se pode desfazer.', deleteAttemptTip: 'Retirar esta tentativa', deleteAttemptConfirm: 'Retirar a tentativa {n} de «{name}»? As seguintes são renumeradas. Não se pode desfazer.', deleteOk: 'Retirar', cancel: 'Cancelar', errBadName: 'O nome não é válido: de 1 a 30 caracteres.', errTaken: 'Já existe um participante com esse nome.', errGeneric: 'Não foi possível guardar a alteração.' },
    bg: { renameTip: 'Промяна на името', renameTitle: 'Промяна на името', renamePrompt: 'Ново име за «{name}» (от 1 до 30 знака). Променя се във всички записи.', renameOk: 'Промени', deleteTip: 'Премахване от записа', deleteGameConfirm: 'Да се премахне ли «{name}» от отчета на тази игра? Не може да се отмени.', deleteStudentConfirm: 'Да се премахне ли «{name}» с всичките му опити? Не може да се отмени.', deleteAttemptTip: 'Премахване на този опит', deleteAttemptConfirm: 'Да се премахне ли опит {n} на «{name}»? Следващите се преномерират. Не може да се отмени.', deleteOk: 'Премахни', cancel: 'Отказ', errBadName: 'Името не е валидно: от 1 до 30 знака.', errTaken: 'Вече има участник с това име.', errGeneric: 'Промяната не можа да бъде запазена.' },
    ar: { renameTip: 'تغيير الاسم', renameTitle: 'تغيير الاسم', renamePrompt: 'اسم جديد لـ «{name}» (من 1 إلى 30 حرفًا). يتغير في السجل كله.', renameOk: 'تغيير', deleteTip: 'حذف من السجل', deleteGameConfirm: 'هل تريد حذف «{name}» من تقرير هذه اللعبة؟ لا يمكن التراجع.', deleteStudentConfirm: 'هل تريد حذف «{name}» مع جميع محاولاته؟ لا يمكن التراجع.', deleteAttemptTip: 'حذف هذه المحاولة', deleteAttemptConfirm: 'هل تريد حذف المحاولة {n} لـ «{name}»؟ تتم إعادة ترقيم المحاولات التالية. لا يمكن التراجع.', deleteOk: 'حذف', cancel: 'إلغاء', errBadName: 'الاسم غير صالح: من 1 إلى 30 حرفًا.', errTaken: 'يوجد مشارك بهذا الاسم بالفعل.', errGeneric: 'تعذّر حفظ التغيير.' },
    fr: { renameTip: 'Changer le nom', renameTitle: 'Changer le nom', renamePrompt: 'Nouveau nom pour « {name} » (de 1 à 30 caractères). Il change dans tout le registre.', renameOk: 'Changer', deleteTip: 'Retirer du registre', deleteGameConfirm: 'Retirer « {name} » du rapport de cette partie ? Action irréversible.', deleteStudentConfirm: 'Retirer « {name} » avec toutes ses tentatives ? Action irréversible.', deleteAttemptTip: 'Retirer cette tentative', deleteAttemptConfirm: 'Retirer la tentative {n} de « {name} » ? Les suivantes sont renumérotées. Action irréversible.', deleteOk: 'Retirer', cancel: 'Annuler', errBadName: 'Le nom n’est pas valide : de 1 à 30 caractères.', errTaken: 'Un participant porte déjà ce nom.', errGeneric: 'La modification n’a pas pu être enregistrée.' },
    ca: { renameTip: 'Canviar el nom', renameTitle: 'Canviar el nom', renamePrompt: 'Nou nom per a «{name}» (d’1 a 30 caràcters). Es canvia en tot el registre.', renameOk: 'Canviar', deleteTip: 'Llevar del registre', deleteGameConfirm: 'Voleu llevar «{name}» de l’informe d’esta partida? No es pot desfer.', deleteStudentConfirm: 'Voleu llevar «{name}» amb tots els seus intents? No es pot desfer.', deleteAttemptTip: 'Llevar este intent', deleteAttemptConfirm: 'Voleu llevar l’intent {n} de «{name}»? Els següents es tornen a numerar. No es pot desfer.', deleteOk: 'Llevar', cancel: 'Cancel·lar', errBadName: 'El nom no és vàlid: d’1 a 30 caràcters.', errTaken: 'Ja hi ha un participant amb eixe nom.', errGeneric: 'No s’ha pogut guardar el canvi.' },
    va: { renameTip: 'Canviar el nom', renameTitle: 'Canviar el nom', renamePrompt: 'Nou nom per a «{name}» (d’1 a 30 caràcters). Es canvia en tot el registre.', renameOk: 'Canviar', deleteTip: 'Llevar del registre', deleteGameConfirm: 'Voleu llevar «{name}» de l’informe d’esta partida? No es pot desfer.', deleteStudentConfirm: 'Voleu llevar «{name}» amb tots els seus intents? No es pot desfer.', deleteAttemptTip: 'Llevar este intent', deleteAttemptConfirm: 'Voleu llevar l’intent {n} de «{name}»? Els següents es tornen a numerar. No es pot desfer.', deleteOk: 'Llevar', cancel: 'Cancel·lar', errBadName: 'El nom no és vàlid: d’1 a 30 caràcters.', errTaken: 'Ja hi ha un participant amb eixe nom.', errGeneric: 'No s’ha pogut guardar el canvi.' }
};
function eduhootAdminText(key, vars){
    var current = (typeof lang === 'string' && lang) || document.documentElement.lang || 'es';
    var chain = current === 'va' ? ['va', 'ca', 'es'] : [current, 'en', 'es'];
    var text = key;
    for(var i = 0; i < chain.length; i++){ var d = EDUHOOT_ADMIN_TEXTS[chain[i]]; if(d && d[key]){ text = d[key]; break; } }
    Object.keys(vars || {}).forEach(function(k){ text = text.split('{' + k + '}').join(vars[k]); });
    return text;
}
// Petición de administración (PATCH/DELETE) → { ok } o { error }.
function eduhootAdminRequest(method, url, body){
    var options = { method: method, credentials: 'include' };
    if(body){ options.headers = { 'Content-Type': 'application/json' }; options.body = JSON.stringify(body); }
    return fetch(url, options)
        .then(function(res){ return res.json().catch(function(){ return {}; }).then(function(data){ return res.ok ? { ok: true } : { error: data.error || 'error' }; }); })
        .catch(function(){ return { error: 'error' }; });
}
// Diálogos con el estilo del proyecto (EduhootDialog): nuevo nombre, confirmación y aviso de error.
function eduhootAdminAsk(name){
    EduhootDialog.setLabels({ ok: eduhootAdminText('renameOk'), cancel: eduhootAdminText('cancel') });
    return EduhootDialog.prompt(eduhootAdminText('renamePrompt', { name: name }), { title: eduhootAdminText('renameTitle'), value: name, maxLength: 30 });
}
function eduhootAdminConfirm(textKey, vars){
    EduhootDialog.setLabels({ ok: eduhootAdminText('deleteOk'), cancel: eduhootAdminText('cancel') });
    return EduhootDialog.confirm(eduhootAdminText(textKey, vars), { okLabel: eduhootAdminText('deleteOk') });
}
function eduhootAdminFail(error){
    EduhootDialog.setLabels({ ok: 'OK', cancel: eduhootAdminText('cancel') });
    return EduhootDialog.alert(eduhootAdminText(error === 'bad-name' ? 'errBadName' : error === 'name-taken' ? 'errTaken' : 'errGeneric'), { tone: 'error' });
}

// Filtro por quiz de la lista (?quizId=…&quizName=…), usado por el enlace «Ver partidas / Ver deberes» del detalle del quiz.
function eduhootReadQuizFilter(){
    var params = new URLSearchParams(window.location.search);
    var id = (params.get('quizId') || '').trim();
    return id ? { id: id, name: params.get('quizName') || '' } : null;
}
// Pasa de «?all=1» a «?all=1&quizId=…» según corresponda.
function eduhootListQuery(showAll, filter){
    var q = [];
    if(showAll) q.push('all=1');
    if(filter) q.push('quizId=' + encodeURIComponent(filter.id));
    return q.length ? '?' + q.join('&') : '';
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
// Mismas opciones de «Por página» que la biblioteca y el resto de paginadores.
var EDUHOOT_PAGE_SIZES = [6, 12, 24, 48, 96];
function eduhootReadSizeChoice(key){
    try{
        var v = localStorage.getItem('eduhoot-pagesize-' + key) || EDUHOOT_DEFAULT_PAGE_SIZE;
        if(v === 'auto' || EDUHOOT_PAGE_SIZES.indexOf(Number(v)) !== -1) return v;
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
// Filtro «quiz o autor»: el mismo en «Partidas» y «Deberes», recordado mientras dure la pestaña.
// Si se llega desde un enlace (p. ej. «Ver partidas» del detalle de un quiz), la lista ya viene filtrada por ese quiz:
// no se arrastra el texto de antes (que podría vaciarla). Al recargar la página, el texto se conserva.
function eduhootReadFilterText(){
    try{
        if(eduhootReadQuizFilter()){
            var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
            if(!nav || nav.type !== 'reload'){ sessionStorage.removeItem('eduhoot-list-filter'); return ''; }
        }
        return sessionStorage.getItem('eduhoot-list-filter') || '';
    }catch(e){ return ''; }
}
function eduhootSaveFilterText(text){
    try{ if(text) sessionStorage.setItem('eduhoot-list-filter', text); else sessionStorage.removeItem('eduhoot-list-filter'); }catch(e){}
}
function eduhootSaveSizeChoice(key, v){
    try{ localStorage.setItem('eduhoot-pagesize-' + key, v); }catch(e){}
}

// Mixin de Vue: paginació de `list` amb el mateix comportament que la biblioteca.
// La pàgina ha de definir al seu data(): `listKey` (nom de les preferències), `list`, i les
// preferències llegides amb eduhootReadView/eduhootReadSizeChoice/eduhootReadCoverLevel.
var EduhootListMixin = {
    watch: {
        page: function(n){ if(this.listKey) eduhootSavePage(this.listKey, n); },
        filterText: function(text){ this.page = 1; eduhootSaveFilterText(text); }
    },
    // Valors per defecte; cada pàgina fixa `listKey`, `list`, `view`, `pageSizeChoice` i `coverLevel` al seu data().
    data: function(){
        return {
            page: 1, pageSizeChoice: 'auto', listView: 'cards',
            viewH: window.innerHeight, areaTop: 0, rowPx: 52, chromeH: 260, cols: 1,
            pagerVisible: true, pagerReady: false, coverLevel: 20, quizFilter: eduhootReadQuizFilter(), filterText: eduhootReadFilterText()
        };
    },
    computed: {
        sizes: function(){ return EDUHOOT_PAGE_SIZES; },
        // Elements que caben entre la llista i el borde inferior de la finestra (tarjetes: files × columnes).
        fitItems: function(){
            var avail = this.viewH - this.areaTop - this.chromeH;
            var rows = Math.max(1, Math.floor(avail / this.rowPx));
            return this.listView === 'cards' ? Math.max(this.cols, rows * this.cols) : Math.max(3, Math.min(40, rows));
        },
        pageSize: function(){
            return this.pageSizeChoice === 'auto' ? this.fitItems : Number(this.pageSizeChoice);
        },
        // Lista tras el filtro de texto (nombre del quiz, título del deber o autor), sin acentos ni mayúsculas.
        filteredList: function(){
            var norm = function(s){ return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
            var q = norm(this.filterText).trim();
            if(!q) return this.list;
            return this.list.filter(function(x){ return norm(x.quizName + ' ' + (x.title || '') + ' ' + (x.ownerName || '')).indexOf(q) !== -1; });
        },
        totalPages: function(){ return Math.max(1, Math.ceil(this.filteredList.length / this.pageSize)); },
        currentPage: function(){ return Math.max(1, Math.min(this.page, this.totalPages)); },
        pageItems: function(){
            var start = (this.currentPage - 1) * this.pageSize;
            return this.filteredList.slice(start, start + this.pageSize);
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
        // Nombre del quiz filtrado: el de la lista si ya se conoce; si no, el que viaja en el enlace o su id.
        filterName: function(){
            var f = this.quizFilter;
            if(!f) return '';
            var hit = this.list.filter(function(x){ return String(x.quizId) === f.id && x.quizName; })[0];
            return hit ? hit.quizName : (f.name || f.id);
        },
        // «Total: 12» o, con el filtro de texto activo, «Total: 3 de 12»: los elementos que se visualizan.
        countText: function(){
            this.langTick;
            var shown = this.filteredList.length;
            var all = this.list.length;
            return eduhootQfText(shown === all ? 'countAll' : 'countOf').replace('{n}', shown).replace('{all}', all);
        },
        qf: function(key){ this.langTick; return eduhootQfText(key); },
        filterQuizHref: function(){ return this.quizFilter ? '/create/quiz/?id=' + encodeURIComponent(this.quizFilter.id) : ''; },
        // Enlace a la otra lista (partidas ↔ deberes) filtrada por el mismo quiz.
        filterOtherHref: function(kind){
            var f = this.quizFilter;
            if(!f) return '';
            return (kind === 'games' ? '/create/partidas/' : '/create/homework/') + '?quizId=' + encodeURIComponent(f.id) + '&quizName=' + encodeURIComponent(this.filterName());
        },
        filterClearHref: function(){ return window.location.pathname; },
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
            if(v !== 'auto' && EDUHOOT_PAGE_SIZES.indexOf(Number(v)) === -1) return;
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
