// Respuestas del alumnado, comunes a Mis partidas y Mis deberes (detalle de una partida o de un deber):
//  · «Por alumno»: qué contestó cada alumno (y cada intento) en cada pregunta; se puede comparar a todos o ver uno solo.
//  · «Por pregunta»: los intentos de cada participante en una pregunta concreta.
// Datos normalizados: questions [{ number, text, expected }] y people [{ key, name, icon, attempts: [{ no, answers: [{ number, given, result, ms }] }] }].
var EDUHOOT_AX_TEXTS = {
    es: { showCorrect: 'Mostrar la respuesta correcta', fontSize: 'Tamaño de letra', fontAuto: 'Auto (ajustar)', csv: 'Descargar CSV', total: 'Total', pointsPct: 'Puntos (% de acierto)', allQuestions: 'Todas las preguntas', title: 'Respuestas', byStudent: 'Por alumno', byQuestion: 'Por pregunta', student: 'Alumno', allStudents: 'Todos los alumnos (comparar)', question: 'Pregunta', expected: 'Correcta', answer: 'Respuesta', result: 'Resultado', attempt: 'Intento', time: 'Tiempo', none: 'Aún no hay respuestas guardadas.', correct: 'Correcta', partial: 'Parcial', wrong: 'Incorrecta', unanswered: 'Sin responder', poll: 'Encuesta', hint: 'Respuesta dada por cada alumno; el color indica si fue correcta.' },
    en: { showCorrect: 'Show the correct answer', fontSize: 'Font size', fontAuto: 'Auto (fit)', csv: 'Download CSV', total: 'Total', pointsPct: 'Points (% correct)', allQuestions: 'All questions', title: 'Answers', byStudent: 'By student', byQuestion: 'By question', student: 'Student', allStudents: 'All students (compare)', question: 'Question', expected: 'Correct', answer: 'Answer', result: 'Result', attempt: 'Attempt', time: 'Time', none: 'No answers saved yet.', correct: 'Correct', partial: 'Partial', wrong: 'Wrong', unanswered: 'No answer', poll: 'Poll', hint: 'Answer given by each student; the colour shows whether it was correct.' },
    de: { showCorrect: 'Richtige Antwort anzeigen', fontSize: 'Schriftgröße', fontAuto: 'Auto (anpassen)', csv: 'CSV herunterladen', total: 'Gesamt', pointsPct: 'Punkte (% richtig)', allQuestions: 'Alle Fragen', title: 'Antworten', byStudent: 'Nach Schüler', byQuestion: 'Nach Frage', student: 'Schüler', allStudents: 'Alle Schüler (vergleichen)', question: 'Frage', expected: 'Richtig', answer: 'Antwort', result: 'Ergebnis', attempt: 'Versuch', time: 'Zeit', none: 'Noch keine Antworten gespeichert.', correct: 'Richtig', partial: 'Teilweise', wrong: 'Falsch', unanswered: 'Nicht beantwortet', poll: 'Umfrage', hint: 'Antwort jedes Schülers; die Farbe zeigt, ob sie richtig war.' },
    it: { showCorrect: 'Mostra la risposta corretta', fontSize: 'Dimensione del testo', fontAuto: 'Auto (adatta)', csv: 'Scarica CSV', total: 'Totale', pointsPct: 'Punti (% corrette)', allQuestions: 'Tutte le domande', title: 'Risposte', byStudent: 'Per alunno', byQuestion: 'Per domanda', student: 'Alunno', allStudents: 'Tutti gli alunni (confronta)', question: 'Domanda', expected: 'Corretta', answer: 'Risposta', result: 'Risultato', attempt: 'Tentativo', time: 'Tempo', none: 'Nessuna risposta salvata.', correct: 'Corretta', partial: 'Parziale', wrong: 'Sbagliata', unanswered: 'Senza risposta', poll: 'Sondaggio', hint: 'Risposta data da ogni alunno; il colore indica se era corretta.' },
    pt: { showCorrect: 'Mostrar a resposta correta', fontSize: 'Tamanho da letra', fontAuto: 'Auto (ajustar)', csv: 'Descarregar CSV', total: 'Total', pointsPct: 'Pontos (% de acertos)', allQuestions: 'Todas as perguntas', title: 'Respostas', byStudent: 'Por aluno', byQuestion: 'Por pergunta', student: 'Aluno', allStudents: 'Todos os alunos (comparar)', question: 'Pergunta', expected: 'Correta', answer: 'Resposta', result: 'Resultado', attempt: 'Tentativa', time: 'Tempo', none: 'Ainda não há respostas guardadas.', correct: 'Correta', partial: 'Parcial', wrong: 'Errada', unanswered: 'Sem resposta', poll: 'Sondagem', hint: 'Resposta dada por cada aluno; a cor indica se estava correta.' },
    bg: { showCorrect: 'Покажи верния отговор', fontSize: 'Размер на шрифта', fontAuto: 'Авто (напасване)', csv: 'Изтегли CSV', total: 'Общо', pointsPct: 'Точки (% верни)', allQuestions: 'Всички въпроси', title: 'Отговори', byStudent: 'По ученик', byQuestion: 'По въпрос', student: 'Ученик', allStudents: 'Всички ученици (сравнение)', question: 'Въпрос', expected: 'Верен', answer: 'Отговор', result: 'Резултат', attempt: 'Опит', time: 'Време', none: 'Още няма запазени отговори.', correct: 'Верен', partial: 'Частичен', wrong: 'Грешен', unanswered: 'Без отговор', poll: 'Анкета', hint: 'Отговорът на всеки ученик; цветът показва дали е верен.' },
    ar: { showCorrect: 'إظهار الإجابة الصحيحة', fontSize: 'حجم الخط', fontAuto: 'تلقائي (ملاءمة)', csv: 'تنزيل CSV', total: 'المجموع', pointsPct: 'النقاط (نسبة الصواب %)', allQuestions: 'جميع الأسئلة', title: 'الإجابات', byStudent: 'حسب التلميذ', byQuestion: 'حسب السؤال', student: 'التلميذ', allStudents: 'جميع التلاميذ (مقارنة)', question: 'السؤال', expected: 'الصحيحة', answer: 'الإجابة', result: 'النتيجة', attempt: 'المحاولة', time: 'الوقت', none: 'لا توجد إجابات محفوظة بعد.', correct: 'صحيحة', partial: 'جزئية', wrong: 'خاطئة', unanswered: 'دون إجابة', poll: 'استطلاع', hint: 'إجابة كل تلميذ؛ يوضح اللون إن كانت صحيحة.' },
    fr: { showCorrect: 'Afficher la bonne réponse', fontSize: 'Taille du texte', fontAuto: 'Auto (ajuster)', csv: 'Télécharger le CSV', total: 'Total', pointsPct: 'Points (% de réussite)', allQuestions: 'Toutes les questions', title: 'Réponses', byStudent: 'Par élève', byQuestion: 'Par question', student: 'Élève', allStudents: 'Tous les élèves (comparer)', question: 'Question', expected: 'Correcte', answer: 'Réponse', result: 'Résultat', attempt: 'Tentative', time: 'Temps', none: 'Aucune réponse enregistrée.', correct: 'Correcte', partial: 'Partielle', wrong: 'Fausse', unanswered: 'Sans réponse', poll: 'Sondage', hint: 'Réponse donnée par chaque élève ; la couleur indique si elle était correcte.' },
    ca: { showCorrect: 'Mostrar la resposta correcta', fontSize: 'Mida de la lletra', fontAuto: 'Auto (ajustar)', csv: 'Descarregar el CSV', total: 'Total', pointsPct: 'Punts (% d\'encert)', allQuestions: 'Totes les preguntes', title: 'Respostes', byStudent: 'Per alumne', byQuestion: 'Per pregunta', student: 'Alumne', allStudents: 'Tots els alumnes (comparar)', question: 'Pregunta', expected: 'Correcta', answer: 'Resposta', result: 'Resultat', attempt: 'Intent', time: 'Temps', none: 'Encara no hi ha respostes guardades.', correct: 'Correcta', partial: 'Parcial', wrong: 'Incorrecta', unanswered: 'Sense resposta', poll: 'Enquesta', hint: 'Resposta donada per cada alumne; el color indica si va ser correcta.' },
    va: { showCorrect: 'Mostrar la resposta correcta', fontSize: 'Mida de la lletra', fontAuto: 'Auto (ajustar)', csv: 'Descarregar el CSV', total: 'Total', pointsPct: 'Punts (% d\'encert)', allQuestions: 'Totes les preguntes', title: 'Respostes', byStudent: 'Per alumne', byQuestion: 'Per pregunta', student: 'Alumne', allStudents: 'Tots els alumnes (comparar)', question: 'Pregunta', expected: 'Correcta', answer: 'Resposta', result: 'Resultat', attempt: 'Intent', time: 'Temps', none: 'Encara no hi ha respostes guardades.', correct: 'Correcta', partial: 'Parcial', wrong: 'Incorrecta', unanswered: 'Sense resposta', poll: 'Enquesta', hint: 'Resposta donada per cada alumne; el color indica si va ser correcta.' }
};
// Tamaños de letra (en pt) que se pueden elegir; «auto» ajusta a la pantalla (mínimo 9 pt). Se recuerda en la sesión del navegador.
var EDUHOOT_AX_FONTS = [9, 10, 11, 12, 14];
var EDUHOOT_AX_FONT_KEY = 'eduhoot-answers-font';
function eduhootReadAxFont(){
    try{
        var v = sessionStorage.getItem(EDUHOOT_AX_FONT_KEY);
        if(v === 'auto' || EDUHOOT_AX_FONTS.indexOf(Number(v)) !== -1) return v;
    }catch(e){}
    return 'auto';
}
// «Mostrar la respuesta correcta» en «Por pregunta» (apagado por defecto); se recuerda en la sesión del navegador.
var EDUHOOT_AX_CORRECT_KEY = 'eduhoot-answers-show-correct';
function eduhootReadAxCorrect(){
    try{ return sessionStorage.getItem(EDUHOOT_AX_CORRECT_KEY) === '1'; }catch(e){ return false; }
}
var EDUHOOT_AX_ICONS = { correct: '✓', partial: '◐', wrong: '✗', unanswered: '—', poll: '●' };

