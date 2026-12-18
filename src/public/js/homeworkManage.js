// Deures asíncrons, lado del docente (feature 1): crear un deber desde un quiz (?quiz=ID), ver los
// suyos y consultar resultados (?code=). La API está en server/routes/homework.js.
var lang = EduhootLang.init({ preferKey: 'lang' });
var params = new URLSearchParams(window.location.search);

var i18n = {
    es: { footerPrivacy: 'Privacidad', footerCookies: 'Cookies', footerSource: 'Código fuente', fRandomQ: 'Barajar preguntas', fStreak: 'Racha de aciertos', fMatchExtra: 'Tiempo extra en preguntas compuestas', tipRandomQ: 'Las preguntas salen en un orden distinto al del cuestionario (el mismo para todo el alumnado).', tipStreak: 'Da puntos extra a quien acierta varias preguntas seguidas (desde la tercera: +50 por acierto, hasta +250).', tipMatchExtra: 'Tiempo extra (en %) para las preguntas de relacionar y de ordenar, que llevan más tiempo. Por defecto, +50 %.', tipTitle: 'Nombre del deber que verá el alumnado. Si lo dejas vacío, se usa el nombre del cuestionario.', tipDeadline: 'Hasta cuándo se pueden hacer los intentos. Después, el deber se cierra solo.', tipAttempts: 'Cuántas veces puede hacer el deber cada alumno. «Ilimitados» permite repetirlo hasta la fecha límite.', tipScoring: 'Qué puntuación cuenta cuando hay varios intentos: el mejor, la media, el primero o el último.', tipTime: 'Tiempo máximo para cada pregunta. Con «El de cada pregunta» se usa el tiempo del propio cuestionario.', tipTimeAttack: 'Un único cronómetro para todo el deber: cada alumno elige sus minutos al empezar. Sustituye al tiempo por pregunta.', tipShow: 'Tras contestar, el alumno ve cuál era la respuesta correcta.', tipShuffle: 'Las respuestas de cada pregunta salen en orden aleatorio.', tipRestrictSymbols: 'El nombre que escribe el alumno no puede llevar los símbolos . - _', tipRestrictNumbers: 'El nombre que escribe el alumno no puede llevar números.', optRestrictSymbols: 'Sin símbolos (sin . - _)', optRestrictNumbers: 'Sin números', colPos: 'Pos.', colNoAnswer: 'Sin resp.', colStreak: 'Racha', tipAvTmp: 'Tiempo medio por respuesta (segundos).', tipSumTmp: 'Suma de los tiempos de respuesta (segundos). No incluye el tiempo entre preguntas.', tipRealTmp: 'Duración real desde el inicio hasta el final (segundos). No está disponible en partidas.', downloadAttemptsCsv: 'Descargar intentos (CSV)', title: 'Mis deberes', langLabel: 'Idioma', back: 'Biblioteca', backHome: 'Inicio', loading: 'Cargando…', needLogin: 'Inicia sesión para gestionar deberes.', goLogin: 'Ir a iniciar sesión',
        attemptsDetail: 'Intentos por alumno', filterStudent: 'Filtrar por alumno/a', filterStudentPh: 'Escribe un nombre', colAttemptNo: 'Intento', colAttemptDone: 'Terminado', colScore: 'Puntuación', colWrong: 'Fallos', colFinishedAt: 'Fecha', attemptDone: 'Sí', attemptPending: 'No',
        newTitle: 'Nuevo deber', quizLabel: 'Cuestionario', fTitle: 'Título', fDeadline: 'Fecha límite', fAttempts: 'Intentos por alumno', attempts1: '1 (un solo intento)', attemptsUnlimited: 'Ilimitados', fScoring: 'Puntuación con varios intentos', scoringBest: 'El mejor intento', scoringAverage: 'La media de los intentos', scoringFirst: 'El primer intento', scoringLast: 'El último intento', colAvg: 'Puntuación media', colFirst: 'Primer intento', colLast: 'Último intento', myHomeworkLink: 'Deberes',
        fTime: 'Tiempo por pregunta', timeQuiz: 'El de cada pregunta', fShowAnswers: 'Mostrar la respuesta correcta tras contestar', fShuffle: 'Barajar las respuestas', fTimeAttack: 'Time Attack: cronómetro global (cada alumno elige sus minutos)', create: 'Crear deber',
        createdTitle: 'Deber creado', createdText: 'Comparte este enlace con tu alumnado. Entran con un nombre y reciben un código para continuar desde otro dispositivo.', code: 'Código', copyLink: 'Copiar enlace', copied: '¡Copiado!',
        myHomework: 'Deberes', empty: 'Aún no has creado ningún deber. Crea uno desde la biblioteca con el botón 📑.', results: 'Resultados', close: 'Cerrar', reopen: 'Reabrir', cancel: 'Cancelar', reopenOk: 'Reabrir con esta fecha', newDeadline: 'Nueva fecha límite',
        delete: 'Eliminar', deleteConfirm: '¿Seguro? Se borran los resultados', status_open: 'Abierto', status_closed: 'Cerrado', status_expired: 'Vencido', deadlineAt: 'Límite: {d}', studentsN: '{n} alumnos', finishedN: '{n} intentos terminados',
        downloadCsv: 'Descargar CSV', refresh: 'Actualizar', noStudents: 'Todavía no ha entrado nadie.', colName: 'Alumno', colState: 'Estado', colAttempts: 'Intentos', colBest: 'Mejor puntuación', colCorrect: 'Aciertos', byQuestion: 'Por pregunta', colQuestion: 'Pregunta', colOkPct: '% acierto', colOk: 'Aciertos',
        state_finished: 'Terminado', 'state_in-progress': 'En curso', 'state_not-started': 'Sin empezar', state_expired: 'Sin terminar (plazo vencido)',
        err_deadline_too_soon: 'La fecha límite debe ser al menos 1 minuto posterior a ahora.', err_deadline_too_far: 'La fecha límite no puede superar los 30 días.', err_bad_attempts: 'Número de intentos no válido.', err_no_questions: 'Este cuestionario no tiene preguntas válidas.', err_quiz_not_found: 'No se encuentra el cuestionario.', err_generic: 'No se ha podido completar la acción.', err_bad_deadline: 'Fecha límite no válida.' },
    ca: { footerPrivacy: 'Privacitat', footerCookies: 'Galetes', footerSource: 'Codi font', fRandomQ: 'Barrejar preguntes', fStreak: 'Ratxa d\'encerts', fMatchExtra: 'Temps extra en preguntes compostes', tipRandomQ: 'Les preguntes ixen en un ordre diferent del del qüestionari (el mateix per a tot l\'alumnat).', tipStreak: 'Dona punts extra a qui encerta diverses preguntes seguides (des de la tercera: +50 per encert, fins a +250).', tipMatchExtra: 'Temps extra (en %) per a les preguntes de relacionar i d\'ordenar, que porten més temps. Per defecte, +50 %.', tipTitle: 'Nom del deure que veurà l\'alumnat. Si el deixes buit, s\'usa el nom del qüestionari.', tipDeadline: 'Fins quan es poden fer els intents. Després, el deure es tanca sol.', tipAttempts: 'Quantes vegades pot fer el deure cada alumne. «Il·limitats» permet repetir-lo fins a la data límit.', tipScoring: 'Quina puntuació compta quan hi ha diversos intents: el millor, la mitjana, el primer o l\'últim.', tipTime: 'Temps màxim per a cada pregunta. Amb «El de cada pregunta» s\'usa el temps del propi qüestionari.', tipTimeAttack: 'Un únic cronòmetre per a tot el deure: cada alumne tria els seus minuts en començar. Substitueix el temps per pregunta.', tipShow: 'Després de contestar, l\'alumne veu quina era la resposta correcta.', tipShuffle: 'Les respostes de cada pregunta ixen en ordre aleatori.', tipRestrictSymbols: 'El nom que escriu l\'alumne no pot portar els símbols . - _', tipRestrictNumbers: 'El nom que escriu l\'alumne no pot portar números.', optRestrictSymbols: 'Sense símbols (sense . - _)', optRestrictNumbers: 'Sense números', colPos: 'Pos.', colNoAnswer: 'Sense resp.', colStreak: 'Ratxa', tipAvTmp: 'Temps mitjà per resposta (segons).', tipSumTmp: 'Suma dels temps de resposta (segons). No inclou el temps entre preguntes.', tipRealTmp: 'Durada real des de l\'inici fins al final (segons). No està disponible en partides.', downloadAttemptsCsv: 'Descarregar intents (CSV)', title: 'Els meus deures', langLabel: 'Idioma', back: "Biblioteca", backHome: 'Inici', loading: 'Carregant…', needLogin: 'Inicia sessió per a gestionar deures.', goLogin: 'Anar a iniciar sessió',
        attemptsDetail: 'Intents per alumne', filterStudent: 'Filtrar per alumne/a', filterStudentPh: 'Escriu un nom', colAttemptNo: 'Intent', colAttemptDone: 'Acabat', colScore: 'Puntuació', colWrong: 'Errades', colFinishedAt: 'Data', attemptDone: 'Sí', attemptPending: 'No',
        newTitle: 'Nou deure', quizLabel: 'Qüestionari', fTitle: 'Títol', fDeadline: 'Data límit', fAttempts: 'Intents per alumne', attempts1: '1 (un sol intent)', attemptsUnlimited: 'Il·limitats', fScoring: 'Puntuació amb diversos intents', scoringBest: 'El millor intent', scoringAverage: 'La mitjana dels intents', scoringFirst: 'El primer intent', scoringLast: 'L\'últim intent', colAvg: 'Puntuació mitjana', colFirst: 'Primer intent', colLast: 'Últim intent', myHomeworkLink: 'Deures',
        fTime: 'Temps per pregunta', timeQuiz: 'El de cada pregunta', fShowAnswers: 'Mostrar la resposta correcta després de contestar', fShuffle: 'Barrejar les respostes', fTimeAttack: 'Time Attack: cronòmetre global (cada alumne tria els seus minuts)', create: 'Crear deure',
        createdTitle: 'Deure creat', createdText: 'Comparteix este enllaç amb el teu alumnat. Entren amb un nom i reben un codi per a continuar des d\'un altre dispositiu.', code: 'Codi', copyLink: 'Copiar enllaç', copied: 'Copiat!',
        myHomework: 'Deures', empty: 'Encara no has creat cap deure. Crea\'n un des de la biblioteca amb el botó 📑.', results: 'Resultats', close: 'Tancar', reopen: 'Reobrir', cancel: 'Cancel·lar', reopenOk: 'Reobrir amb esta data', newDeadline: 'Nova data límit',
        delete: 'Eliminar', deleteConfirm: 'Segur? S\'esborren els resultats', status_open: 'Obert', status_closed: 'Tancat', status_expired: 'Vençut', deadlineAt: 'Límit: {d}', studentsN: '{n} alumnes', finishedN: '{n} intents acabats',
        downloadCsv: 'Descarregar CSV', refresh: 'Actualitzar', noStudents: 'Encara no ha entrat ningú.', colName: 'Alumne', colState: 'Estat', colAttempts: 'Intents', colBest: 'Millor puntuació', colCorrect: 'Encerts', byQuestion: 'Per pregunta', colQuestion: 'Pregunta', colOkPct: '% encert', colOk: 'Encerts',
        state_finished: 'Acabat', 'state_in-progress': 'En curs', 'state_not-started': 'Sense començar', state_expired: 'Sense acabar (termini vençut)',
        err_deadline_too_soon: 'La data límit ha de ser com a mínim 1 minut posterior a ara.', err_deadline_too_far: 'La data límit no pot superar els 30 dies.', err_bad_attempts: 'Nombre d\'intents no vàlid.', err_no_questions: 'Este qüestionari no té preguntes vàlides.', err_quiz_not_found: 'No es troba el qüestionari.', err_generic: 'No s\'ha pogut completar l\'acció.', err_bad_deadline: 'Data límit no vàlida.' },
    en: { footerPrivacy: 'Privacy', footerCookies: 'Cookies', footerSource: 'Source code', fRandomQ: 'Shuffle questions', fStreak: 'Answer streak', fMatchExtra: 'Extra time on composite questions', tipRandomQ: 'The questions appear in a different order from the quiz (the same for all students).', tipStreak: 'Gives extra points to students who answer several questions correctly in a row (from the third: +50 each, up to +250).', tipMatchExtra: 'Extra time (in %) for matching and ordering questions, which take longer. Default: +50 %.', tipTitle: 'Name of the homework that students will see. If left empty, the quiz name is used.', tipDeadline: 'Until when attempts can be made. After that, the homework closes by itself.', tipAttempts: 'How many times each student can do the homework. “Unlimited” allows repeating it until the deadline.', tipScoring: 'Which score counts when there are several attempts: the best, the average, the first or the last.', tipTime: 'Maximum time for each question. With “Each question\'s own”, the quiz\'s own time is used.', tipTimeAttack: 'A single timer for the whole homework: each student chooses their minutes when starting. It replaces the time per question.', tipShow: 'After answering, the student sees what the correct answer was.', tipShuffle: 'The answers of each question appear in random order.', tipRestrictSymbols: 'The name the student types cannot contain the symbols . - _', tipRestrictNumbers: 'The name the student types cannot contain numbers.', optRestrictSymbols: 'No symbols (no . - _)', optRestrictNumbers: 'No numbers', colPos: 'Pos.', colNoAnswer: 'No answer', colStreak: 'Streak', tipAvTmp: 'Average response time per answer (seconds).', tipSumTmp: 'Sum of the response times (seconds). Excludes the time between questions.', tipRealTmp: 'Real duration from start to end (seconds). Not available for games.', downloadAttemptsCsv: 'Download attempts (CSV)', title: 'My homework', langLabel: 'Language', back: 'Library', backHome: 'Home', loading: 'Loading…', needLogin: 'Sign in to manage homework.', goLogin: 'Go to sign in',
        attemptsDetail: 'Attempts per student', filterStudent: 'Filter by student', filterStudentPh: 'Type a name', colAttemptNo: 'Attempt', colAttemptDone: 'Finished', colScore: 'Score', colWrong: 'Wrong', colFinishedAt: 'Date', attemptDone: 'Yes', attemptPending: 'No',
        newTitle: 'New homework', quizLabel: 'Quiz', fTitle: 'Title', fDeadline: 'Deadline', fAttempts: 'Attempts per student', attempts1: '1 (single attempt)', attemptsUnlimited: 'Unlimited', fScoring: 'Scoring with several attempts', scoringBest: 'Best attempt', scoringAverage: 'Average of the attempts', scoringFirst: 'First attempt', scoringLast: 'Last attempt', colAvg: 'Average score', colFirst: 'First attempt', colLast: 'Last attempt', myHomeworkLink: 'Homework',
        fTime: 'Time per question', timeQuiz: 'Each question\'s own', fShowAnswers: 'Show the correct answer after answering', fShuffle: 'Shuffle the answers', fTimeAttack: 'Time Attack: one overall timer (each student picks their minutes)', create: 'Create homework',
        createdTitle: 'Homework created', createdText: 'Share this link with your students. They join with a name and get a code to continue from another device.', code: 'Code', copyLink: 'Copy link', copied: 'Copied!',
        myHomework: 'Homework', empty: 'You have not created any homework yet. Create one from the library with the 📑 button.', results: 'Results', close: 'Close', reopen: 'Reopen', cancel: 'Cancel', reopenOk: 'Reopen with this date', newDeadline: 'New deadline',
        delete: 'Delete', deleteConfirm: 'Sure? Results are deleted', status_open: 'Open', status_closed: 'Closed', status_expired: 'Expired', deadlineAt: 'Deadline: {d}', studentsN: '{n} students', finishedN: '{n} finished attempts',
        downloadCsv: 'Download CSV', refresh: 'Refresh', noStudents: 'Nobody has joined yet.', colName: 'Student', colState: 'Status', colAttempts: 'Attempts', colBest: 'Best score', colCorrect: 'Correct', byQuestion: 'By question', colQuestion: 'Question', colOkPct: '% correct', colOk: 'Correct',
        state_finished: 'Finished', 'state_in-progress': 'In progress', 'state_not-started': 'Not started', state_expired: 'Unfinished (deadline passed)',
        err_deadline_too_soon: 'The deadline must be at least 1 minute from now.', err_deadline_too_far: 'The deadline cannot be more than 30 days away.', err_bad_attempts: 'Invalid number of attempts.', err_no_questions: 'This quiz has no valid questions.', err_quiz_not_found: 'Quiz not found.', err_generic: 'The action could not be completed.', err_bad_deadline: 'Invalid deadline.' },
    de: { footerPrivacy: 'Datenschutz', footerCookies: 'Cookies', footerSource: 'Quellcode',
        fRandomQ: 'Fragen mischen',
        fStreak: 'Trefferserie',
        fMatchExtra: 'Zusatzzeit bei zusammengesetzten Fragen',
        tipRandomQ: 'Die Fragen erscheinen in anderer Reihenfolge als im Quiz (für alle Schüler gleich).',
        tipStreak: 'Gibt Extrapunkte für Schüler, die mehrere Fragen hintereinander richtig beantworten (ab der dritten: +50 je, bis zu +250).',
        tipMatchExtra: 'Zusätzliche Zeit (in %) für Zuordnungs- und Sortierfragen, die länger dauern. Standard: +50 %.',
        fTimeAttack: 'Time Attack: ein Gesamttimer (jeder Schüler wählt seine Minuten)',
        optRestrictSymbols: 'Keine Symbole (kein . - _)',
        optRestrictNumbers: 'Keine Zahlen',
        attemptsDetail: 'Versuche pro Schüler',
        filterStudent: 'Nach Schüler filtern',
        filterStudentPh: 'Namen eingeben',
        colAttemptNo: 'Versuch',
        colAttemptDone: 'Beendet',
        colScore: 'Punkte',
        colWrong: 'Falsch',
        colFinishedAt: 'Datum',
        attemptDone: 'Ja',
        attemptPending: 'Nein',
        colPos: 'Pos.',
        colNoAnswer: 'Ohne Antw.',
        colStreak: 'Serie',
        downloadAttemptsCsv: 'Versuche herunterladen (CSV)',
        tipTitle: 'Name der Hausaufgabe, den die Schüler sehen. Ist das Feld leer, wird der Quizname verwendet.',
        tipDeadline: 'Bis wann Versuche gemacht werden können. Danach schließt sich die Hausaufgabe automatisch.',
        tipAttempts: 'Wie oft jeder Schüler die Hausaufgabe machen kann. „Unbegrenzt“ erlaubt Wiederholungen bis zur Frist.',
        tipScoring: 'Welche Punktzahl bei mehreren Versuchen zählt: der beste, der Durchschnitt, der erste oder der letzte.',
        tipTime: 'Maximale Zeit pro Frage. Bei „Die jeder Frage“ gilt die Zeit des Quiz selbst.',
        tipTimeAttack: 'Ein einziger Timer für die ganze Hausaufgabe: Jeder Schüler wählt beim Start seine Minuten. Ersetzt die Zeit pro Frage.',
        tipShow: 'Nach der Antwort sieht der Schüler, was die richtige Antwort war.',
        tipShuffle: 'Die Antworten jeder Frage erscheinen in zufälliger Reihenfolge.',
        tipRestrictSymbols: 'Der vom Schüler eingegebene Name darf die Symbole . - _ nicht enthalten.',
        tipRestrictNumbers: 'Der vom Schüler eingegebene Name darf keine Zahlen enthalten.',
        title: 'Meine Hausaufgaben',
        langLabel: 'Sprache',
        back: 'Bibliothek', backHome: 'Startseite',
        loading: 'Wird geladen…',
        needLogin: 'Melde dich an, um Hausaufgaben zu verwalten.',
        goLogin: 'Zur Anmeldung',
        newTitle: 'Neue Hausaufgabe',
        quizLabel: 'Quiz',
        fTitle: 'Titel',
        fDeadline: 'Frist',
        fAttempts: 'Versuche pro Schüler',
        attempts1: '1 (ein Versuch)',
        attemptsUnlimited: 'Unbegrenzt',
        fScoring: 'Wertung bei mehreren Versuchen',
        scoringBest: 'Der beste Versuch',
        scoringAverage: 'Der Durchschnitt der Versuche',
        scoringFirst: 'Der erste Versuch',
        scoringLast: 'Der letzte Versuch',
        colAvg: 'Durchschnittspunktzahl',
        colFirst: 'Erster Versuch',
        colLast: 'Letzter Versuch',
        myHomeworkLink: 'Hausaufgaben',
        fTime: 'Zeit pro Frage',
        timeQuiz: 'Die jeweils eigene',
        fShowAnswers: 'Richtige Antwort nach dem Antworten zeigen',
        fShuffle: 'Antworten mischen',
        create: 'Hausaufgabe erstellen',
        createdTitle: 'Hausaufgabe erstellt',
        createdText: 'Teile diesen Link mit deinen Schülern. Sie treten mit einem Namen bei und erhalten einen Code, um auf einem anderen Gerät weiterzumachen.',
        code: 'Code',
        copyLink: 'Link kopieren',
        copied: 'Kopiert!',
        myHomework: 'Hausaufgaben',
        empty: 'Du hast noch keine Hausaufgabe erstellt. Erstelle eine in der Bibliothek mit der Schaltfläche 📑.',
        results: 'Ergebnisse',
        close: 'Schließen',
        reopen: 'Wieder öffnen',
        cancel: 'Abbrechen', reopenOk: 'Mit diesem Datum öffnen',
        newDeadline: 'Neue Frist',
        delete: 'Löschen',
        deleteConfirm: 'Sicher? Die Ergebnisse werden gelöscht',
        status_open: 'Offen',
        status_closed: 'Geschlossen',
        status_expired: 'Abgelaufen',
        deadlineAt: 'Frist: {d}',
        studentsN: '{n} Schüler',
        finishedN: '{n} abgeschlossene Versuche',
        downloadCsv: 'CSV herunterladen',
        refresh: 'Aktualisieren',
        noStudents: 'Noch niemand ist beigetreten.',
        colName: 'Schüler',
        colState: 'Status',
        colAttempts: 'Versuche',
        colBest: 'Beste Punktzahl',
        colCorrect: 'Richtig',
        byQuestion: 'Nach Frage',
        colQuestion: 'Frage',
        colOkPct: '% richtig', colOk: 'Richtig',
        state_finished: 'Abgeschlossen',
        'state_in-progress': 'In Bearbeitung',
        'state_not-started': 'Nicht begonnen',
        state_expired: 'Unvollständig (Frist abgelaufen)',
        err_deadline_too_soon: 'Die Frist muss mindestens 1 Minute in der Zukunft liegen.',
        err_deadline_too_far: 'Die Frist darf nicht mehr als 30 Tage entfernt sein.',
        err_bad_attempts: 'Ungültige Anzahl an Versuchen.',
        err_no_questions: 'Dieses Quiz hat keine gültigen Fragen.',
        err_quiz_not_found: 'Quiz nicht gefunden.',
        err_generic: 'Die Aktion konnte nicht ausgeführt werden.',
        err_bad_deadline: 'Ungültige Frist.'
    },
    it: { footerPrivacy: 'Privacy', footerCookies: 'Cookie', footerSource: 'Codice sorgente',
        fRandomQ: 'Mescola le domande',
        fStreak: 'Serie di risposte esatte',
        fMatchExtra: 'Tempo extra nelle domande composte',
        tipRandomQ: 'Le domande compaiono in un ordine diverso da quello del quiz (lo stesso per tutti gli studenti).',
        tipStreak: 'Dà punti extra agli studenti che rispondono correttamente a più domande di fila (dalla terza: +50 ciascuna, fino a +250).',
        tipMatchExtra: 'Tempo extra (in %) per le domande di abbinamento e di ordinamento, che richiedono più tempo. Predefinito: +50 %.',
        fTimeAttack: 'Time Attack: un cronometro globale (ogni studente sceglie i suoi minuti)',
        optRestrictSymbols: 'Senza simboli (senza . - _)',
        optRestrictNumbers: 'Senza numeri',
        attemptsDetail: 'Tentativi per studente',
        filterStudent: 'Filtra per studente',
        filterStudentPh: 'Scrivi un nome',
        colAttemptNo: 'Tentativo',
        colAttemptDone: 'Concluso',
        colScore: 'Punteggio',
        colWrong: 'Errate',
        colFinishedAt: 'Data',
        attemptDone: 'Sì',
        attemptPending: 'No',
        colPos: 'Pos.',
        colNoAnswer: 'Senza risp.',
        colStreak: 'Serie',
        downloadAttemptsCsv: 'Scarica tentativi (CSV)',
        tipTitle: 'Nome del compito che vedranno gli studenti. Se lo lasci vuoto, si usa il nome del quiz.',
        tipDeadline: 'Fino a quando si possono fare i tentativi. Dopo, il compito si chiude da solo.',
        tipAttempts: 'Quante volte ogni studente può fare il compito. «Illimitati» permette di ripeterlo fino alla scadenza.',
        tipScoring: 'Quale punteggio conta quando ci sono più tentativi: il migliore, la media, il primo o l\'ultimo.',
        tipTime: 'Tempo massimo per ogni domanda. Con «Quello di ogni domanda» si usa il tempo del quiz stesso.',
        tipTimeAttack: 'Un unico cronometro per tutto il compito: ogni studente sceglie i suoi minuti all\'inizio. Sostituisce il tempo per domanda.',
        tipShow: 'Dopo aver risposto, lo studente vede qual era la risposta corretta.',
        tipShuffle: 'Le risposte di ogni domanda compaiono in ordine casuale.',
        tipRestrictSymbols: 'Il nome scritto dallo studente non può contenere i simboli . - _',
        tipRestrictNumbers: 'Il nome scritto dallo studente non può contenere numeri.',
        title: 'I miei compiti',
        langLabel: 'Lingua',
        back: 'Libreria', backHome: 'Home',
        loading: 'Caricamento…',
        needLogin: 'Accedi per gestire i compiti.',
        goLogin: 'Vai all\'accesso',
        newTitle: 'Nuovo compito',
        quizLabel: 'Quiz',
        fTitle: 'Titolo',
        fDeadline: 'Scadenza',
        fAttempts: 'Tentativi per studente',
        attempts1: '1 (un solo tentativo)',
        attemptsUnlimited: 'Illimitati',
        fScoring: 'Valutazione con più tentativi',
        scoringBest: 'Il tentativo migliore',
        scoringAverage: 'La media dei tentativi',
        scoringFirst: 'Il primo tentativo',
        scoringLast: 'L\'ultimo tentativo',
        colAvg: 'Punteggio medio',
        colFirst: 'Primo tentativo',
        colLast: 'Ultimo tentativo',
        myHomeworkLink: 'Compiti',
        fTime: 'Tempo per domanda',
        timeQuiz: 'Quello di ogni domanda',
        fShowAnswers: 'Mostra la risposta corretta dopo aver risposto',
        fShuffle: 'Mescola le risposte',
        create: 'Crea il compito',
        createdTitle: 'Compito creato',
        createdText: 'Condividi questo link con i tuoi studenti. Entrano con un nome e ricevono un codice per continuare da un altro dispositivo.',
        code: 'Codice',
        copyLink: 'Copia il link',
        copied: 'Copiato!',
        myHomework: 'Compiti',
        empty: 'Non hai ancora creato nessun compito. Creane uno dalla libreria con il pulsante 📑.',
        results: 'Risultati',
        close: 'Chiudi',
        reopen: 'Riapri',
        cancel: 'Annulla', reopenOk: 'Riapri con questa data',
        newDeadline: 'Nuova scadenza',
        delete: 'Elimina',
        deleteConfirm: 'Sicuro? I risultati vengono eliminati',
        status_open: 'Aperto',
        status_closed: 'Chiuso',
        status_expired: 'Scaduto',
        deadlineAt: 'Scadenza: {d}',
        studentsN: '{n} studenti',
        finishedN: '{n} tentativi completati',
        downloadCsv: 'Scarica CSV',
        refresh: 'Aggiorna',
        noStudents: 'Nessuno è ancora entrato.',
        colName: 'Studente',
        colState: 'Stato',
        colAttempts: 'Tentativi',
        colBest: 'Punteggio migliore',
        colCorrect: 'Corrette',
        byQuestion: 'Per domanda',
        colQuestion: 'Domanda',
        colOkPct: '% corrette', colOk: 'Corretta',
        state_finished: 'Terminato',
        'state_in-progress': 'In corso',
        'state_not-started': 'Non iniziato',
        state_expired: 'Non completato (scadenza passata)',
        err_deadline_too_soon: 'La scadenza deve essere almeno tra 1 minuto.',
        err_deadline_too_far: 'La scadenza non può superare i 30 giorni.',
        err_bad_attempts: 'Numero di tentativi non valido.',
        err_no_questions: 'Questo quiz non ha domande valide.',
        err_quiz_not_found: 'Quiz non trovato.',
        err_generic: 'Impossibile completare l\'azione.',
        err_bad_deadline: 'Scadenza non valida.'
    },
    pt: { footerPrivacy: 'Privacidade', footerCookies: 'Cookies', footerSource: 'Código-fonte',
        fRandomQ: 'Misturar perguntas',
        fStreak: 'Sequência de acertos',
        fMatchExtra: 'Tempo extra nas perguntas compostas',
        tipRandomQ: 'As perguntas aparecem numa ordem diferente da do questionário (a mesma para todos os alunos).',
        tipStreak: 'Dá pontos extra aos alunos que acertam várias perguntas seguidas (a partir da terceira: +50 cada, até +250).',
        tipMatchExtra: 'Tempo extra (em %) para as perguntas de associar e ordenar, que demoram mais. Por omissão, +50 %.',
        fTimeAttack: 'Time Attack: um cronómetro global (cada aluno escolhe os seus minutos)',
        optRestrictSymbols: 'Sem símbolos (sem . - _)',
        optRestrictNumbers: 'Sem números',
        attemptsDetail: 'Tentativas por aluno',
        filterStudent: 'Filtrar por aluno',
        filterStudentPh: 'Escreva um nome',
        colAttemptNo: 'Tentativa',
        colAttemptDone: 'Concluída',
        colScore: 'Pontuação',
        colWrong: 'Erradas',
        colFinishedAt: 'Data',
        attemptDone: 'Sim',
        attemptPending: 'Não',
        colPos: 'Pos.',
        colNoAnswer: 'Sem resp.',
        colStreak: 'Sequência',
        downloadAttemptsCsv: 'Descarregar tentativas (CSV)',
        tipTitle: 'Nome do trabalho que os alunos verão. Se o deixar vazio, usa-se o nome do questionário.',
        tipDeadline: 'Até quando se podem fazer tentativas. Depois, o trabalho fecha sozinho.',
        tipAttempts: 'Quantas vezes cada aluno pode fazer o trabalho. «Ilimitadas» permite repeti-lo até ao prazo.',
        tipScoring: 'Que pontuação conta quando há várias tentativas: a melhor, a média, a primeira ou a última.',
        tipTime: 'Tempo máximo para cada pergunta. Com «O de cada pergunta» usa-se o tempo do próprio questionário.',
        tipTimeAttack: 'Um único cronómetro para todo o trabalho: cada aluno escolhe os seus minutos ao começar. Substitui o tempo por pergunta.',
        tipShow: 'Depois de responder, o aluno vê qual era a resposta correta.',
        tipShuffle: 'As respostas de cada pergunta aparecem em ordem aleatória.',
        tipRestrictSymbols: 'O nome que o aluno escreve não pode conter os símbolos . - _',
        tipRestrictNumbers: 'O nome que o aluno escreve não pode conter números.',
        title: 'Os meus trabalhos de casa',
        langLabel: 'Idioma',
        back: 'Biblioteca', backHome: 'Início',
        loading: 'A carregar…',
        needLogin: 'Inicie sessão para gerir os trabalhos de casa.',
        goLogin: 'Ir para o início de sessão',
        newTitle: 'Novo trabalho de casa',
        quizLabel: 'Questionário',
        fTitle: 'Título',
        fDeadline: 'Prazo',
        fAttempts: 'Tentativas por aluno',
        attempts1: '1 (uma só tentativa)',
        attemptsUnlimited: 'Ilimitadas',
        fScoring: 'Pontuação com várias tentativas',
        scoringBest: 'A melhor tentativa',
        scoringAverage: 'A média das tentativas',
        scoringFirst: 'A primeira tentativa',
        scoringLast: 'A última tentativa',
        colAvg: 'Pontuação média',
        colFirst: 'Primeira tentativa',
        colLast: 'Última tentativa',
        myHomeworkLink: 'Trabalhos de casa',
        fTime: 'Tempo por pergunta',
        timeQuiz: 'O próprio de cada pergunta',
        fShowAnswers: 'Mostrar a resposta correta depois de responder',
        fShuffle: 'Misturar as respostas',
        create: 'Criar trabalho de casa',
        createdTitle: 'Trabalho de casa criado',
        createdText: 'Partilhe esta ligação com os seus alunos. Entram com um nome e recebem um código para continuar noutro dispositivo.',
        code: 'Código',
        copyLink: 'Copiar ligação',
        copied: 'Copiado!',
        myHomework: 'Trabalhos de casa',
        empty: 'Ainda não criou nenhum trabalho de casa. Crie um na biblioteca com o botão 📑.',
        results: 'Resultados',
        close: 'Fechar',
        reopen: 'Reabrir',
        cancel: 'Cancelar', reopenOk: 'Reabrir com esta data',
        newDeadline: 'Novo prazo',
        delete: 'Eliminar',
        deleteConfirm: 'Tem a certeza? Os resultados são eliminados',
        status_open: 'Aberto',
        status_closed: 'Fechado',
        status_expired: 'Expirado',
        deadlineAt: 'Prazo: {d}',
        studentsN: '{n} alunos',
        finishedN: '{n} tentativas concluídas',
        downloadCsv: 'Descarregar CSV',
        refresh: 'Atualizar',
        noStudents: 'Ainda ninguém entrou.',
        colName: 'Aluno',
        colState: 'Estado',
        colAttempts: 'Tentativas',
        colBest: 'Melhor pontuação',
        colCorrect: 'Corretas',
        byQuestion: 'Por pergunta',
        colQuestion: 'Pergunta',
        colOkPct: '% certas', colOk: 'Correta',
        state_finished: 'Terminado',
        'state_in-progress': 'Em curso',
        'state_not-started': 'Não iniciado',
        state_expired: 'Incompleto (prazo terminado)',
        err_deadline_too_soon: 'O prazo deve ser pelo menos daqui a 1 minuto.',
        err_deadline_too_far: 'O prazo não pode estar a mais de 30 dias.',
        err_bad_attempts: 'Número de tentativas inválido.',
        err_no_questions: 'Este questionário não tem perguntas válidas.',
        err_quiz_not_found: 'Questionário não encontrado.',
        err_generic: 'Não foi possível concluir a ação.',
        err_bad_deadline: 'Prazo inválido.'
    },
    bg: { footerPrivacy: 'Поверителност', footerCookies: 'Бисквитки', footerSource: 'Изходен код',
        fRandomQ: 'Разбъркай въпросите',
        fStreak: 'Серия верни отговори',
        fMatchExtra: 'Допълнително време при съставни въпроси',
        tipRandomQ: 'Въпросите се показват в ред, различен от този на куиза (еднакъв за всички ученици).',
        tipStreak: 'Дава допълнителни точки на ученици, които отговарят вярно на няколко въпроса поред (от третия: +50 всеки, до +250).',
        tipMatchExtra: 'Допълнително време (в %) за въпросите за свързване и подреждане, които отнемат повече време. По подразбиране: +50 %.',
        fTimeAttack: 'Time Attack: един общ таймер (всеки ученик избира своите минути)',
        optRestrictSymbols: 'Без символи (без . - _)',
        optRestrictNumbers: 'Без цифри',
        attemptsDetail: 'Опити на ученик',
        filterStudent: 'Филтър по ученик',
        filterStudentPh: 'Въведете име',
        colAttemptNo: 'Опит',
        colAttemptDone: 'Завършен',
        colScore: 'Резултат',
        colWrong: 'Грешни',
        colFinishedAt: 'Дата',
        attemptDone: 'Да',
        attemptPending: 'Не',
        colPos: 'Поз.',
        colNoAnswer: 'Без отг.',
        colStreak: 'Серия',
        downloadAttemptsCsv: 'Изтегляне на опитите (CSV)',
        tipTitle: 'Име на задачата, което ще виждат учениците. Ако е празно, се използва името на куиза.',
        tipDeadline: 'До кога могат да се правят опити. След това задачата се затваря автоматично.',
        tipAttempts: 'Колко пъти всеки ученик може да направи задачата. „Неограничени“ позволява повторение до крайния срок.',
        tipScoring: 'Кой резултат се отчита при няколко опита: най-добрият, средният, първият или последният.',
        tipTime: 'Максимално време за всеки въпрос. С „Това на всеки въпрос“ се използва времето на самия куиз.',
        tipTimeAttack: 'Един таймер за цялата задача: всеки ученик избира своите минути в началото. Заменя времето за въпрос.',
        tipShow: 'След отговора ученикът вижда кой е бил верният отговор.',
        tipShuffle: 'Отговорите на всеки въпрос се показват в случаен ред.',
        tipRestrictSymbols: 'Името, което въвежда ученикът, не може да съдържа символите . - _',
        tipRestrictNumbers: 'Името, което въвежда ученикът, не може да съдържа цифри.',
        title: 'Моите домашни',
        langLabel: 'Език',
        back: 'Библиотека', backHome: 'Начало',
        loading: 'Зареждане…',
        needLogin: 'Влез, за да управляваш домашните.',
        goLogin: 'Към влизането',
        newTitle: 'Нова домашна работа',
        quizLabel: 'Куиз',
        fTitle: 'Заглавие',
        fDeadline: 'Краен срок',
        fAttempts: 'Опити на ученик',
        attempts1: '1 (един опит)',
        attemptsUnlimited: 'Неограничени',
        fScoring: 'Оценяване при няколко опита',
        scoringBest: 'Най-добрият опит',
        scoringAverage: 'Средното от опитите',
        scoringFirst: 'Първият опит',
        scoringLast: 'Последният опит',
        colAvg: 'Среден резултат',
        colFirst: 'Първи опит',
        colLast: 'Последен опит',
        myHomeworkLink: 'Домашни',
        fTime: 'Време за въпрос',
        timeQuiz: 'Собственото на всеки въпрос',
        fShowAnswers: 'Показвай верния отговор след отговаряне',
        fShuffle: 'Разбъркай отговорите',
        create: 'Създай домашна работа',
        createdTitle: 'Домашната работа е създадена',
        createdText: 'Сподели тази връзка с учениците си. Те влизат с име и получават код, за да продължат от друго устройство.',
        code: 'Код',
        copyLink: 'Копирай връзката',
        copied: 'Копирано!',
        myHomework: 'Домашни',
        empty: 'Още не си създал домашна работа. Създай от библиотеката с бутона 📑.',
        results: 'Резултати',
        close: 'Затвори',
        reopen: 'Отвори отново',
        cancel: 'Отказ', reopenOk: 'Отвори с тази дата',
        newDeadline: 'Нов краен срок',
        delete: 'Изтрий',
        deleteConfirm: 'Сигурен ли си? Резултатите се изтриват',
        status_open: 'Отворена',
        status_closed: 'Затворена',
        status_expired: 'Изтекла',
        deadlineAt: 'Краен срок: {d}',
        studentsN: '{n} ученици',
        finishedN: '{n} завършени опита',
        downloadCsv: 'Изтегли CSV',
        refresh: 'Обнови',
        noStudents: 'Още никой не се е присъединил.',
        colName: 'Ученик',
        colState: 'Състояние',
        colAttempts: 'Опити',
        colBest: 'Най-добър резултат',
        colCorrect: 'Верни',
        byQuestion: 'По въпрос',
        colQuestion: 'Въпрос',
        colOkPct: '% верни', colOk: 'Верен',
        state_finished: 'Завършен',
        'state_in-progress': 'В процес',
        'state_not-started': 'Не е започнат',
        state_expired: 'Незавършен (срокът е изтекъл)',
        err_deadline_too_soon: 'Крайният срок трябва да е поне след 1 минута.',
        err_deadline_too_far: 'Крайният срок не може да е над 30 дни.',
        err_bad_attempts: 'Невалиден брой опити.',
        err_no_questions: 'Този куиз няма валидни въпроси.',
        err_quiz_not_found: 'Куизът не е намерен.',
        err_generic: 'Действието не можа да се изпълни.',
        err_bad_deadline: 'Невалиден краен срок.'
    },
    ar: { footerPrivacy: 'الخصوصية', footerCookies: 'ملفات تعريف الارتباط', footerSource: 'الكود المصدري',
        fRandomQ: 'خلط الأسئلة',
        fStreak: 'سلسلة الإجابات الصحيحة',
        fMatchExtra: 'وقت إضافي للأسئلة المركّبة',
        tipRandomQ: 'تظهر الأسئلة بترتيب مختلف عن ترتيب الاختبار (نفسه لجميع الطلاب).',
        tipStreak: 'يمنح نقاطاً إضافية للتلاميذ الذين يجيبون عدة أسئلة صحيحة متتالية (من الثالث: +50 لكل سؤال، حتى +250).',
        tipMatchExtra: 'وقت إضافي (بالنسبة المئوية) لأسئلة المطابقة والترتيب التي تستغرق وقتاً أطول. الافتراضي: +50 %.',
        fTimeAttack: 'Time Attack: مؤقّت واحد شامل (يختار كل طالب دقائقه)',
        optRestrictSymbols: 'بدون رموز (بدون . - _)',
        optRestrictNumbers: 'بدون أرقام',
        attemptsDetail: 'المحاولات لكل طالب',
        filterStudent: 'التصفية حسب الطالب',
        filterStudentPh: 'اكتب اسماً',
        colAttemptNo: 'المحاولة',
        colAttemptDone: 'منتهية',
        colScore: 'الدرجة',
        colWrong: 'الخاطئة',
        colFinishedAt: 'التاريخ',
        attemptDone: 'نعم',
        attemptPending: 'لا',
        colPos: 'المرتبة',
        colNoAnswer: 'بلا إجابة',
        colStreak: 'السلسلة',
        downloadAttemptsCsv: 'تنزيل المحاولات (CSV)',
        tipTitle: 'اسم الواجب الذي سيراه الطلاب. إذا تركته فارغاً يُستخدم اسم الاختبار.',
        tipDeadline: 'حتى متى يمكن إجراء المحاولات. بعد ذلك يُغلق الواجب تلقائياً.',
        tipAttempts: 'كم مرة يمكن لكل طالب أداء الواجب. «غير محدود» يسمح بتكراره حتى الموعد النهائي.',
        tipScoring: 'أي درجة تُحتسب عند وجود عدة محاولات: الأفضل أو المتوسط أو الأولى أو الأخيرة.',
        tipTime: 'الحد الأقصى للوقت لكل سؤال. مع «وقت كل سؤال» يُستخدم وقت الاختبار نفسه.',
        tipTimeAttack: 'مؤقّت واحد للواجب كله: يختار كل طالب دقائقه عند البدء. يحلّ محل الوقت لكل سؤال.',
        tipShow: 'بعد الإجابة يرى الطالب ما هي الإجابة الصحيحة.',
        tipShuffle: 'تظهر إجابات كل سؤال بترتيب عشوائي.',
        tipRestrictSymbols: 'لا يجوز أن يحتوي الاسم الذي يكتبه الطالب على الرموز . - _',
        tipRestrictNumbers: 'لا يجوز أن يحتوي الاسم الذي يكتبه الطالب على أرقام.',
        title: 'واجباتي',
        langLabel: 'اللغة',
        back: 'المكتبة', backHome: 'الرئيسية',
        loading: 'جارٍ التحميل…',
        needLogin: 'سجّل الدخول لإدارة الواجبات.',
        goLogin: 'الذهاب إلى تسجيل الدخول',
        newTitle: 'واجب جديد',
        quizLabel: 'الاختبار',
        fTitle: 'العنوان',
        fDeadline: 'الأجل',
        fAttempts: 'محاولات لكل تلميذ',
        attempts1: '1 (محاولة واحدة)',
        attemptsUnlimited: 'غير محدودة',
        fScoring: 'التقييم عند تعدد المحاولات',
        scoringBest: 'أفضل محاولة',
        scoringAverage: 'معدل المحاولات',
        scoringFirst: 'المحاولة الأولى',
        scoringLast: 'المحاولة الأخيرة',
        colAvg: 'متوسط النقاط',
        colFirst: 'المحاولة الأولى',
        colLast: 'المحاولة الأخيرة',
        myHomeworkLink: 'الواجبات',
        fTime: 'الوقت لكل سؤال',
        timeQuiz: 'الخاص بكل سؤال',
        fShowAnswers: 'إظهار الإجابة الصحيحة بعد الإجابة',
        fShuffle: 'خلط الإجابات',
        create: 'إنشاء الواجب',
        createdTitle: 'تم إنشاء الواجب',
        createdText: 'شارك هذا الرابط مع تلاميذك. يدخلون باسم ويحصلون على رمز لمتابعة العمل من جهاز آخر.',
        code: 'الرمز',
        copyLink: 'نسخ الرابط',
        copied: 'تم النسخ!',
        myHomework: 'الواجبات',
        empty: 'لم تنشئ أي واجب بعد. أنشئ واحداً من المكتبة بزر 📑.',
        results: 'النتائج',
        close: 'إغلاق',
        reopen: 'إعادة الفتح',
        cancel: 'إلغاء', reopenOk: 'إعادة الفتح بهذا التاريخ',
        newDeadline: 'أجل جديد',
        delete: 'حذف',
        deleteConfirm: 'هل أنت متأكد؟ ستُحذف النتائج',
        status_open: 'مفتوح',
        status_closed: 'مغلق',
        status_expired: 'منتهٍ',
        deadlineAt: 'الأجل: {d}',
        studentsN: '{n} تلاميذ',
        finishedN: '{n} محاولات منتهية',
        downloadCsv: 'تنزيل CSV',
        refresh: 'تحديث',
        noStudents: 'لم ينضم أحد بعد.',
        colName: 'التلميذ',
        colState: 'الحالة',
        colAttempts: 'المحاولات',
        colBest: 'أفضل نتيجة',
        colCorrect: 'الصحيحة',
        byQuestion: 'حسب السؤال',
        colQuestion: 'السؤال',
        colOkPct: '% الصحيحة', colOk: 'صحيح',
        state_finished: 'منتهٍ',
        'state_in-progress': 'قيد التنفيذ',
        'state_not-started': 'لم يبدأ',
        state_expired: 'غير مكتمل (انتهى الأجل)',
        err_deadline_too_soon: 'يجب أن يكون الأجل بعد دقيقة على الأقل من الآن.',
        err_deadline_too_far: 'لا يمكن أن يتجاوز الأجل 30 يوماً.',
        err_bad_attempts: 'عدد محاولات غير صالح.',
        err_no_questions: 'لا يحتوي هذا الاختبار على أسئلة صالحة.',
        err_quiz_not_found: 'الاختبار غير موجود.',
        err_generic: 'تعذّر إتمام الإجراء.',
        err_bad_deadline: 'أجل غير صالح.'
    },
    fr: { footerPrivacy: 'Confidentialité', footerCookies: 'Cookies', footerSource: 'Code source',
        fRandomQ: 'Mélanger les questions',
        fStreak: 'Série de bonnes réponses',
        fMatchExtra: 'Temps supplémentaire pour les questions composées',
        tipRandomQ: 'Les questions apparaissent dans un ordre différent de celui du quiz (le même pour tous les élèves).',
        tipStreak: 'Donne des points supplémentaires aux élèves qui répondent juste plusieurs fois de suite (à partir de la troisième : +50 chacune, jusqu\'à +250).',
        tipMatchExtra: 'Temps supplémentaire (en %) pour les questions d\'association et de classement, qui demandent plus de temps. Par défaut : +50 %.',
        fTimeAttack: 'Time Attack : un chronomètre global (chaque élève choisit ses minutes)',
        optRestrictSymbols: 'Sans symboles (sans . - _)',
        optRestrictNumbers: 'Sans chiffres',
        attemptsDetail: 'Tentatives par élève',
        filterStudent: 'Filtrer par élève',
        filterStudentPh: 'Saisissez un nom',
        colAttemptNo: 'Tentative',
        colAttemptDone: 'Terminée',
        colScore: 'Score',
        colWrong: 'Fausses',
        colFinishedAt: 'Date',
        attemptDone: 'Oui',
        attemptPending: 'Non',
        colPos: 'Pos.',
        colNoAnswer: 'Sans rép.',
        colStreak: 'Série',
        downloadAttemptsCsv: 'Télécharger les tentatives (CSV)',
        tipTitle: 'Nom du devoir que verront les élèves. Si vous le laissez vide, le nom du quiz est utilisé.',
        tipDeadline: 'Jusqu\'à quand on peut faire les tentatives. Ensuite, le devoir se ferme tout seul.',
        tipAttempts: 'Combien de fois chaque élève peut faire le devoir. « Illimitées » permet de le refaire jusqu\'à la date limite.',
        tipScoring: 'Quel score compte quand il y a plusieurs tentatives : le meilleur, la moyenne, le premier ou le dernier.',
        tipTime: 'Temps maximal pour chaque question. Avec « Celui de chaque question », on utilise le temps du quiz lui-même.',
        tipTimeAttack: 'Un seul chronomètre pour tout le devoir : chaque élève choisit ses minutes au début. Il remplace le temps par question.',
        tipShow: 'Après avoir répondu, l\'élève voit quelle était la bonne réponse.',
        tipShuffle: 'Les réponses de chaque question apparaissent dans un ordre aléatoire.',
        tipRestrictSymbols: 'Le nom saisi par l\'élève ne peut pas contenir les symboles . - _',
        tipRestrictNumbers: 'Le nom saisi par l\'élève ne peut pas contenir de chiffres.',
        title: 'Mes devoirs',
        langLabel: 'Langue',
        back: 'Bibliothèque', backHome: 'Accueil',
        loading: 'Chargement…',
        needLogin: 'Connecte-toi pour gérer les devoirs.',
        goLogin: 'Aller à la connexion',
        newTitle: 'Nouveau devoir',
        quizLabel: 'Quiz',
        fTitle: 'Titre',
        fDeadline: 'Date limite',
        fAttempts: 'Tentatives par élève',
        attempts1: '1 (une seule tentative)',
        attemptsUnlimited: 'Illimitées',
        fScoring: 'Notation avec plusieurs tentatives',
        scoringBest: 'La meilleure tentative',
        scoringAverage: 'La moyenne des tentatives',
        scoringFirst: 'La première tentative',
        scoringLast: 'La dernière tentative',
        colAvg: 'Score moyen',
        colFirst: 'Première tentative',
        colLast: 'Dernière tentative',
        myHomeworkLink: 'Devoirs',
        fTime: 'Temps par question',
        timeQuiz: 'Celui de chaque question',
        fShowAnswers: 'Afficher la bonne réponse après avoir répondu',
        fShuffle: 'Mélanger les réponses',
        create: 'Créer le devoir',
        createdTitle: 'Devoir créé',
        createdText: 'Partage ce lien avec tes élèves. Ils entrent avec un prénom et reçoivent un code pour continuer depuis un autre appareil.',
        code: 'Code',
        copyLink: 'Copier le lien',
        copied: 'Copié !',
        myHomework: 'Devoirs',
        empty: 'Tu n\'as encore créé aucun devoir. Crées-en un depuis la bibliothèque avec le bouton 📑.',
        results: 'Résultats',
        close: 'Fermer',
        reopen: 'Rouvrir',
        cancel: 'Annuler', reopenOk: 'Rouvrir avec cette date',
        newDeadline: 'Nouvelle date limite',
        delete: 'Supprimer',
        deleteConfirm: 'Sûr ? Les résultats sont supprimés',
        status_open: 'Ouvert',
        status_closed: 'Fermé',
        status_expired: 'Expiré',
        deadlineAt: 'Date limite : {d}',
        studentsN: '{n} élèves',
        finishedN: '{n} tentatives terminées',
        downloadCsv: 'Télécharger le CSV',
        refresh: 'Actualiser',
        noStudents: 'Personne n\'a encore rejoint.',
        colName: 'Élève',
        colState: 'État',
        colAttempts: 'Tentatives',
        colBest: 'Meilleur score',
        colCorrect: 'Correctes',
        byQuestion: 'Par question',
        colQuestion: 'Question',
        colOkPct: '% réussite', colOk: 'Correcte',
        state_finished: 'Terminé',
        'state_in-progress': 'En cours',
        'state_not-started': 'Pas commencé',
        state_expired: 'Inachevé (date limite dépassée)',
        err_deadline_too_soon: 'La date limite doit être dans au moins 1 minute.',
        err_deadline_too_far: 'La date limite ne peut pas dépasser 30 jours.',
        err_bad_attempts: 'Nombre de tentatives invalide.',
        err_no_questions: 'Ce quiz n\'a aucune question valide.',
        err_quiz_not_found: 'Quiz introuvable.',
        err_generic: 'Impossible d\'effectuer l\'action.',
        err_bad_deadline: 'Date limite invalide.'
    }
};
// Racha y tiempo medio de respuesta: «—» si el informe no los tiene (partidas antiguas o sin respuestas con tiempo).
function fmtStreak(r){ return r.streak === null || r.streak === undefined ? '—' : String(r.streak); }
function fmtSecondsOf(key){ return function(r){ var v = r[key]; return v === null || v === undefined ? '—' : v.toFixed(1) + ' s'; }; }
function t(key){
    var chain = lang === 'va' ? ['va', 'ca', 'es'] : [lang, 'en', 'es'];
    for(var i = 0; i < chain.length; i++){
        var d = i18n[chain[i]];
        if(d && d[key]) return d[key];
    }
    return key;
}
// Textos de la llista (vista, paginador i columnes del detall), compartits amb les altres pàgines de llista.
(function(){
    var extra = {
        es: { myGames: 'Partidas', viewLabel: 'Vista', viewCards: 'Tarjetas', viewDetail: 'Lista', coverLabel: 'Imagen de fondo', coverNone: 'Sin imagen', cover10: 'Imagen al 10 %', cover20: 'Imagen al 20 %', cover30: 'Imagen al 30 %', cover40: 'Imagen al 40 %', cover50: 'Imagen al 50 %', adminAll: 'Ver todos los usuarios (admin)', colOwner: 'Propietario',
            paginationPrev: 'Anterior', paginationNext: 'Siguiente', paginationPageInfo: 'Página {current} de {total}', pageSizeLabel: 'Por página', pageSizeAuto: 'Ajustar a la ventana',
            colHwTitle: 'Título', colQuiz: 'Cuestionario', colStatus: 'Estado', colDeadline: 'Límite', colStudentsN: 'Alum', colFinishedN: 'Term' },
        en: { myGames: 'Games', viewLabel: 'View', viewCards: 'Cards', viewDetail: 'List', coverLabel: 'Background image', coverNone: 'No image', cover10: 'Image at 10 %', cover20: 'Image at 20 %', cover30: 'Image at 30 %', cover40: 'Image at 40 %', cover50: 'Image at 50 %', adminAll: 'Show all users (admin)', colOwner: 'Owner',
            paginationPrev: 'Previous', paginationNext: 'Next', paginationPageInfo: 'Page {current} of {total}', pageSizeLabel: 'Per page', pageSizeAuto: 'Fit to window',
            colHwTitle: 'Title', colQuiz: 'Quiz', colStatus: 'Status', colDeadline: 'Deadline', colStudentsN: 'Stud', colFinishedN: 'Fin' },
        de: {
            myGames: 'Spiele',
            viewLabel: 'Ansicht',
            viewCards: 'Karten',
            viewDetail: 'Liste',
            coverLabel: 'Hintergrundbild',
            coverNone: 'Kein Bild',
            cover10: 'Bild mit 10 %',
            cover20: 'Bild mit 20 %',
            cover30: 'Bild mit 30 %', cover40: 'Bild mit 40 %', cover50: 'Bild mit 50 %', adminAll: 'Alle Benutzer anzeigen (Admin)', colOwner: 'Besitzer',
            paginationPrev: 'Zurück',
            paginationNext: 'Weiter',
            paginationPageInfo: 'Seite {current} von {total}',
            pageSizeLabel: 'Pro Seite',
            pageSizeAuto: 'An Fenster anpassen',
            colHwTitle: 'Titel',
            colQuiz: 'Quiz',
            colStatus: 'Status',
            colDeadline: 'Frist',
            colStudentsN: 'Schüler',
            colFinishedN: 'Fertig'
        },
        it: {
            myGames: 'Partite',
            viewLabel: 'Vista',
            viewCards: 'Schede',
            viewDetail: 'Elenco',
            coverLabel: 'Immagine di sfondo',
            coverNone: 'Nessuna immagine',
            cover10: 'Immagine al 10 %',
            cover20: 'Immagine al 20 %',
            cover30: 'Immagine al 30 %', cover40: 'Immagine al 40 %', cover50: 'Immagine al 50 %', adminAll: 'Mostra tutti gli utenti (admin)', colOwner: 'Proprietario',
            paginationPrev: 'Precedente',
            paginationNext: 'Successivo',
            paginationPageInfo: 'Pagina {current} di {total}',
            pageSizeLabel: 'Per pagina',
            pageSizeAuto: 'Adatta alla finestra',
            colHwTitle: 'Titolo',
            colQuiz: 'Quiz',
            colStatus: 'Stato',
            colDeadline: 'Scadenza',
            colStudentsN: 'Stud.',
            colFinishedN: 'Compl.'
        },
        pt: {
            myGames: 'Jogos',
            viewLabel: 'Vista',
            viewCards: 'Cartões',
            viewDetail: 'Lista',
            coverLabel: 'Imagem de fundo',
            coverNone: 'Sem imagem',
            cover10: 'Imagem a 10 %',
            cover20: 'Imagem a 20 %',
            cover30: 'Imagem a 30 %', cover40: 'Imagem a 40 %', cover50: 'Imagem a 50 %', adminAll: 'Mostrar todos os utilizadores (admin)', colOwner: 'Proprietário',
            paginationPrev: 'Anterior',
            paginationNext: 'Seguinte',
            paginationPageInfo: 'Página {current} de {total}',
            pageSizeLabel: 'Por página',
            pageSizeAuto: 'Ajustar à janela',
            colHwTitle: 'Título',
            colQuiz: 'Questionário',
            colStatus: 'Estado',
            colDeadline: 'Prazo',
            colStudentsN: 'Alun.',
            colFinishedN: 'Term.'
        },
        bg: {
            myGames: 'Игри',
            viewLabel: 'Изглед',
            viewCards: 'Карти',
            viewDetail: 'Списък',
            coverLabel: 'Фоново изображение',
            coverNone: 'Без изображение',
            cover10: 'Изображение 10 %',
            cover20: 'Изображение 20 %',
            cover30: 'Изображение 30 %', cover40: 'Изображение 40 %', cover50: 'Изображение 50 %', adminAll: 'Покажи всички потребители (админ)', colOwner: 'Собственик',
            paginationPrev: 'Назад',
            paginationNext: 'Напред',
            paginationPageInfo: 'Страница {current} от {total}',
            pageSizeLabel: 'На страница',
            pageSizeAuto: 'Побери в прозореца',
            colHwTitle: 'Заглавие',
            colQuiz: 'Куиз',
            colStatus: 'Състояние',
            colDeadline: 'Срок',
            colStudentsN: 'Уч.',
            colFinishedN: 'Зав.'
        },
        ar: {
            myGames: 'الألعاب',
            viewLabel: 'العرض',
            viewCards: 'بطاقات',
            viewDetail: 'قائمة',
            coverLabel: 'صورة الخلفية',
            coverNone: 'بدون صورة',
            cover10: 'صورة بنسبة 10 %',
            cover20: 'صورة بنسبة 20 %',
            cover30: 'صورة بنسبة 30 %', cover40: 'صورة بنسبة 40 %', cover50: 'صورة بنسبة 50 %', adminAll: 'عرض كل المستخدمين (مشرف)', colOwner: 'المالك',
            paginationPrev: 'السابق',
            paginationNext: 'التالي',
            paginationPageInfo: 'الصفحة {current} من {total}',
            pageSizeLabel: 'لكل صفحة',
            pageSizeAuto: 'ملاءمة النافذة',
            colHwTitle: 'العنوان',
            colQuiz: 'الاختبار',
            colStatus: 'الحالة',
            colDeadline: 'الأجل',
            colStudentsN: 'تلام.',
            colFinishedN: 'منتهٍ'
        },
        fr: {
            myGames: 'Parties',
            viewLabel: 'Vue',
            viewCards: 'Cartes',
            viewDetail: 'Liste',
            coverLabel: 'Image de fond',
            coverNone: 'Aucune image',
            cover10: 'Image à 10 %',
            cover20: 'Image à 20 %',
            cover30: 'Image à 30 %', cover40: 'Image à 40 %', cover50: 'Image à 50 %', adminAll: 'Afficher tous les utilisateurs (admin)', colOwner: 'Propriétaire',
            paginationPrev: 'Précédent',
            paginationNext: 'Suivant',
            paginationPageInfo: 'Page {current} sur {total}',
            pageSizeLabel: 'Par page',
            pageSizeAuto: 'Adapter à la fenêtre',
            colHwTitle: 'Titre',
            colQuiz: 'Quiz',
            colStatus: 'État',
            colDeadline: 'Limite',
            colStudentsN: 'Élèv.',
            colFinishedN: 'Term.'
        },
        ca: { myGames: 'Partides', viewLabel: 'Vista', viewCards: 'Targetes', viewDetail: 'Llista', coverLabel: 'Imatge de fons', coverNone: 'Sense imatge', cover10: 'Imatge al 10 %', cover20: 'Imatge al 20 %', cover30: 'Imatge al 30 %', cover40: 'Imatge al 40 %', cover50: 'Imatge al 50 %', adminAll: 'Mostrar tots els usuaris (admin)', colOwner: 'Propietari',
            paginationPrev: 'Anterior', paginationNext: 'Següent', paginationPageInfo: 'Pàgina {current} de {total}', pageSizeLabel: 'Per pàgina', pageSizeAuto: 'Ajustar a la finestra',
            colHwTitle: 'Títol', colQuiz: 'Qüestionari', colStatus: 'Estat', colDeadline: 'Límit', colStudentsN: 'Alum', colFinishedN: 'Acab' }
    };
    Object.keys(extra).forEach(function(l){ i18n[l] = Object.assign({}, i18n[l] || {}, extra[l]); });
})();