function eduhootAxText(key){
    var current = (typeof lang === 'string' && lang) || document.documentElement.lang || 'es';
    var chain = current === 'va' ? ['va', 'ca', 'es'] : [current, 'en', 'es'];
    for(var i = 0; i < chain.length; i++){
        var d = EDUHOOT_AX_TEXTS[chain[i]];
        if(d && d[key]) return d[key];
    }
    return key;
}

function eduhootRegisterAnswersExplorer(app){
    app.component('answers-explorer', {
        props: {
            questions: { type: Array, default: function(){ return []; } },
            people: { type: Array, default: function(){ return []; } },
            idPrefix: { type: String, default: 'ax' },
            tick: { type: Number, default: 0 },
            fileBase: { type: String, default: 'respuestas' }
        },
        data: function(){ return { mode: 'students', studentSel: '', questionSel: 'all', sortKey: '', sortDir: 1, fontChoice: eduhootReadAxFont(), fonts: EDUHOOT_AX_FONTS, showCorrect: eduhootReadAxCorrect() }; },
        watch: {
            // Si la pregunta elegida ya no existe, vuelve a «Todas las preguntas».
            questions: function(list){
                var found = list.some(function(q){ return q.number === this.questionSel; }, this);
                if(this.questionSel !== 'all' && !found) this.questionSel = 'all';
            },
            // Solo cuando cambian de verdad las columnas (la página puede recalcular los datos sin que cambien): evita parpadeos al medir.
            columnsKey: function(){ this.fit(); },
            mode: function(){ this.sortKey = ''; this.sortDir = 1; this.fit(); },
            studentSel: function(){ this.sortKey = ''; this.sortDir = 1; },
            questionSel: function(){ this.fit(); },
            showCorrect: function(v){
                try{ sessionStorage.setItem(EDUHOOT_AX_CORRECT_KEY, v ? '1' : '0'); }catch(e){}
                this.fit();
            },
            fontChoice: function(v){
                try{ sessionStorage.setItem(EDUHOOT_AX_FONT_KEY, String(v)); }catch(e){}
                this.fit();
            },
            tick: function(){ this.fit(); }
        },
        mounted: function(){
            this._onResize = this.fit.bind(this);
            window.addEventListener('resize', this._onResize);
            this.fit();
        },
        beforeUnmount: function(){ window.removeEventListener('resize', this._onResize); },
        computed: {
            // Hay algún alumno con varios intentos: entonces cada columna indica el número de intento.
            multi: function(){ return this.people.some(function(p){ return p.attempts.length > 1; }); },
            shownPeople: function(){
                var sel = this.studentSel;
                return sel ? this.people.filter(function(p){ return p.key === sel; }) : this.people;
            },
            columns: function(){
                var multi = this.multi;
                var total = this.questions.length;
                var out = [];
                // «Por alumno» con un alumno elegido: solo sus intentos; «Por pregunta»: todos.
                (this.mode === 'students' ? this.shownPeople : this.people).forEach(function(p){
                    p.attempts.forEach(function(a){
                        var base = (p.icon ? p.icon + ' ' : '') + p.name;
                        out.push({ key: p.key + '#' + a.no, label: multi ? base + ' · #' + a.no : base, byNumber: eduhootAxIndex(a.answers), total: eduhootAxTotal(a, total), value: eduhootAxValue(a) });
                    });
                });
                return out;
            },
            columnsKey: function(){ return this.columns.map(function(c){ return c.key + '|' + c.label; }).join('\n'); },
            allQs: function(){ return this.questionSel === 'all'; },
            // Todas las preguntas: una fila por alumno e intento y una columna por pregunta.
            allRows: function(){
                var total = this.questions.length;
                var out = [];
                this.people.forEach(function(p){
                    p.attempts.forEach(function(a){
                        out.push({ key: p.key + '#' + a.no, name: (p.icon ? p.icon + ' ' : '') + p.name, sortName: p.name, no: a.no, byNumber: eduhootAxIndex(a.answers), total: eduhootAxTotal(a, total), value: eduhootAxValue(a) });
                    });
                });
                return out;
            },
            // «Por alumno» (todos): filas ordenadas por alumno o por total.
            sortedRows: function(){
                var key = this.sortKey;
                if(key !== 'name' && key !== 'total') return this.allRows;
                return eduhootAxSort(this.allRows, this.sortDir, key === 'name' ? function(r){ return r.sortName; } : function(r){ return r.value; });
            },
            // Preguntas (filas de «Por pregunta» y del alumno elegido): ordenadas por #, enunciado o total.
            sortedQuestions: function(){
                var key = this.sortKey;
                if(key !== 'number' && key !== 'text' && key !== 'total') return this.questions;
                var ratios = this.questionRatios;
                var pick = key === 'number' ? function(q){ return q.number; } : key === 'text' ? function(q){ return q.text || ''; } : function(q){ return ratios[q.number]; };
                return eduhootAxSort(this.questions, this.sortDir, pick);
            },
            // Total de cada pregunta: respuestas correctas sobre las filas (alumno e intento), con su porcentaje.
            // Filas sobre las que se cuentan los aciertos de cada pregunta: los alumnos e intentos que se están viendo.
            totalsRows: function(){ return this.mode === 'students' && !this.studentSel ? this.allRows : this.columns; },
            questionTotals: function(){
                var rows = this.totalsRows;
                var out = {};
                this.questions.forEach(function(q){
                    var ok = 0;
                    var partial = 0;
                    rows.forEach(function(r){
                        var a = r.byNumber[q.number];
                        if(!a) return;
                        if(a.result === 'correct') ok += 1;
                        else if(a.result === 'partial'){ partial += 1; ok += Number(a.ratio) || 0; }
                    });
                    out[q.number] = eduhootPctW(ok, rows.length, partial);
                });
                return out;
            },
            // Proporción de acierto de cada pregunta (para ordenar por su total).
            questionRatios: function(){
                var rows = this.totalsRows;
                var out = {};
                this.questions.forEach(function(q){
                    var ok = 0;
                    rows.forEach(function(r){
                        var a = r.byNumber[q.number];
                        if(a && a.result === 'correct') ok += 1;
                        else if(a && a.result === 'partial') ok += Number(a.ratio) || 0;
                    });
                    out[q.number] = rows.length ? ok / rows.length : 0;
                });
                return out;
            },
            currentQuestion: function(){
                if(this.questionSel === 'all') return null;
                var n = this.questionSel || (this.questions[0] && this.questions[0].number);
                return this.questions.filter(function(q){ return q.number === n; })[0] || null;
            },
            // Intentos de todos los participantes en la pregunta elegida.
            questionRows: function(){
                var q = this.currentQuestion;
                if(!q) return [];
                var out = [];
                this.people.forEach(function(p){
                    p.attempts.forEach(function(a){
                        var ans = eduhootAxIndex(a.answers)[q.number];
                        out.push({ key: p.key + '#' + a.no, name: (p.icon ? p.icon + ' ' : '') + p.name, no: a.no, answer: ans || null });
                    });
                });
                return out;
            }
        },
        methods: {
            x: function(key){ this.tick; return eduhootAxText(key); },
            // Si las columnas de alumnos no caben en la pantalla, se abrevian (icono o dos primeras letras).
            // Que quepa en pantalla: se reduce la letra hasta 9 pt (12 px); si aun así no cabe, queda la barra de desplazamiento horizontal.
            fit: function(){
                var self = this;
                this.$nextTick(function(){
                    var wrap = self.$el && self.$el.querySelector ? self.$el.querySelector('.ax-wrap') : null;
                    if(!wrap) return;
                    var overflow = function(){ return wrap.scrollWidth > wrap.clientWidth + 1; };
                    // Tamaño elegido a mano: se respeta tal cual (con barra de desplazamiento si no cabe).
                    if(self.fontChoice !== 'auto'){ wrap.style.fontSize = (Number(self.fontChoice) * 4 / 3) + 'px'; return; }
                    wrap.style.fontSize = '';
                    var sizes = [13, 12.5, 12];
                    for(var k = 0; k < sizes.length && overflow(); k++) wrap.style.fontSize = sizes[k] + 'px';
                });
            },
            // Descarga de lo que se está viendo (tabla actual) en CSV con «;», como el resto de informes.
            csvRows: function(){
                var self = this;
                var cellText = function(a){ return a && a.given ? a.given + ' (' + self.x(a.result) + ')' : self.x('unanswered'); };
                var colLabels = this.columns.map(function(c){ return c.label; });
                var rows = [];
                if(this.mode === 'students' && !this.studentSel){
                    rows.push([this.x('student')].concat(this.multi ? [this.x('attempt')] : [], [this.x('total')], this.questions.map(function(q){ return '#' + q.number; })));
                    if(this.showCorrect) rows.push([this.x('expected')].concat(this.multi ? [''] : [], [''], this.questions.map(function(q){ return q.expected || ''; })));
                    this.sortedRows.forEach(function(r){
                        rows.push([r.name].concat(self.multi ? ['#' + r.no] : [], [r.total], self.questions.map(function(q){ return cellText(r.byNumber[q.number]); })));
                    });
                    rows.push([this.x('total')].concat(this.multi ? [''] : [], [''], this.questions.map(function(q){ return self.questionTotals[q.number]; })));
                } else if(this.mode === 'students'){
                    rows.push(['#', this.x('question'), this.x('total')].concat(this.showCorrect ? [this.x('expected')] : [], colLabels));
                    this.sortedQuestions.forEach(function(q){
                        rows.push([q.number, q.text || '', self.questionTotals[q.number]].concat(self.showCorrect ? [q.expected || ''] : [], self.columns.map(function(c){ return cellText(self.cell(c, q)); })));
                    });
                    rows.push([this.x('total'), '', ''].concat(this.showCorrect ? [''] : [], this.columns.map(function(c){ return c.total; })));
                } else if(this.allQs){
                    rows.push(['#', this.x('question'), this.x('total')].concat(this.showCorrect ? [this.x('expected')] : [], colLabels));
                    this.sortedQuestions.forEach(function(q){
                        rows.push([q.number, q.text || '', self.questionTotals[q.number]].concat(self.showCorrect ? [q.expected || ''] : [], self.columns.map(function(c){ return cellText(self.cell(c, q)); })));
                    });
                    rows.push([this.x('total'), '', ''].concat(this.showCorrect ? [''] : [], this.columns.map(function(c){ return c.total; })));
                } else {
                    rows.push([this.x('student')].concat(this.multi ? [this.x('attempt')] : [], [this.x('answer'), this.x('result'), this.x('time')]));
                    this.questionRows.forEach(function(r){
                        rows.push([r.name].concat(self.multi ? ['#' + r.no] : [], [r.answer ? r.answer.given : '', self.x(r.answer ? r.answer.result : 'unanswered'), r.answer && r.answer.ms !== null && r.answer.ms !== undefined ? Math.round(r.answer.ms / 100) / 10 : '']));
                    });
                    if(this.currentQuestion) rows.push([this.x('total')].concat(this.multi ? [''] : [], [this.questionTotals[this.currentQuestion.number], '', '']));
                }
                return rows;
            },
            downloadCsv: function(){
                var esc = function(v){
                    var str = String(v === undefined || v === null ? '' : v);
                    return /[;"\n]/.test(str) ? '"' + str.replace(/"/g, '""') + '"' : str;
                };
                var text = '\ufeff' + this.csvRows().map(function(r){ return r.map(esc).join(';'); }).join('\n') + '\n';
                var url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
                var a = document.createElement('a');
                a.href = url;
                a.download = (this.fileBase || 'respuestas') + '-' + (this.mode === 'students' ? 'alumnos' : 'preguntas') + '.csv';
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
            },
            icon: function(result){ return EDUHOOT_AX_ICONS[result] || ''; },
            cell: function(col, q){ return col.byNumber[q.number] || null; },
            // Tooltip de una celda: quién es, qué respondió y si fue correcto.
            tip: function(who, a){
                var result = this.x(a ? a.result : 'unanswered');
                return who + ': ' + (a && a.given ? a.given : this.x('unanswered')) + (a && a.given ? ' (' + result + ')' : '');
            },
            sortBy: function(key){
                if(this.sortKey === key) this.sortDir = -this.sortDir;
                else { this.sortKey = key; this.sortDir = 1; }
            },
            sortClass: function(key){ return this.sortKey === key ? (this.sortDir === 1 ? 'is-asc' : 'is-desc') : ''; },
            sortState: function(key){ return this.sortKey === key ? (this.sortDir === 1 ? 'ascending' : 'descending') : 'none'; },
            resultOf: function(a){ return a ? a.result : 'unanswered'; },
            expectedTip: function(q){ return q.expected ? this.x('expected') + ': ' + q.expected : null; },
            given: function(a){ return a && a.given ? a.given : ''; },
            seconds: function(a){ return a && a.ms !== null && a.ms !== undefined ? (Math.round(a.ms / 100) / 10) + ' s' : '—'; },
            qText: function(q){ return (q.number + '. ' + (q.text || '')).trim(); }
        },
        template: `<section class="ax" :id="idPrefix" aria-live="polite">
            <h3 class="ax-title">{{ x('title') }}</h3>
            <p v-if="!people.length || !questions.length" class="hw-muted">{{ x('none') }}</p>
            <template v-else>
            <div class="ax-tabs" role="group">
                <button type="button" :id="idPrefix + '-tab-students'" class="btn btn-small" :class="mode === 'students' ? 'btn-primary' : 'btn-ghost'" :aria-pressed="String(mode === 'students')" @click="mode = 'students'">{{ x('byStudent') }}</button>
                <button type="button" :id="idPrefix + '-tab-questions'" class="btn btn-small" :class="mode === 'questions' ? 'btn-primary' : 'btn-ghost'" :aria-pressed="String(mode === 'questions')" @click="mode = 'questions'">{{ x('byQuestion') }}</button>
                <label class="ax-font">{{ x('fontSize') }} <select :id="idPrefix + '-font'" v-model="fontChoice"><option value="auto">{{ x('fontAuto') }}</option><option v-for="n in fonts" :key="n" :value="String(n)">{{ n }} pt</option></select></label>
                <button type="button" :id="idPrefix + '-csv'" class="btn btn-primary btn-small pt-csv hw-csv ax-csv" :title="x('csv')" @click="downloadCsv"><span class="lp-txt">{{ x('csv') }}</span><span class="lp-ico" aria-hidden="true">⬇</span></button>
            </div>
            <div v-if="mode === 'students'">
                <label class="ax-pick">{{ x('student') }} <select :id="idPrefix + '-student'" v-model="studentSel"><option value="">{{ x('allStudents') }}</option><option v-for="p in people" :key="p.key" :value="p.key">{{ (p.icon ? p.icon + ' ' : '') + p.name }}</option></select></label>
                <label class="ax-showcorrect"><input type="checkbox" :id="idPrefix + '-showcorrect'" v-model="showCorrect"> {{ x('showCorrect') }}</label>
                <p class="hw-muted ax-hint">{{ x('hint') }}</p>
                <div v-if="!studentSel" class="ax-wrap"><table class="ax-table" :id="idPrefix + '-students'">
                    <thead><tr><th :aria-sort="sortState('name')"><button type="button" class="hw-sort" :class="sortClass('name')" @click="sortBy('name')">{{ x('student') }}</button></th><th v-if="multi">{{ x('attempt') }}</th><th :title="x('pointsPct')" :aria-sort="sortState('total')"><button type="button" class="hw-sort" :class="sortClass('total')" @click="sortBy('total')">{{ x('total') }}</button></th><th v-for="q in questions" :key="q.number" class="ax-qhead" :title="q.text || null"><b>#{{ q.number }}</b> {{ q.text }}</th></tr></thead>
                    <tbody>
                        <tr v-if="showCorrect" class="ax-exp-row"><td>{{ x('expected') }}</td><td v-if="multi"></td><td></td><td v-for="q in questions" :key="q.number" class="ax-exp">{{ q.expected || '—' }}</td></tr>
                        <tr v-for="r in sortedRows" :key="r.key"><td>{{ r.name }}</td><td v-if="multi">#{{ r.no }}</td><td class="ax-tot">{{ r.total }}</td>
                            <td v-for="q in questions" :key="q.number" class="ax-cell" :class="'is-' + resultOf(r.byNumber[q.number])" :title="tip(multi ? r.name + ' · #' + r.no : r.name, r.byNumber[q.number])"><span class="ax-ico" aria-hidden="true">{{ icon(resultOf(r.byNumber[q.number])) }}</span> {{ given(r.byNumber[q.number]) }}<span class="ax-sr"> ({{ x(resultOf(r.byNumber[q.number])) }})</span></td></tr>
                    </tbody>
                    <tfoot><tr class="ax-total"><th :colspan="multi ? 2 : 1">{{ x('total') }}</th><td></td><td v-for="q in questions" :key="q.number" :title="x('correct')">{{ questionTotals[q.number] }}</td></tr></tfoot>
                </table></div>
                <div v-else class="ax-wrap"><table class="ax-table" :id="idPrefix + '-student-one'">
                    <thead><tr><th :aria-sort="sortState('number')"><button type="button" class="hw-sort" :class="sortClass('number')" @click="sortBy('number')">#</button></th><th :aria-sort="sortState('text')"><button type="button" class="hw-sort" :class="sortClass('text')" @click="sortBy('text')">{{ x('question') }}</button></th><th :title="x('correct')" :aria-sort="sortState('total')"><button type="button" class="hw-sort" :class="sortClass('total')" @click="sortBy('total')">{{ x('total') }}</button></th><th v-if="showCorrect">{{ x('expected') }}</th><th v-for="c in columns" :key="c.key" :title="c.label">{{ c.label }}</th></tr></thead>
                    <tbody><tr v-for="q in sortedQuestions" :key="q.number"><td>{{ q.number }}</td><td class="ax-q" :title="expectedTip(q)">{{ q.text || '—' }}</td><td class="ax-tot">{{ questionTotals[q.number] }}</td><td v-if="showCorrect" class="ax-exp">{{ q.expected || '—' }}</td>
                        <td v-for="c in columns" :key="c.key" class="ax-cell" :class="'is-' + resultOf(cell(c, q))" :title="tip(c.label, cell(c, q))"><span class="ax-ico" aria-hidden="true">{{ icon(resultOf(cell(c, q))) }}</span> {{ given(cell(c, q)) }}<span class="ax-sr"> ({{ x(resultOf(cell(c, q))) }})</span></td></tr></tbody>
                    <tfoot><tr class="ax-total"><th :colspan="showCorrect ? 4 : 3">{{ x('total') }}</th><td v-for="c in columns" :key="c.key" :title="x('pointsPct')">{{ c.total }}</td></tr></tfoot>
                </table></div>
            </div>
            <div v-else>
                <label class="ax-pick">{{ x('question') }} <select :id="idPrefix + '-question'" v-model.number="questionSel"><option value="all">{{ x('allQuestions') }}</option><option v-for="q in questions" :key="q.number" :value="q.number">{{ qText(q) }}</option></select></label>
                <label class="ax-showcorrect"><input type="checkbox" :id="idPrefix + '-showcorrect'" v-model="showCorrect"> {{ x('showCorrect') }}</label>
                <div v-if="allQs" class="ax-wrap"><table class="ax-table" :id="idPrefix + '-questions'">
                    <thead><tr><th :aria-sort="sortState('number')"><button type="button" class="hw-sort" :class="sortClass('number')" @click="sortBy('number')">#</button></th><th :aria-sort="sortState('text')"><button type="button" class="hw-sort" :class="sortClass('text')" @click="sortBy('text')">{{ x('question') }}</button></th><th :title="x('correct')" :aria-sort="sortState('total')"><button type="button" class="hw-sort" :class="sortClass('total')" @click="sortBy('total')">{{ x('total') }}</button></th><th v-if="showCorrect">{{ x('expected') }}</th><th v-for="c in columns" :key="c.key" :title="c.label">{{ c.label }}</th></tr></thead>
                    <tbody><tr v-for="q in sortedQuestions" :key="q.number"><td>{{ q.number }}</td><td class="ax-q" :title="expectedTip(q)">{{ q.text || '—' }}</td><td class="ax-tot">{{ questionTotals[q.number] }}</td><td v-if="showCorrect" class="ax-exp">{{ q.expected || '—' }}</td>
                        <td v-for="c in columns" :key="c.key" class="ax-cell" :class="'is-' + resultOf(cell(c, q))" :title="tip(c.label, cell(c, q))"><span class="ax-ico" aria-hidden="true">{{ icon(resultOf(cell(c, q))) }}</span> {{ given(cell(c, q)) }}<span class="ax-sr"> ({{ x(resultOf(cell(c, q))) }})</span></td></tr></tbody>
                    <tfoot><tr class="ax-total"><th colspan="2">{{ x('total') }}</th><td></td><td v-if="showCorrect"></td><td v-for="c in columns" :key="c.key" :title="x('pointsPct')">{{ c.total }}</td></tr></tfoot>
                </table></div>
                <template v-else>
                    <p v-if="currentQuestion && showCorrect" class="ax-exp-line"><b>{{ x('expected') }}:</b> {{ currentQuestion.expected || '—' }}</p>
                    <div class="ax-wrap"><table class="ax-table" :id="idPrefix + '-byq'">
                        <thead><tr><th>{{ x('student') }}</th><th v-if="multi">{{ x('attempt') }}</th><th>{{ x('answer') }}</th><th>{{ x('result') }}</th><th>{{ x('time') }}</th></tr></thead>
                        <tbody><tr v-for="r in questionRows" :key="r.key"><td>{{ r.name }}</td><td v-if="multi">#{{ r.no }}</td>
                            <td class="ax-cell" :class="'is-' + resultOf(r.answer)">{{ given(r.answer) }}</td>
                            <td class="ax-cell" :class="'is-' + resultOf(r.answer)"><span class="ax-ico" aria-hidden="true">{{ icon(resultOf(r.answer)) }}</span> {{ x(resultOf(r.answer)) }}</td>
                            <td>{{ seconds(r.answer) }}</td></tr></tbody>
                        <tfoot v-if="currentQuestion"><tr class="ax-total"><th :colspan="multi ? 2 : 1">{{ x('total') }}</th><td colspan="3" :title="x('correct')">{{ questionTotals[currentQuestion.number] }}</td></tr></tfoot>
                    </table></div>
                </template>
            </div>
            </template></section>`
    });
}

// Respuestas de un intento indexadas por número de pregunta.
function eduhootAxIndex(answers){
    var map = {};
    (answers || []).forEach(function(a){ map[a.number] = a; });
    return map;
}

// Valor numérico de un intento para ordenar: puntos si los hay y, si no, aciertos con los parciales por su valor.
function eduhootAxValue(attempt){
    var w = eduhootAxWeighted(attempt.answers);
    var score = Number(attempt.score);
    return isNaN(score) || attempt.score === null || attempt.score === '' ? w.correct + w.value : score;
}
// Orden estable por una clave (texto con orden natural y sin distinguir mayúsculas, o número); dir 1 asc, -1 desc.
function eduhootAxSort(list, dir, pick){
    return list.map(function(item, i){ return { item: item, i: i, v: pick(item) }; }).sort(function(a, b){
        var c = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v), undefined, { numeric: true, sensitivity: 'base' });
        return c * dir || a.i - b.i;
    }).map(function(e){ return e.item; });
}

// Aciertos de un intento con las respuestas parciales por su valor: { value: parciales sumados por su valor, partial: cuántos, correct }.
function eduhootAxWeighted(answers){
    var out = { value: 0, partial: 0, correct: 0 };
    (answers || []).forEach(function(a){
        if(a.result === 'correct') out.correct += 1;
        else if(a.result === 'partial'){ out.partial += 1; out.value += Number(a.ratio) || 0; }
    });
    return out;
}
// «Puntos (% de acierto)» de un intento: los puntos guardados y los aciertos (con los parciales por su valor) sobre el total.
function eduhootAxTotal(attempt, totalQuestions){
    var w = eduhootAxWeighted(attempt.answers);
    var points = attempt.score === undefined || attempt.score === null ? '—' : String(Math.round(attempt.score));
    var text = points + ' (' + eduhootPct(w.correct + w.value, totalQuestions) + ')';
    return w.partial > 0 ? text + ' · ' + w.partial + ' ' + eduhootQfText('partialShort') : text;
}