function fmt(key, vars){
    return t(key).replace(/\{(\w+)\}/g, function(_, k){ return String(vars[k]); });
}
document.documentElement.setAttribute('lang', lang);
(function(){ var b = document.getElementById('back'); if(b) b.textContent = t('back'); })();

function pad(n){ return n < 10 ? '0' + n : String(n); }
// Valor de <input type="datetime-local"> a partir de una fecha (hora local, sin segundos).
function toLocalInput(ms){
    var d = new Date(ms);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}
function defaultDeadline(){
    var d = new Date(Date.now() + 7 * 24 * 3600 * 1000);
    d.setHours(23, 59, 0, 0);
    return toLocalInput(d.getTime());
}
function errKey(code){ return 'err_' + String(code || 'generic').replace(/-/g, '_'); }

var copyTimer = null;
var deleteTimer = null;

var eduApp = Vue.createApp({
    template: '#hw-tpl',
    mixins: [EduhootListMixin],
    data: function(){
        var quizId = params.get('quiz');
        var code = params.get('code');
        return {
            loading: true, user: null, langTick: 0, showAll: eduhootReadShowAll(),
            // Llista: vista (tarjetes o detall), preferències compartides amb «Mis partidas» i paginador.
            listKey: 'deberes', page: eduhootReadPage('deberes'), listView: eduhootReadView('deberes'), pageSizeChoice: eduhootReadSizeChoice('deberes'), coverLevel: eduhootReadCoverLevel(),
            view: quizId ? 'new' : (code ? 'results' : 'list'),
            quizId: quizId, quizName: '', code: code,
            form: { title: '', deadline: defaultDeadline(), maxAttempts: '1', attemptScoring: 'best', timePerQuestion: '', timeAttack: false, randomQuestions: false, streak: true, matchingExtraTime: 50, restrictSymbols: false, restrictNumbers: false, showCorrectAnswers: true, randomAnswers: true },
            created: null, busy: false, error: '', copied: '',
            list: [], results: null, deleting: '', reopening: '', newDeadline: '', attemptFilter: '', hasComposite: false
        };
    },
    mounted: function(){
        var self = this;
        EduhootLang.render();
        window.addEventListener('resize', function(){ self.measure(); });
        fetch('/api/auth/me', { credentials: 'include' })
            .then(function(res){ return res.ok ? res.json() : null; })
            .then(function(user){ self.user = user; return user ? self.load() : null; })
            .catch(function(){ self.user = null; })
            .then(function(){
                self.loading = false;
                // Con la pantalla ya pintada (el paginador de la lista no existe mientras carga): medir y vigilar el paginador.
                self.$nextTick(function(){ bindLangSelect(); self.measure(); self.observePager(); });
            });
    },
    methods: {
        t: function(key){ this.langTick; return t(key); },
        quizWord: function(){ this.langTick; return eduhootQuizWord(); },
        // Administración: casilla para ver los deberes de todos los usuarios (por defecto, solo los propios).
        isAdmin: function(){ return !!(this.user && this.user.role === 'admin'); },
        listUrl: function(){ return '/api/homeworks' + eduhootListQuery(this.isAdmin() && this.showAll, this.quizFilter); },
        toggleAll: function(){ eduhootSaveShowAll(this.showAll); this.page = 1; return this.loadList(); },
        fmt: fmt,
        plain: function(html){ var d = document.createElement('div'); d.innerHTML = String(html || '').replace(/<br\s*\/?>/gi, ' '); return d.textContent || ''; },
        // Alumnat: columnes comunes amb Mis partidas (alumne, punts i % d'encert) més estat i intents.
        studentRows: function(){
            var total = this.results && this.results.questionStats ? this.results.questionStats.length : 0;
            return (this.results ? this.results.rows : []).map(function(r){
                return { rowKey: r.name, name: r.name, icon: r.icon, position: r.position, state: r.state, attempts: r.attempts, bestScore: r.bestScore, correct: r.correctCount, wrong: r.wrongCount, unanswered: r.unanswered, streak: r.streak, avgSeconds: r.avgSeconds, sumSeconds: r.sumSeconds, realSeconds: r.realSeconds, total: total || r.correctCount + r.wrongCount, weighted: r.weightedCorrect !== undefined ? r.weightedCorrect : r.correctCount, partialCount: r.partialCount || 0 };
            });
        },
        // Un renglón por intento (W28): alumne, número, si està acabat, puntuació, encerts i fallades i data.
        // Correcciones de administración sobre los registros del deber: cambiar el nombre y quitar alumnos o intentos.
        studentActions: function(){
            var self = this;
            if(!this.isAdmin() || !this.results) return [];
            return [
                { key: 'rename', icon: '✏️', title: eduhootAdminText('renameTip'), run: function(r){ self.renameStudent(r); } },
                { key: 'delete', icon: '🗑️', danger: true, title: eduhootAdminText('deleteTip'), run: function(r){ self.removeStudent(r); } }
            ];
        },
        attemptActions: function(){
            var self = this;
            if(!this.isAdmin() || !this.results) return [];
            return [{ key: 'delete', icon: '🗑️', danger: true, title: eduhootAdminText('deleteAttemptTip'), run: function(r){ self.removeAttempt(r); } }];
        },
        adminUrl: function(kind){ return '/api/homeworks/' + encodeURIComponent(this.code) + '/' + kind; },
        adminDone: function(out){ return out.error ? eduhootAdminFail(out.error) : this.loadResults(); },
        renameStudent: function(row){
            var self = this;
            return eduhootAdminAsk(row.name).then(function(next){
                if(next === null || next.trim() === '' || next.trim() === row.name) return null;
                return eduhootAdminRequest('PATCH', self.adminUrl('students'), { from: row.name, to: next.trim() }).then(function(out){ return self.adminDone(out); });
            });
        },
        removeStudent: function(row){
            var self = this;
            return eduhootAdminConfirm('deleteStudentConfirm', { name: row.name }).then(function(yes){
                if(!yes) return null;
                return eduhootAdminRequest('DELETE', self.adminUrl('students') + '?name=' + encodeURIComponent(row.name)).then(function(out){ return self.adminDone(out); });
            });
        },
        removeAttempt: function(row){
            var self = this;
            return eduhootAdminConfirm('deleteAttemptConfirm', { name: row.name, n: row.attemptNo }).then(function(yes){
                if(!yes) return null;
                return eduhootAdminRequest('DELETE', self.adminUrl('attempts') + '?name=' + encodeURIComponent(row.name) + '&attemptNo=' + encodeURIComponent(row.attemptNo)).then(function(out){ return self.adminDone(out); });
            });
        },
        attemptRows: function(){
            var out = [];
            var q = String(this.attemptFilter || '').trim().toLowerCase();
            (this.results ? this.results.rows : []).forEach(function(r){
                if(q && String(r.name).toLowerCase().indexOf(q) === -1) return;
                (r.attemptList || []).forEach(function(a){
                    out.push({ rowKey: r.name + '#' + a.attemptNo, name: r.name, icon: r.icon, attemptNo: a.attemptNo, finished: a.finished, score: a.score, correct: a.correctCount, wrong: a.wrongCount, unanswered: a.unanswered, streak: a.streak, avgSeconds: a.avgSeconds, sumSeconds: a.sumSeconds, realSeconds: a.realSeconds, finishedAt: a.finishedAt });
                });
            });
            return out;
        },
        attemptColumns: function(){
            var self = this;
            return [
                { key: 'name', label: this.t('colName'), text: function(r){ return (r.icon ? r.icon + ' ' : '') + r.name; } },
                { key: 'attemptNo', label: this.t('colAttemptNo') },
                { key: 'finished', label: this.t('colAttemptDone'), text: function(r){ return self.t(r.finished ? 'attemptDone' : 'attemptPending'); }, sortValue: function(r){ return r.finished ? 1 : 0; } },
                { key: 'score', label: this.t('colScore') },
                { key: 'correct', label: this.t('colCorrect') },
                { key: 'wrong', label: this.t('colWrong') },
                { key: 'unanswered', label: this.t('colNoAnswer') },
                { key: 'streak', label: this.t('colStreak'), text: fmtStreak },
                { key: 'avgSeconds', label: 'AvTm', tip: this.t('tipAvTmp'), headClass: 'col-time-head', text: fmtSecondsOf('avgSeconds'), sortValue: function(r){ return r.avgSeconds || 0; } },
                { key: 'sumSeconds', label: 'SuTm', tip: this.t('tipSumTmp'), headClass: 'col-time-head', text: fmtSecondsOf('sumSeconds'), sortValue: function(r){ return r.sumSeconds || 0; } },
                { key: 'realSeconds', label: 'ReTm', tip: this.t('tipRealTmp'), headClass: 'col-time-head', text: fmtSecondsOf('realSeconds'), sortValue: function(r){ return r.realSeconds || 0; } },
                { key: 'finishedAt', label: this.t('colFinishedAt'), text: function(r){ return r.finishedAt ? new Date(r.finishedAt).toLocaleString(document.documentElement.lang || undefined) : '—'; }, sortValue: function(r){ return r.finishedAt ? new Date(r.finishedAt).getTime() : 0; } }
            ];
        },
        studentColumns: function(){
            var self = this;
            var scoreKey = this.results ? { average: 'colAvg', first: 'colFirst', last: 'colLast' }[this.results.homework.scoring] : '';
            return [
                { key: 'position', label: this.t('colPos') },
                { key: 'name', label: this.t('colName'), text: function(r){ return (r.icon ? r.icon + ' ' : '') + r.name; } },
                { key: 'state', label: this.t('colState'), text: function(r){ return self.t('state_' + r.state); } },
                { key: 'attempts', label: this.t('colAttempts') },
                { key: 'bestScore', label: this.t(scoreKey || 'colBest') },
                { key: 'pct', label: this.t('colOkPct'), text: function(r){ return eduhootPctW(r.weighted, r.total, r.partialCount); }, sortValue: function(r){ return r.total ? r.weighted / r.total : 0; } },
                { key: 'wrong', label: this.t('colWrong') },
                { key: 'unanswered', label: this.t('colNoAnswer') },
                { key: 'streak', label: this.t('colStreak'), text: fmtStreak },
                { key: 'avgSeconds', label: 'AvTm', tip: this.t('tipAvTmp'), headClass: 'col-time-head', text: fmtSecondsOf('avgSeconds'), sortValue: function(r){ return r.avgSeconds || 0; } },
                { key: 'sumSeconds', label: 'SuTm', tip: this.t('tipSumTmp'), headClass: 'col-time-head', text: fmtSecondsOf('sumSeconds'), sortValue: function(r){ return r.sumSeconds || 0; } },
                { key: 'realSeconds', label: 'ReTm', tip: this.t('tipRealTmp'), headClass: 'col-time-head', text: fmtSecondsOf('realSeconds'), sortValue: function(r){ return r.realSeconds || 0; } }
            ];
        },
        headLabels: function(){ return { csv: this.t('downloadCsv'), refresh: this.t('refresh'), close: this.t('close') }; },
        questionRows: function(){
            var self = this;
            return (this.results ? this.results.questionStats : []).map(function(q){
                return { number: q.number, text: self.plain(q.question), correct: q.correct, total: q.answered, weighted: q.weighted, partialCount: q.partial };
            });
        },
        // Respuestas de cada alumno e intento (componente «answers-explorer»).
        axQuestions: function(){
            var self = this;
            return (this.results ? this.results.questionStats : []).map(function(q){ return { number: q.number, text: self.plain(q.question), expected: self.plain(q.expected) }; });
        },
        axPeople: function(){
            return (this.results ? this.results.rows : []).map(function(r){
                return { key: r.name, name: r.name, icon: r.icon || '', attempts: (r.attemptList || []).map(function(a){ return { no: a.attemptNo, score: a.score, answers: a.answers || [] }; }) };
            });
        },
        questionLabels: function(){ return { q: '#', text: this.t('colQuestion'), ok: this.t('colOkPct') }; },
        // ¿Admite más de un intento? (0 = ilimitados). Con un solo intento no hay nada que comparar entre intentos.
        multiAttempts: function(){ return !!this.results && Number(this.results.homework.maxAttempts) !== 1; },
        // Intentos permitidos y, si hay más de uno, qué puntuación cuenta (mejor, media, primero o último).
        attemptsText: function(h){
            var n = Number(h.maxAttempts);
            var text = n === 0 ? this.t('attemptsUnlimited') : String(n || 1);
            if(n === 1 || !n && n !== 0) return text;
            var mode = h.scoring || (h.options && h.options.attemptScoring) || 'best';
            var key = { average: 'scoringAverage', first: 'scoringFirst', last: 'scoringLast' }[mode] || 'scoringBest';
            return text + ' · ' + this.t(key);
        },
        // Mismos datos que la tarjeta de la lista: quiz, plazo, intentos y puntuación, alumnado y entregas.
        infoLines: function(h, students, finished){
            return [
                (h.quizId !== undefined && h.quizId !== null && h.quizId !== '' ? this.quizWord() + ' #' + h.quizId + ' · ' : '') + this.deadlineText(h),
                this.t('colAttempts') + ': ' + this.attemptsText(h),
                fmt('studentsN', { n: students }) + ' · ' + fmt('finishedN', { n: finished })
            ];
        },
        linkOf: function(h){ return window.location.origin + '/homework/?code=' + h.code; },
        stateOf: function(h){
            if(h.status === 'closed') return 'closed';
            return h.deadline < Date.now() ? 'expired' : 'open';
        },
        statusText: function(h){ return t('status_' + this.stateOf(h)); },
        deadlineText: function(h){
            return fmt('deadlineAt', { d: this.deadlineValue(h) });
        },
        // Només la data (la taula de detall ja té l'etiqueta de la columna).
        deadlineValue: function(h){
            return new Date(h.deadline).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' });
        },
        load: function(){
            if(this.view === 'new') return this.loadQuiz();
            if(this.view === 'results') return this.loadResults();
            return this.loadList();
        },
        loadQuiz: function(){
            var self = this;
            return fetch('/api/quizzes/' + encodeURIComponent(this.quizId), { credentials: 'include' })
                .then(function(res){ return res.ok ? res.json() : null; })
                .then(function(q){
                    if(!q) return;
                    self.quizName = q.name || '';
                    if(!self.form.title) self.form.title = q.name || '';
                    // Con preguntas de relacionar u ordenar se ofrece el tiempo extra.
                    self.hasComposite = (q.questions || []).some(function(x){ return x && (x.type === 'matching' || x.type === 'order'); });
                });
        },
        loadList: function(){
            var self = this;
            return fetch(this.listUrl(), { credentials: 'include' }).then(function(res){ return res.ok ? res.json() : []; })
                .then(function(list){ self.list = list; })
                .then(function(){ self.$nextTick(function(){ self.measure(); self.observePager(); }); });
        },
        loadResults: function(){
            var self = this;
            return fetch('/api/homeworks/' + encodeURIComponent(this.code) + '/results', { credentials: 'include' })
                .then(function(res){ if(!res.ok) throw new Error('x'); return res.json(); })
                .then(function(r){ self.results = r; self.error = ''; })
                .catch(function(){ self.error = 'err_generic'; self.view = 'list'; return self.loadList(); });
        },
        create: function(){
            var self = this;
            var f = this.form;
            var deadline = new Date(f.deadline).getTime();
            if(!isFinite(deadline)){ this.error = 'err_bad_deadline'; return; }
            this.busy = true;
            this.error = '';
            var options = { showCorrectAnswers: !!f.showCorrectAnswers, randomAnswers: !!f.randomAnswers };
            if(Number(f.maxAttempts) !== 1) options.attemptScoring = ['average', 'first', 'last'].includes(f.attemptScoring) ? f.attemptScoring : 'best';
            options.randomQuestions = !!f.randomQuestions;
            options.streak = !!f.streak;
            if(this.hasComposite) options.matchingExtraTime = Number(f.matchingExtraTime) || 50;
            options.restrictSymbols = !!f.restrictSymbols;
            options.restrictNumbers = !!f.restrictNumbers;
            if(f.timeAttack) options.timeAttack = true;
            else if(f.timePerQuestion) options.timePerQuestion = Number(f.timePerQuestion);
            fetch('/api/homeworks', {
                method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ quizId: this.quizId, title: f.title, deadline: deadline, maxAttempts: Number(f.maxAttempts), options: options })
            }).then(function(res){ return res.json().then(function(b){ return { ok: res.ok, body: b }; }); })
            .then(function(r){
                self.busy = false;
                if(!r.ok){ self.error = errKey(r.body.error); return; }
                self.created = r.body.homework;
            }).catch(function(){ self.busy = false; self.error = 'err_generic'; });
        },
        copy: function(h){
            var self = this;
            var link = this.linkOf(h);
            var done = function(){ self.copied = h.code; clearTimeout(copyTimer); copyTimer = setTimeout(function(){ self.copied = ''; }, 2000); };
            if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(link).then(done, done); }
            else done();
        },
        patch: function(h, body){
            var self = this;
            return fetch('/api/homeworks/' + encodeURIComponent(h.code), {
                method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
            }).then(function(res){ return res.json().then(function(b){ return { ok: res.ok, body: b }; }); })
            .then(function(r){ self.error = r.ok ? '' : errKey(r.body.error); return self.loadList(); });
        },
        setStatus: function(h, status){ return this.patch(h, { status: status }); },
        reopen: function(h){
            // Siempre pide la fecha de cierre, aunque el plazo siga vigente, para que el profesorado pueda cambiarla.
            // Si el plazo aún no ha vencido se propone el actual; si no, una semana vista.
            this.reopening = h.code;
            this.newDeadline = h.deadline > Date.now() ? toLocalInput(h.deadline) : defaultDeadline();
        },
        cancelReopen: function(){ this.reopening = ''; },
        confirmReopen: function(h){
            var ms = new Date(this.newDeadline).getTime();
            this.reopening = '';
            return this.patch(h, { deadline: ms });
        },
        askDelete: function(h){
            var self = this;
            if(this.deleting !== h.code){
                this.deleting = h.code;
                clearTimeout(deleteTimer);
                deleteTimer = setTimeout(function(){ self.deleting = ''; }, 4000);
                return;
            }
            this.deleting = '';
            fetch('/api/homeworks/' + encodeURIComponent(h.code), { method: 'DELETE', credentials: 'include' })
                .then(function(){ return self.loadList(); });
        }
    }
});
eduhootRegisterResultsTables(eduApp);
eduhootRegisterAnswersExplorer(eduApp);
var app = eduApp.mount('#hw-app');

function bindLangSelect(){
    var select = document.getElementById('lang-select');
    if(!select || select.__bound) return;
    select.__bound = true;
    EduhootLang.render();
    select.value = lang;
    select.addEventListener('change', function(){ EduhootLang.persist(select.value); window.location.reload(); });
}
