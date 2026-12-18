var socket = null;
try{
    if(typeof io !== 'undefined'){
        socket = io();
    }
}catch(e){
    socket = null;
}
// Estado reactivo: las tarjetas de preguntas y el idioma de la interfaz.
var questionCards = Vue.reactive([]);
var nextQuestionUid = 1;
var editingId = null;
// single: número (desde 1) de la única pregunta que se edita (?question=N, desde la pantalla del quiz); 0 = todo el quiz.
var ui = Vue.reactive({ lang: EduhootLang.init(), single: 0, quizId: '' });
// Barra fija de acciones: se ve si ni el bloque de arriba ni el de abajo están en pantalla y no hay teclado virtual.
var PAGE_SIZES = [6, 12, 24, 48, 96];
var PAGE_SIZE = PAGE_SIZES[0];
var PAGE_SIZE_KEY = 'eduhoot-creator-page-size';
function readPageSize(){
    try{ var v = parseInt(localStorage.getItem(PAGE_SIZE_KEY), 10); if(PAGE_SIZES.indexOf(v) !== -1) return v; }catch(e){}
    return PAGE_SIZE;
}
// Paginador de las preguntas (arriba, abajo y flotante). Todas las tarjetas siguen en la página: solo se ocultan las de otras páginas.
var LIST_VIEW_KEY = 'eduhoot-creator-view';
function readListView(){
    try{ return localStorage.getItem(LIST_VIEW_KEY) === 'list' ? 'list' : 'cards'; }catch(e){ return 'cards'; }
}
var pager = Vue.reactive({ view: readListView(), page: 1, size: readPageSize(), topVisible: false, bottomVisible: false, ready: false });
var fixedBar = Vue.reactive({ ready: false, topVisible: false, bottomVisible: false, keyboard: false });
// Datos del quiz (panel «Configuración») y estado de la sesión. La plantilla
// de Vue los lee y los escribe directamente (Subfase B, bloque 2).
var form = Vue.reactive({ name: '', tags: '', visibility: 'private', allowClone: false, language: '', license: '', description: '' });
var session = Vue.reactive({ authenticated: false, knownTags: [] });
function getAnonOwnerToken(){
    var key = 'anonOwnerToken';
    var existing = localStorage.getItem(key);
    if(existing) return existing;
    var arr = new Uint8Array(16);
    crypto.getRandomValues(arr);
    var token = Array.from(arr).map(function(b){ return b.toString(16).padStart(2,'0'); }).join('');
    localStorage.setItem(key, token);
    return token;
}

function rememberClaimableQuizId(id){
    if(id === undefined || id === null || session.authenticated) return;
    try{
        var stored = JSON.parse(localStorage.getItem('localQuizzes') || '[]');
        var idText = String(id);
        var exists = stored.some(function(x){ return String(x) === idText; });
        if(!exists){
            stored.push(id);
            localStorage.setItem('localQuizzes', JSON.stringify(stored));
        }
    }catch(e){}
}

var i18n = {
    es: {
        dlgOk: 'Aceptar',
        dlgCancel: 'Cancelar',
        vTitle: 'Faltan datos',
        vIntro: 'Para guardar el cuestionario hace falta:',
        vName: 'Un nombre de al menos 3 caracteres.',
        vTags: 'Al menos 1 etiqueta.',
        vBlank: 'La pregunta {n} no tiene texto.',
        errTitle: 'No se ha podido guardar',
        back: 'Biblioteca', backHome: 'Inicio',
        title: 'Creador de cuestionarios',
        subtitle: 'Diseña las preguntas y guarda tu juego para lanzarlo cuando quieras.',
        langLabel: 'Idioma',
        configEyebrow: 'Configuración',
        configTitle: 'Datos del cuestionario',
        configDesc: 'Ponle un nombre para identificarlo en la biblioteca.',
        quizTitle: 'Título del cuestionario',
        tagsLabel: 'Etiquetas (separadas por comas)',
        visibilityLabel: 'Visibilidad del cuestionario',
        visibilityPrivate: 'Solo yo (privado)',
        visibilityUnlisted: 'Por enlace/ID',
        visibilityPublic: 'Público en la biblioteca',
        publicWarning: 'Al publicar el cuestionario se guardará como parte de la biblioteca global y no podrás editarlo después sin sesión.',
        allowCloneLabel: 'Permitir copia',
        languageLabel: 'Idioma del contenido (opcional)',
        licenseLabel: 'Licencia (opcional)',
        descriptionLabel: 'Descripción (opcional)',
        detailsLegend: 'Datos del cuestionario (opcionales)',
        paginationPrev: 'Anterior',
        paginationNext: 'Siguiente',
        paginationPageInfo: 'Página {current} de {total}',
        pageSizeLabel: 'Por página',
        tfHint: 'Marca cuál es la correcta.',
        quizCorrectHint: 'Marca la respuesta correcta.',
        libViewLabel: 'Vista',
        libViewCards: 'Tarjetas',
        libViewDetail: 'Lista',
        suggestedTags: 'Etiquetas usadas (toca para añadir)',
        questionsEyebrow: 'Preguntas',
        questionsTitle: 'Construye las preguntas',
        questionsDesc: 'Añade respuestas y elige el modo de cada pregunta.',
        addQuestion: '+ Añadir pregunta',
        moveUp: 'Subir pregunta',
        moveDown: 'Bajar pregunta',
        moveToPosition: 'Mover a la posición',
        clearQuestions: 'Vaciar preguntas',
        replaceFromFile: 'Reemplazar desde fichero…',
        confirmClearQuestions: '¿Borrar todas las preguntas del cuestionario? Podrás cancelar saliendo sin guardar.',
        confirmReplaceQuestions: '¿Borrar todas las preguntas y cargar las del fichero?',
        questionsLoadedSuffix: 'preguntas cargadas desde el fichero',
        questionsFileError: 'No se pudo leer el fichero.',
        btnSave: 'Guardar el cuestionario',
        btnPlayLocal: 'Jugar sin guardar',
        btnCancel: 'Cancelar y volver',
        backToQuiz: 'Volver al cuestionario',
        btnSaveShort: 'Guardar',
        leaveEdit: 'Editar',
        leaveDiscard: 'No guardar',
        editingQuestion: 'Editando solo una pregunta. Al guardar o cancelar vuelves a la pantalla de la que vienes.',
        quizWord: 'Cuestionario',
        localInfo: 'Sin sesión: “Guardar” o “Jugar sin guardar” crean un cuestionario anónimo. Si es Solo yo caduca en 24h; Por enlace/Público se guarda globalmente. Con sesión se guarda en tu usuario.',
        questionLabel: 'Enunciado',
        answerLabel: 'Respuesta',
        correctLabel: 'Respuesta correcta (1-4)',
        questionTypeLabel: 'Modo de pregunta',
        questionTypeSingle: 'Respuesta única (1 correcta)',
        questionTypeMultiple: 'Respuesta múltiple',
        questionTypeTf: 'Verdadero / Falso',
        questionTypeShort: 'Respuesta corta',
        questionTypeNumeric: 'Numérica',
        questionTypePoll: 'Encuesta (sin puntuación)',
        questionTypeMatching: 'Correspondencia (emparejar)',
        matchingHint: 'Escribe cada pareja. En la partida, la columna derecha se baraja.',
        matchingLeft: 'Izquierda',
        matchingRight: 'Derecha',
        matchingAddPair: '+ Añadir pareja',
        matchingImpostors: 'Impostoras: elementos de la derecha sin pareja (opcional)',
        matchingAddImpostor: '+ Añadir impostora',
        matchingCount: '{n} de 8 elementos en la columna derecha',
        matchingRemove: 'Quitar',
        matchingErrorPairs: 'Pregunta {n}: la correspondencia necesita al menos 2 parejas completas.',
        matchingErrorIncomplete: 'Pregunta {n}: completa las dos columnas de cada pareja o quítala.',
        matchingErrorDuplicate: 'Pregunta {n}: los elementos de la derecha no se pueden repetir.',
        matchingErrorMax: 'Pregunta {n}: como máximo 8 elementos en la columna derecha.',
        questionTypeOrder: 'Ordenar',
        orderHint: 'Escribe los elementos en el orden correcto. En la partida, se barajan.',
        orderItemLabel: 'Elemento {n}',
        orderAddItem: '+ Añadir elemento',
        orderCount: '{n} de 8 elementos',
        orderGradingLabel: 'Puntuación',
        orderGradingAbsolute: 'Posición absoluta (parcial)',
        orderGradingAll: 'Todo o nada',
        orderGradingRelativeCorrect: 'Relativa a la posición correcta',
        orderGradingNextExclude: 'Relativa al siguiente (sin contar el último)',
        orderGradingNextInclude: 'Relativa al siguiente (contando el último)',
        orderGradingOnePrevNext: 'Relativa al anterior y al siguiente',
        orderGradingAllPrevNext: 'Relativa a todos los anteriores y siguientes',
        orderGradingLongestOrdered: 'Subconjunto ordenado más largo',
        orderGradingLongestContiguous: 'Subconjunto contiguo más largo',
        orderLayoutLabel: 'Disposición',
        orderLayoutVertical: 'Vertical',
        orderLayoutHorizontal: 'Horizontal',
        orderErrorItems: 'Pregunta {n}: ordenar necesita al menos 2 elementos.',
        orderErrorMax: 'Pregunta {n}: como máximo 8 elementos.',
        orderErrorDuplicate: 'Pregunta {n}: los elementos no se pueden repetir.',
        questionTypeMultiHint: 'Marca todas las respuestas correctas.',
        questionTimeLabel: 'Tiempo límite (segundos)',
        shortAnswersLabel: 'Respuestas válidas (separadas por |)',
        numericAnswerLabel: 'Respuesta numérica',
        numericToleranceLabel: 'Tolerancia (±)',
        imageLabel: 'Imagen (URL opcional)',
        videoLabel: 'Video (URL opcional)',
        namePlaceholder: 'Ej: Repaso de energía',
        tagsPlaceholder: 'ej: física, 2ºESO, energía',
        languagePlaceholder: 'ej: español, català, english',
        licensePlaceholder: 'ej: CC BY-SA 4.0',
        descriptionPlaceholder: 'Breve descripción del cuestionario',
        urlPlaceholder: 'https://...',
        playErrorName: 'Ponle un nombre',
        playErrorTags: 'Añade al menos una etiqueta',
        playErrorQuestions: 'Añade preguntas',
        loadError: 'No se pudo cargar el cuestionario.',
        saveError: 'No se pudo guardar el cuestionario.',
        saveOk: 'Cuestionario actualizado',
        confirmCancel: '¿Seguro que quieres salir? Se perderán los cambios.',
        realtimeError: 'No se pudo conectar con el servidor en tiempo real. Recarga la página e inténtalo de nuevo.',
        fixedActionsLabel: 'Acciones del cuestionario',
    },
    en: {
        dlgOk: 'OK',
        dlgCancel: 'Cancel',
        vTitle: 'Missing information',
        vIntro: 'To save the quiz you need:',
        vName: 'A name of at least 3 characters.',
        vTags: 'At least 1 tag.',
        vBlank: 'Question {n} has no text.',
        errTitle: 'Could not save',
        back: 'Library', backHome: 'Home',
        title: 'Quiz builder',
        subtitle: 'Design questions and save your game to launch whenever you want.',
        langLabel: 'Language',
        configEyebrow: 'Settings',
        configTitle: 'Quiz data',
        configDesc: 'Give it a name to identify it in the library.',
        quizTitle: 'Quiz title',
        tagsLabel: 'Tags (comma separated)',
        visibilityLabel: 'Quiz visibility',
        visibilityPrivate: 'Only me (private)',
        visibilityUnlisted: 'By link/ID',
        visibilityPublic: 'Public in library',
        publicWarning: 'Public quizzes become part of the global library and cannot be edited later unless you sign in.',
        allowCloneLabel: 'Allow copy',
        languageLabel: 'Content language (optional)',
        licenseLabel: 'License (optional)',
        descriptionLabel: 'Description (optional)',
        detailsLegend: 'Quiz details (optional)',
        paginationPrev: 'Previous',
        paginationNext: 'Next',
        paginationPageInfo: 'Page {current} of {total}',
        pageSizeLabel: 'Per page',
        tfHint: 'Select the correct one.',
        quizCorrectHint: 'Select the correct answer.',
        libViewLabel: 'View',
        libViewCards: 'Cards',
        libViewDetail: 'List',
        suggestedTags: 'Suggested tags (tap to add)',
        questionsEyebrow: 'Questions',
        questionsTitle: 'Build the questions',
        questionsDesc: 'Add answers and choose a mode for each question.',
        addQuestion: '+ Add question',
        moveUp: 'Move question up',
        moveDown: 'Move question down',
        moveToPosition: 'Move to position',
        clearQuestions: 'Clear questions',
        replaceFromFile: 'Replace from file…',
        confirmClearQuestions: 'Delete all the questions in this quiz? You can undo it by leaving without saving.',
        confirmReplaceQuestions: 'Delete all questions and load the ones from the file?',
        questionsLoadedSuffix: 'questions loaded from the file',
        questionsFileError: 'The file could not be read.',
        btnSave: 'Save quiz',
        btnPlayLocal: 'Play without saving',
        btnCancel: 'Cancel and go back',
        backToQuiz: 'Back to the quiz',
        btnSaveShort: 'Save',
        leaveEdit: 'Keep editing',
        leaveDiscard: 'Don\'t save',
        editingQuestion: 'Editing a single question. When you save or cancel you go back to where you came from.',
        quizWord: 'Quiz',
        localInfo: 'Without session: “Save” or “Play without saving” create an anonymous quiz. "Only me" expires in 24h; "By link/Public" is stored globally. With session, it is saved to your user.',
        questionLabel: 'Question',
        answerLabel: 'Answer',
        correctLabel: 'Correct answer (1-4)',
        questionTypeLabel: 'Question mode',
        questionTypeSingle: 'Quiz (1 correct)',
        questionTypeMultiple: 'Multiple answers',
        questionTypeTf: 'True / False',
        questionTypeShort: 'Short answer',
        questionTypeNumeric: 'Numeric',
        questionTypePoll: 'Poll (unscored)',
        questionTypeMatching: 'Matching (pair up)',
        matchingHint: 'Write each pair. During the game, the right column is shuffled.',
        matchingLeft: 'Left',
        matchingRight: 'Right',
        matchingAddPair: '+ Add pair',
        matchingImpostors: 'Distractors: right-column items with no pair (optional)',
        matchingAddImpostor: '+ Add distractor',
        matchingCount: '{n} of 8 items in the right column',
        matchingRemove: 'Remove',
        matchingErrorPairs: 'Question {n}: matching needs at least 2 complete pairs.',
        matchingErrorIncomplete: 'Question {n}: fill in both columns of each pair or remove it.',
        matchingErrorDuplicate: 'Question {n}: right-column items cannot be repeated.',
        matchingErrorMax: 'Question {n}: at most 8 items in the right column.',
        questionTypeOrder: 'Order (sort)',
        orderHint: 'Write the items in the correct order. During the game, they are shuffled.',
        orderItemLabel: 'Item {n}',
        orderAddItem: '+ Add item',
        orderCount: '{n} of 8 items',
        orderGradingLabel: 'Scoring',
        orderGradingAbsolute: 'Absolute position (partial)',
        orderGradingAll: 'All or nothing',
        orderGradingRelativeCorrect: 'Relative to the correct position',
        orderGradingNextExclude: 'Relative to the next item (not counting the last)',
        orderGradingNextInclude: 'Relative to the next item (counting the last)',
        orderGradingOnePrevNext: 'Relative to the previous and next items',
        orderGradingAllPrevNext: 'Relative to all previous and next items',
        orderGradingLongestOrdered: 'Longest ordered subset',
        orderGradingLongestContiguous: 'Longest contiguous subset',
        orderLayoutLabel: 'Layout',
        orderLayoutVertical: 'Vertical',
        orderLayoutHorizontal: 'Horizontal',
        orderErrorItems: 'Question {n}: ordering needs at least 2 items.',
        orderErrorMax: 'Question {n}: at most 8 items.',
        orderErrorDuplicate: 'Question {n}: items cannot be repeated.',
        questionTypeMultiHint: 'Check every answer that counts.',
        questionTimeLabel: 'Time limit (seconds)',
        shortAnswersLabel: 'Accepted answers (separated by |)',
        numericAnswerLabel: 'Numeric answer',
        numericToleranceLabel: 'Tolerance (±)',
        imageLabel: 'Image (optional URL)',
        videoLabel: 'Video (optional URL)',
        namePlaceholder: 'e.g. Energy review',
        tagsPlaceholder: 'e.g. physics, grade8, energy',
        languagePlaceholder: 'e.g. english, español, català',
        licensePlaceholder: 'e.g. CC BY-SA 4.0',
        descriptionPlaceholder: 'Brief description of the quiz',
        urlPlaceholder: 'https://...',
        playErrorName: 'Give it a name',
        playErrorTags: 'Add at least one tag',
        playErrorQuestions: 'Add questions',
        loadError: 'Could not load quiz.',
        saveError: 'Could not save quiz.',
        saveOk: 'Quiz updated',
        confirmCancel: 'Are you sure? Changes will be lost.',
        realtimeError: 'Could not connect to the real-time server. Reload the page and try again.',
        fixedActionsLabel: 'Quiz actions',
    },
    de: {
        dlgOk: 'OK',
        dlgCancel: 'Abbrechen',
        vTitle: 'Angaben fehlen',
        vIntro: 'Zum Speichern des Quiz ist erforderlich:',
        vName: 'Ein Name mit mindestens 3 Zeichen.',
        vTags: 'Mindestens 1 Schlagwort.',
        vBlank: 'Frage {n} hat keinen Text.',
        errTitle: 'Speichern nicht möglich',
        back: 'Bibliothek', backHome: 'Startseite',
        title: 'Quiz-Editor',
        subtitle: 'Entwirf Fragen und speichere dein Spiel, um es jederzeit zu starten.',
        langLabel: 'Sprache',
        configEyebrow: 'Einstellungen',
        configTitle: 'Quiz-Daten',
        configDesc: 'Gib ihm einen Namen, um ihn in der Bibliothek zu erkennen.',
        quizTitle: 'Quiz-Titel',
        tagsLabel: 'Tags (durch Kommas getrennt)',
        visibilityLabel: 'Sichtbarkeit des Quiz',
        visibilityPrivate: 'Nur ich (privat)',
        visibilityUnlisted: 'Per Link/ID',
        visibilityPublic: 'Öffentlich in der Bibliothek',
        publicWarning: 'Öffentliche Quiz werden Teil der globalen Bibliothek und können später nur nach Anmeldung bearbeitet werden.',
        allowCloneLabel: 'Kopieren erlauben',
        languageLabel: 'Sprache des Inhalts (optional)',
        licenseLabel: 'Lizenz (optional)',
        descriptionLabel: 'Beschreibung (optional)',
        detailsLegend: 'Quiz-Angaben (optional)',
        paginationPrev: 'Zurück',
        paginationNext: 'Weiter',
        paginationPageInfo: 'Seite {current} von {total}',
        pageSizeLabel: 'Pro Seite',
        tfHint: 'Wähle die richtige aus.',
        quizCorrectHint: 'Wähle die richtige Antwort aus.',
        libViewLabel: 'Ansicht',
        libViewCards: 'Karten',
        libViewDetail: 'Liste',
        suggestedTags: 'Vorgeschlagene Tags (zum Hinzufügen tippen)',
        questionsEyebrow: 'Fragen',
        questionsTitle: 'Fragen erstellen',
        questionsDesc: 'Füge Antworten hinzu und wähle für jede Frage einen Modus.',
        addQuestion: '+ Frage hinzufügen',
        moveUp: 'Frage nach oben',
        moveDown: 'Frage nach unten',
        moveToPosition: 'An Position verschieben',
        clearQuestions: 'Fragen leeren',
        replaceFromFile: 'Aus Datei ersetzen…',
        confirmClearQuestions: 'Alle Fragen dieses Quiz löschen? Du kannst abbrechen, indem du ohne Speichern gehst.',
        confirmReplaceQuestions: 'Alle Fragen löschen und die aus der Datei laden?',
        questionsLoadedSuffix: 'Fragen aus der Datei geladen',
        questionsFileError: 'Die Datei konnte nicht gelesen werden.',
        btnSave: 'Quiz speichern',
        btnPlayLocal: 'Ohne Speichern spielen',
        btnCancel: 'Abbrechen und zurück',
        backToQuiz: 'Zurück zum Quiz',
        btnSaveShort: 'Speichern',
        leaveEdit: 'Weiter bearbeiten',
        leaveDiscard: 'Nicht speichern',
        editingQuestion: 'Nur eine Frage wird bearbeitet. Nach Speichern oder Abbrechen kehrst du zur vorherigen Seite zurück.',
        quizWord: 'Quiz',
        localInfo: 'Ohne Sitzung erzeugen „Speichern“ oder „Ohne Speichern spielen“ ein anonymes Quiz. „Nur ich“ läuft nach 24 h ab; „Per Link/Öffentlich“ wird global gespeichert. Mit Sitzung wird es in deinem Konto gespeichert.',
        questionLabel: 'Frage',
        answerLabel: 'Antwort',
        correctLabel: 'Richtige Antwort (1-4)',
        questionTypeLabel: 'Fragemodus',
        questionTypeSingle: 'Quiz (1 richtig)',
        questionTypeMultiple: 'Mehrere Antworten',
        questionTypeTf: 'Wahr / Falsch',
        questionTypeShort: 'Kurzantwort',
        questionTypeNumeric: 'Zahl',
        questionTypePoll: 'Umfrage (ohne Punkte)',
        questionTypeMatching: 'Zuordnen (Paare bilden)',
        matchingHint: 'Schreibe jedes Paar. Im Spiel wird die rechte Spalte gemischt.',
        matchingLeft: 'Links',
        matchingRight: 'Rechts',
        matchingAddPair: '+ Paar hinzufügen',
        matchingImpostors: 'Ablenker: Elemente der rechten Spalte ohne Paar (optional)',
        matchingAddImpostor: '+ Ablenker hinzufügen',
        matchingCount: '{n} von 8 Elementen in der rechten Spalte',
        matchingRemove: 'Entfernen',
        matchingErrorPairs: 'Frage {n}: Die Zuordnung braucht mindestens 2 vollständige Paare.',
        matchingErrorIncomplete: 'Frage {n}: Fülle beide Spalten jedes Paars aus oder entferne es.',
        matchingErrorDuplicate: 'Frage {n}: Elemente der rechten Spalte dürfen sich nicht wiederholen.',
        matchingErrorMax: 'Frage {n}: höchstens 8 Elemente in der rechten Spalte.',
        questionTypeOrder: 'Reihenfolge (sortieren)',
        orderHint: 'Schreibe die Elemente in der richtigen Reihenfolge. Im Spiel werden sie gemischt.',
        orderItemLabel: 'Element {n}',
        orderAddItem: '+ Element hinzufügen',
        orderCount: '{n} von 8 Elementen',
        orderGradingLabel: 'Bewertung',
        orderGradingAbsolute: 'Absolute Position (teilweise)',
        orderGradingAll: 'Alles oder nichts',
        orderGradingRelativeCorrect: 'Relativ zur richtigen Position',
        orderGradingNextExclude: 'Relativ zum nächsten Element (ohne das letzte)',
        orderGradingNextInclude: 'Relativ zum nächsten Element (mit dem letzten)',
        orderGradingOnePrevNext: 'Relativ zum vorherigen und nächsten Element',
        orderGradingAllPrevNext: 'Relativ zu allen vorherigen und nächsten Elementen',
        orderGradingLongestOrdered: 'Längste geordnete Teilmenge',
        orderGradingLongestContiguous: 'Längste zusammenhängende Teilmenge',
        orderLayoutLabel: 'Anordnung',
        orderLayoutVertical: 'Vertikal',
        orderLayoutHorizontal: 'Horizontal',
        orderErrorItems: 'Frage {n}: Die Reihenfolge braucht mindestens 2 Elemente.',
        orderErrorMax: 'Frage {n}: höchstens 8 Elemente.',
        orderErrorDuplicate: 'Frage {n}: Elemente dürfen sich nicht wiederholen.',
        questionTypeMultiHint: 'Markiere jede Antwort, die zählt.',
        questionTimeLabel: 'Zeitlimit (Sekunden)',
        shortAnswersLabel: 'Akzeptierte Antworten (getrennt durch |)',
        numericAnswerLabel: 'Zahlenantwort',
        numericToleranceLabel: 'Toleranz (±)',
        imageLabel: 'Bild (optionale URL)',
        videoLabel: 'Video (optionale URL)',
        namePlaceholder: 'z. B. Wiederholung Energie',
        tagsPlaceholder: 'z. B. Physik, Klasse8, Energie',
        languagePlaceholder: 'z. B. Deutsch, español, català',
        licensePlaceholder: 'z. B. CC BY-SA 4.0',
        descriptionPlaceholder: 'Kurze Beschreibung des Quiz',
        urlPlaceholder: 'https://...',
        playErrorName: 'Gib einen Namen an',
        playErrorTags: 'Füge mindestens einen Tag hinzu',
        playErrorQuestions: 'Füge Fragen hinzu',
        loadError: 'Quiz konnte nicht geladen werden.',
        saveError: 'Quiz konnte nicht gespeichert werden.',
        saveOk: 'Quiz aktualisiert',
        confirmCancel: 'Sicher? Änderungen gehen verloren.',
        realtimeError: 'Verbindung zum Echtzeit-Server nicht möglich. Lade die Seite neu und versuche es erneut.',
        fixedActionsLabel: 'Quiz-Aktionen'
    },
    it: {
        dlgOk: 'OK',
        dlgCancel: 'Annulla',
        vTitle: 'Dati mancanti',
        vIntro: 'Per salvare il quiz serve:',
        vName: 'Un nome di almeno 3 caratteri.',
        vTags: 'Almeno 1 etichetta.',
        vBlank: 'La domanda {n} non ha testo.',
        errTitle: 'Impossibile salvare',
        back: 'Libreria', backHome: 'Home',
        title: 'Editor di quiz',
        subtitle: 'Crea le domande e salva la tua partita per avviarla quando vuoi.',
        langLabel: 'Lingua',
        configEyebrow: 'Impostazioni',
        configTitle: 'Dati del quiz',
        configDesc: 'Dagli un nome per riconoscerlo nella libreria.',
        quizTitle: 'Titolo del quiz',
        tagsLabel: 'Tag (separati da virgole)',
        visibilityLabel: 'Visibilità del quiz',
        visibilityPrivate: 'Solo io (privato)',
        visibilityUnlisted: 'Tramite link/ID',
        visibilityPublic: 'Pubblico nella libreria',
        publicWarning: 'I quiz pubblici entrano nella libreria globale e in seguito non si possono modificare senza accedere.',
        allowCloneLabel: 'Consenti la copia',
        languageLabel: 'Lingua del contenuto (facoltativa)',
        licenseLabel: 'Licenza (facoltativa)',
        descriptionLabel: 'Descrizione (facoltativa)',
        detailsLegend: 'Dati del quiz (facoltativi)',
        paginationPrev: 'Precedente',
        paginationNext: 'Successivo',
        paginationPageInfo: 'Pagina {current} di {total}',
        pageSizeLabel: 'Per pagina',
        tfHint: 'Seleziona quella corretta.',
        quizCorrectHint: 'Seleziona la risposta corretta.',
        libViewLabel: 'Vista',
        libViewCards: 'Schede',
        libViewDetail: 'Elenco',
        suggestedTags: 'Tag suggeriti (tocca per aggiungere)',
        questionsEyebrow: 'Domande',
        questionsTitle: 'Crea le domande',
        questionsDesc: 'Aggiungi le risposte e scegli una modalità per ogni domanda.',
        addQuestion: '+ Aggiungi domanda',
        moveUp: 'Sposta su',
        moveDown: 'Sposta giù',
        moveToPosition: 'Sposta alla posizione',
        clearQuestions: 'Svuota domande',
        replaceFromFile: 'Sostituisci da file…',
        confirmClearQuestions: 'Eliminare tutte le domande del quiz? Puoi annullare uscendo senza salvare.',
        confirmReplaceQuestions: 'Eliminare tutte le domande e caricare quelle del file?',
        questionsLoadedSuffix: 'domande caricate dal file',
        questionsFileError: 'Impossibile leggere il file.',
        btnSave: 'Salva il quiz',
        btnPlayLocal: 'Gioca senza salvare',
        btnCancel: 'Annulla e torna indietro',
        backToQuiz: 'Torna al quiz',
        btnSaveShort: 'Salva',
        leaveEdit: 'Continua a modificare',
        leaveDiscard: 'Non salvare',
        editingQuestion: 'Modifica di una sola domanda. Quando salvi o annulli torni alla schermata di provenienza.',
        quizWord: 'Questionario',
        localInfo: 'Senza sessione, «Salva» o «Gioca senza salvare» creano un quiz anonimo. «Solo io» scade dopo 24 h; «Tramite link/Pubblico» viene salvato globalmente. Con una sessione viene salvato nel tuo account.',
        questionLabel: 'Domanda',
        answerLabel: 'Risposta',
        correctLabel: 'Risposta corretta (1-4)',
        questionTypeLabel: 'Modalità della domanda',
        questionTypeSingle: 'Quiz (1 corretta)',
        questionTypeMultiple: 'Risposte multiple',
        questionTypeTf: 'Vero / Falso',
        questionTypeShort: 'Risposta breve',
        questionTypeNumeric: 'Numerica',
        questionTypePoll: 'Sondaggio (senza punti)',
        questionTypeMatching: 'Abbinamento (coppie)',
        matchingHint: 'Scrivi ogni coppia. Durante la partita la colonna di destra viene mescolata.',
        matchingLeft: 'Sinistra',
        matchingRight: 'Destra',
        matchingAddPair: '+ Aggiungi coppia',
        matchingImpostors: 'Distrattori: elementi della colonna di destra senza coppia (facoltativo)',
        matchingAddImpostor: '+ Aggiungi distrattore',
        matchingCount: '{n} su 8 elementi nella colonna di destra',
        matchingRemove: 'Rimuovi',
        matchingErrorPairs: 'Domanda {n}: l\'abbinamento richiede almeno 2 coppie complete.',
        matchingErrorIncomplete: 'Domanda {n}: compila entrambe le colonne di ogni coppia o rimuovila.',
        matchingErrorDuplicate: 'Domanda {n}: gli elementi della colonna di destra non possono ripetersi.',
        matchingErrorMax: 'Domanda {n}: al massimo 8 elementi nella colonna di destra.',
        questionTypeOrder: 'Ordine (ordinare)',
        orderHint: 'Scrivi gli elementi nell\'ordine corretto. Durante la partita vengono mescolati.',
        orderItemLabel: 'Elemento {n}',
        orderAddItem: '+ Aggiungi elemento',
        orderCount: '{n} su 8 elementi',
        orderGradingLabel: 'Valutazione',
        orderGradingAbsolute: 'Posizione assoluta (parziale)',
        orderGradingAll: 'Tutto o niente',
        orderGradingRelativeCorrect: 'Relativa alla posizione corretta',
        orderGradingNextExclude: 'Relativa all\'elemento successivo (escluso l\'ultimo)',
        orderGradingNextInclude: 'Relativa all\'elemento successivo (compreso l\'ultimo)',
        orderGradingOnePrevNext: 'Relativa agli elementi precedente e successivo',
        orderGradingAllPrevNext: 'Relativa a tutti gli elementi precedenti e successivi',
        orderGradingLongestOrdered: 'Sottoinsieme ordinato più lungo',
        orderGradingLongestContiguous: 'Sottoinsieme contiguo più lungo',
        orderLayoutLabel: 'Disposizione',
        orderLayoutVertical: 'Verticale',
        orderLayoutHorizontal: 'Orizzontale',
        orderErrorItems: 'Domanda {n}: l\'ordine richiede almeno 2 elementi.',
        orderErrorMax: 'Domanda {n}: al massimo 8 elementi.',
        orderErrorDuplicate: 'Domanda {n}: gli elementi non possono ripetersi.',
        questionTypeMultiHint: 'Seleziona ogni risposta valida.',
        questionTimeLabel: 'Limite di tempo (secondi)',
        shortAnswersLabel: 'Risposte accettate (separate da |)',
        numericAnswerLabel: 'Risposta numerica',
        numericToleranceLabel: 'Tolleranza (±)',
        imageLabel: 'Immagine (URL facoltativo)',
        videoLabel: 'Video (URL facoltativo)',
        namePlaceholder: 'es. Ripasso sull\'energia',
        tagsPlaceholder: 'es. fisica, terza, energia',
        languagePlaceholder: 'es. italiano, español, català',
        licensePlaceholder: 'es. CC BY-SA 4.0',
        descriptionPlaceholder: 'Breve descrizione del quiz',
        urlPlaceholder: 'https://...',
        playErrorName: 'Dagli un nome',
        playErrorTags: 'Aggiungi almeno un tag',
        playErrorQuestions: 'Aggiungi domande',
        loadError: 'Impossibile caricare il quiz.',
        saveError: 'Impossibile salvare il quiz.',
        saveOk: 'Quiz aggiornato',
        confirmCancel: 'Sicuro? Le modifiche andranno perse.',
        realtimeError: 'Impossibile connettersi al server in tempo reale. Ricarica la pagina e riprova.',
        fixedActionsLabel: 'Azioni del quiz'
    },
    pt: {
        dlgOk: 'OK',
        dlgCancel: 'Cancelar',
        vTitle: 'Faltam dados',
        vIntro: 'Para guardar o questionário é preciso:',
        vName: 'Um nome com pelo menos 3 caracteres.',
        vTags: 'Pelo menos 1 etiqueta.',
        vBlank: 'A pergunta {n} não tem texto.',
        errTitle: 'Não foi possível guardar',
        back: 'Biblioteca', backHome: 'Início',
        title: 'Editor de questionários',
        subtitle: 'Crie perguntas e guarde o seu jogo para o iniciar quando quiser.',
        langLabel: 'Idioma',
        configEyebrow: 'Definições',
        configTitle: 'Dados do questionário',
        configDesc: 'Dê-lhe um nome para o identificar na biblioteca.',
        quizTitle: 'Título do questionário',
        tagsLabel: 'Etiquetas (separadas por vírgulas)',
        visibilityLabel: 'Visibilidade do questionário',
        visibilityPrivate: 'Só eu (privado)',
        visibilityUnlisted: 'Por ligação/ID',
        visibilityPublic: 'Público na biblioteca',
        publicWarning: 'Os questionários públicos passam a fazer parte da biblioteca global e não podem ser editados mais tarde sem iniciar sessão.',
        allowCloneLabel: 'Permitir cópia',
        languageLabel: 'Idioma do conteúdo (opcional)',
        licenseLabel: 'Licença (opcional)',
        descriptionLabel: 'Descrição (opcional)',
        detailsLegend: 'Dados do quiz (opcional)',
        paginationPrev: 'Anterior',
        paginationNext: 'Seguinte',
        paginationPageInfo: 'Página {current} de {total}',
        pageSizeLabel: 'Por página',
        tfHint: 'Marca a correta.',
        quizCorrectHint: 'Marca a resposta correta.',
        libViewLabel: 'Vista',
        libViewCards: 'Cartões',
        libViewDetail: 'Lista',
        suggestedTags: 'Etiquetas sugeridas (toque para adicionar)',
        questionsEyebrow: 'Perguntas',
        questionsTitle: 'Crie as perguntas',
        questionsDesc: 'Adicione respostas e escolha um modo para cada pergunta.',
        addQuestion: '+ Adicionar pergunta',
        moveUp: 'Subir pergunta',
        moveDown: 'Descer pergunta',
        moveToPosition: 'Mover para a posição',
        clearQuestions: 'Esvaziar perguntas',
        replaceFromFile: 'Substituir a partir de ficheiro…',
        confirmClearQuestions: 'Eliminar todas as perguntas do quiz? Podes anular saindo sem guardar.',
        confirmReplaceQuestions: 'Eliminar todas as perguntas e carregar as do ficheiro?',
        questionsLoadedSuffix: 'perguntas carregadas do ficheiro',
        questionsFileError: 'Não foi possível ler o ficheiro.',
        btnSave: 'Guardar questionário',
        btnPlayLocal: 'Jogar sem guardar',
        btnCancel: 'Cancelar e voltar',
        backToQuiz: 'Voltar ao quiz',
        btnSaveShort: 'Guardar',
        leaveEdit: 'Continuar a editar',
        leaveDiscard: 'Não guardar',
        editingQuestion: 'A editar apenas uma pergunta. Ao guardar ou cancelar voltas ao ecrã de onde vieste.',
        quizWord: 'Questionário',
        localInfo: 'Sem sessão, «Guardar» ou «Jogar sem guardar» criam um questionário anónimo. «Só eu» expira em 24 h; «Por ligação/Público» fica guardado globalmente. Com sessão, é guardado na sua conta.',
        questionLabel: 'Pergunta',
        answerLabel: 'Resposta',
        correctLabel: 'Resposta correta (1-4)',
        questionTypeLabel: 'Modo da pergunta',
        questionTypeSingle: 'Quiz (1 correta)',
        questionTypeMultiple: 'Respostas múltiplas',
        questionTypeTf: 'Verdadeiro / Falso',
        questionTypeShort: 'Resposta curta',
        questionTypeNumeric: 'Numérica',
        questionTypePoll: 'Sondagem (sem pontos)',
        questionTypeMatching: 'Associação (pares)',
        matchingHint: 'Escreva cada par. Durante o jogo, a coluna da direita é misturada.',
        matchingLeft: 'Esquerda',
        matchingRight: 'Direita',
        matchingAddPair: '+ Adicionar par',
        matchingImpostors: 'Distratores: itens da coluna da direita sem par (opcional)',
        matchingAddImpostor: '+ Adicionar distrator',
        matchingCount: '{n} de 8 itens na coluna da direita',
        matchingRemove: 'Remover',
        matchingErrorPairs: 'Pergunta {n}: a associação precisa de pelo menos 2 pares completos.',
        matchingErrorIncomplete: 'Pergunta {n}: preencha as duas colunas de cada par ou remova-o.',
        matchingErrorDuplicate: 'Pergunta {n}: os itens da coluna da direita não podem repetir-se.',
        matchingErrorMax: 'Pergunta {n}: no máximo 8 itens na coluna da direita.',
        questionTypeOrder: 'Ordem (ordenar)',
        orderHint: 'Escreva os itens pela ordem correta. Durante o jogo são misturados.',
        orderItemLabel: 'Item {n}',
        orderAddItem: '+ Adicionar item',
        orderCount: '{n} de 8 itens',
        orderGradingLabel: 'Pontuação',
        orderGradingAbsolute: 'Posição absoluta (parcial)',
        orderGradingAll: 'Tudo ou nada',
        orderGradingRelativeCorrect: 'Relativa à posição correta',
        orderGradingNextExclude: 'Relativa ao item seguinte (sem contar o último)',
        orderGradingNextInclude: 'Relativa ao item seguinte (contando o último)',
        orderGradingOnePrevNext: 'Relativa aos itens anterior e seguinte',
        orderGradingAllPrevNext: 'Relativa a todos os itens anteriores e seguintes',
        orderGradingLongestOrdered: 'Subconjunto ordenado mais longo',
        orderGradingLongestContiguous: 'Subconjunto contíguo mais longo',
        orderLayoutLabel: 'Disposição',
        orderLayoutVertical: 'Vertical',
        orderLayoutHorizontal: 'Horizontal',
        orderErrorItems: 'Pergunta {n}: a ordenação precisa de pelo menos 2 itens.',
        orderErrorMax: 'Pergunta {n}: no máximo 8 itens.',
        orderErrorDuplicate: 'Pergunta {n}: os itens não podem repetir-se.',
        questionTypeMultiHint: 'Marque todas as respostas que contam.',
        questionTimeLabel: 'Limite de tempo (segundos)',
        shortAnswersLabel: 'Respostas aceites (separadas por |)',
        numericAnswerLabel: 'Resposta numérica',
        numericToleranceLabel: 'Tolerância (±)',
        imageLabel: 'Imagem (URL opcional)',
        videoLabel: 'Vídeo (URL opcional)',
        namePlaceholder: 'ex.: Revisão sobre energia',
        tagsPlaceholder: 'ex.: física, 8ano, energia',
        languagePlaceholder: 'ex.: português, español, català',
        licensePlaceholder: 'ex.: CC BY-SA 4.0',
        descriptionPlaceholder: 'Breve descrição do questionário',
        urlPlaceholder: 'https://...',
        playErrorName: 'Dê-lhe um nome',
        playErrorTags: 'Adicione pelo menos uma etiqueta',
        playErrorQuestions: 'Adicione perguntas',
        loadError: 'Não foi possível carregar o questionário.',
        saveError: 'Não foi possível guardar o questionário.',
        saveOk: 'Questionário atualizado',
        confirmCancel: 'Tem a certeza? As alterações perder-se-ão.',
        realtimeError: 'Não foi possível ligar ao servidor em tempo real. Recarregue a página e tente novamente.',
        fixedActionsLabel: 'Ações do questionário'
    },
    bg: {
        dlgOk: 'ОК',
        dlgCancel: 'Отказ',
        vTitle: 'Липсват данни',
        vIntro: 'За да запазите куиза, са нужни:',
        vName: 'Име с поне 3 символа.',
        vTags: 'Поне 1 етикет.',
        vBlank: 'Въпрос {n} няма текст.',
        errTitle: 'Не може да се запази',
        back: 'Библиотека', backHome: 'Начало',
        title: 'Създател на куизове',
        subtitle: 'Създай въпроси и запази играта си, за да я стартираш когато поискаш.',
        langLabel: 'Език',
        configEyebrow: 'Настройки',
        configTitle: 'Данни за куиза',
        configDesc: 'Дай му име, за да го разпознаваш в библиотеката.',
        quizTitle: 'Заглавие на куиза',
        tagsLabel: 'Тагове (разделени със запетаи)',
        visibilityLabel: 'Видимост на куиза',
        visibilityPrivate: 'Само аз (личен)',
        visibilityUnlisted: 'Чрез връзка/ID',
        visibilityPublic: 'Публичен в библиотеката',
        publicWarning: 'Публичните куизове стават част от глобалната библиотека и по-късно не могат да се редактират, освен ако не влезеш в профила си.',
        allowCloneLabel: 'Разреши копиране',
        languageLabel: 'Език на съдържанието (по избор)',
        licenseLabel: 'Лиценз (по избор)',
        descriptionLabel: 'Описание (по избор)',
        detailsLegend: 'Данни за куиза (по избор)',
        paginationPrev: 'Назад',
        paginationNext: 'Напред',
        paginationPageInfo: 'Страница {current} от {total}',
        pageSizeLabel: 'На страница',
        tfHint: 'Отбележете верния.',
        quizCorrectHint: 'Отбележете верния отговор.',
        libViewLabel: 'Изглед',
        libViewCards: 'Карти',
        libViewDetail: 'Списък',
        suggestedTags: 'Предложени тагове (докосни, за да добавиш)',
        questionsEyebrow: 'Въпроси',
        questionsTitle: 'Създай въпросите',
        questionsDesc: 'Добави отговори и избери режим за всеки въпрос.',
        addQuestion: '+ Добави въпрос',
        moveUp: 'Нагоре',
        moveDown: 'Надолу',
        moveToPosition: 'Премести на позиция',
        clearQuestions: 'Изчисти въпросите',
        replaceFromFile: 'Замени от файл…',
        confirmClearQuestions: 'Да се изтрият ли всички въпроси? Можеш да откажеш, като излезеш без запис.',
        confirmReplaceQuestions: 'Да се изтрият ли всички въпроси и да се заредят от файла?',
        questionsLoadedSuffix: 'въпроса са заредени от файла',
        questionsFileError: 'Файлът не може да бъде прочетен.',
        btnSave: 'Запази куиза',
        btnPlayLocal: 'Играй без запазване',
        btnCancel: 'Отказ и назад',
        backToQuiz: 'Назад към куиза',
        btnSaveShort: 'Запази',
        leaveEdit: 'Продължи редактирането',
        leaveDiscard: 'Не записвай',
        editingQuestion: 'Редактира се само един въпрос. След запис или отказ се връщаш там, откъдето си дошъл.',
        quizWord: 'Въпросник',
        localInfo: 'Без сесия „Запази“ или „Играй без запазване“ създават анонимен куиз. „Само аз“ изтича след 24 ч; „Чрез връзка/Публичен“ се съхранява глобално. С влязъл профил се запазва в акаунта ти.',
        questionLabel: 'Въпрос',
        answerLabel: 'Отговор',
        correctLabel: 'Верен отговор (1-4)',
        questionTypeLabel: 'Режим на въпроса',
        questionTypeSingle: 'Куиз (1 вярен)',
        questionTypeMultiple: 'Няколко отговора',
        questionTypeTf: 'Вярно / Грешно',
        questionTypeShort: 'Кратък отговор',
        questionTypeNumeric: 'Число',
        questionTypePoll: 'Анкета (без точки)',
        questionTypeMatching: 'Съответствие (двойки)',
        matchingHint: 'Напиши всяка двойка. По време на играта дясната колона се разбърква.',
        matchingLeft: 'Ляво',
        matchingRight: 'Дясно',
        matchingAddPair: '+ Добави двойка',
        matchingImpostors: 'Разсейвания: елементи от дясната колона без двойка (по избор)',
        matchingAddImpostor: '+ Добави разсейване',
        matchingCount: '{n} от 8 елемента в дясната колона',
        matchingRemove: 'Премахни',
        matchingErrorPairs: 'Въпрос {n}: съответствието изисква поне 2 пълни двойки.',
        matchingErrorIncomplete: 'Въпрос {n}: попълни и двете колони на всяка двойка или я премахни.',
        matchingErrorDuplicate: 'Въпрос {n}: елементите в дясната колона не могат да се повтарят.',
        matchingErrorMax: 'Въпрос {n}: най-много 8 елемента в дясната колона.',
        questionTypeOrder: 'Подредба (сортиране)',
        orderHint: 'Напиши елементите в правилния ред. По време на играта се разбъркват.',
        orderItemLabel: 'Елемент {n}',
        orderAddItem: '+ Добави елемент',
        orderCount: '{n} от 8 елемента',
        orderGradingLabel: 'Оценяване',
        orderGradingAbsolute: 'Абсолютна позиция (частично)',
        orderGradingAll: 'Всичко или нищо',
        orderGradingRelativeCorrect: 'Спрямо правилната позиция',
        orderGradingNextExclude: 'Спрямо следващия елемент (без последния)',
        orderGradingNextInclude: 'Спрямо следващия елемент (с последния)',
        orderGradingOnePrevNext: 'Спрямо предишния и следващия елемент',
        orderGradingAllPrevNext: 'Спрямо всички предишни и следващи елементи',
        orderGradingLongestOrdered: 'Най-дълго подредено подмножество',
        orderGradingLongestContiguous: 'Най-дълго съседно подмножество',
        orderLayoutLabel: 'Подредба на екрана',
        orderLayoutVertical: 'Вертикално',
        orderLayoutHorizontal: 'Хоризонтално',
        orderErrorItems: 'Въпрос {n}: подредбата изисква поне 2 елемента.',
        orderErrorMax: 'Въпрос {n}: най-много 8 елемента.',
        orderErrorDuplicate: 'Въпрос {n}: елементите не могат да се повтарят.',
        questionTypeMultiHint: 'Отбележи всеки отговор, който важи.',
        questionTimeLabel: 'Времево ограничение (секунди)',
        shortAnswersLabel: 'Приемани отговори (разделени с |)',
        numericAnswerLabel: 'Числов отговор',
        numericToleranceLabel: 'Допуск (±)',
        imageLabel: 'Изображение (по избор, URL)',
        videoLabel: 'Видео (по избор, URL)',
        namePlaceholder: 'напр. Преговор за енергията',
        tagsPlaceholder: 'напр. физика, 8клас, енергия',
        languagePlaceholder: 'напр. български, español, català',
        licensePlaceholder: 'напр. CC BY-SA 4.0',
        descriptionPlaceholder: 'Кратко описание на куиза',
        urlPlaceholder: 'https://...',
        playErrorName: 'Дай му име',
        playErrorTags: 'Добави поне един таг',
        playErrorQuestions: 'Добави въпроси',
        loadError: 'Куизът не можа да се зареди.',
        saveError: 'Куизът не можа да се запази.',
        saveOk: 'Куизът е обновен',
        confirmCancel: 'Сигурен ли си? Промените ще се загубят.',
        realtimeError: 'Не може да се свърже със сървъра в реално време. Презареди страницата и опитай отново.',
        fixedActionsLabel: 'Действия с куиза'
    },
    ar: {
        dlgOk: 'موافق',
        dlgCancel: 'إلغاء',
        vTitle: 'بيانات ناقصة',
        vIntro: 'لحفظ الاختبار يلزم:',
        vName: 'اسم من 3 أحرف على الأقل.',
        vTags: 'وسم واحد على الأقل.',
        vBlank: 'السؤال {n} بلا نص.',
        errTitle: 'تعذّر الحفظ',
        back: 'المكتبة', backHome: 'الرئيسية',
        title: 'محرّر الاختبارات',
        subtitle: 'صمّم الأسئلة واحفظ لعبتك لتطلقها متى شئت.',
        langLabel: 'اللغة',
        configEyebrow: 'الإعدادات',
        configTitle: 'بيانات الاختبار',
        configDesc: 'أعطه اسماً لتتعرف عليه في المكتبة.',
        quizTitle: 'عنوان الاختبار',
        tagsLabel: 'الوسوم (مفصولة بفواصل)',
        visibilityLabel: 'ظهور الاختبار',
        visibilityPrivate: 'أنا فقط (خاص)',
        visibilityUnlisted: 'عبر رابط/معرّف',
        visibilityPublic: 'عام في المكتبة',
        publicWarning: 'تصبح الاختبارات العامة جزءاً من المكتبة العالمية ولا يمكن تعديلها لاحقاً إلا بتسجيل الدخول.',
        allowCloneLabel: 'السماح بالنسخ',
        languageLabel: 'لغة المحتوى (اختياري)',
        licenseLabel: 'الرخصة (اختياري)',
        descriptionLabel: 'الوصف (اختياري)',
        detailsLegend: 'بيانات الاختبار (اختياري)',
        paginationPrev: 'السابق',
        paginationNext: 'التالي',
        paginationPageInfo: 'الصفحة {current} من {total}',
        pageSizeLabel: 'لكل صفحة',
        tfHint: 'حدّد الإجابة الصحيحة.',
        quizCorrectHint: 'حدّد الإجابة الصحيحة.',
        libViewLabel: 'العرض',
        libViewCards: 'بطاقات',
        libViewDetail: 'قائمة',
        suggestedTags: 'وسوم مقترحة (المس للإضافة)',
        questionsEyebrow: 'الأسئلة',
        questionsTitle: 'أنشئ الأسئلة',
        questionsDesc: 'أضف الإجابات واختر نمطاً لكل سؤال.',
        addQuestion: '+ إضافة سؤال',
        moveUp: 'نقل السؤال للأعلى',
        moveDown: 'نقل السؤال للأسفل',
        moveToPosition: 'النقل إلى الموضع',
        clearQuestions: 'إفراغ الأسئلة',
        replaceFromFile: 'استبدال من ملف…',
        confirmClearQuestions: 'هل تريد حذف جميع أسئلة الاختبار؟ يمكنك التراجع بالخروج دون حفظ.',
        confirmReplaceQuestions: 'هل تريد حذف جميع الأسئلة وتحميل أسئلة الملف؟',
        questionsLoadedSuffix: 'سؤالًا تم تحميله من الملف',
        questionsFileError: 'تعذرت قراءة الملف.',
        btnSave: 'حفظ الاختبار',
        btnPlayLocal: 'العب دون حفظ',
        btnCancel: 'إلغاء والعودة',
        backToQuiz: 'العودة إلى الاختبار',
        btnSaveShort: 'حفظ',
        leaveEdit: 'متابعة التعديل',
        leaveDiscard: 'عدم الحفظ',
        editingQuestion: 'تعديل سؤال واحد فقط. عند الحفظ أو الإلغاء تعود إلى الشاشة التي جئت منها.',
        quizWord: 'الاختبار',
        localInfo: 'دون جلسة، يُنشئ «حفظ» أو «العب دون حفظ» اختباراً مجهولاً. «أنا فقط» ينتهي بعد 24 ساعة؛ و«عبر رابط/عام» يُخزَّن عالمياً. ومع الجلسة يُحفظ في حسابك.',
        questionLabel: 'السؤال',
        answerLabel: 'الإجابة',
        correctLabel: 'الإجابة الصحيحة (1-4)',
        questionTypeLabel: 'نمط السؤال',
        questionTypeSingle: 'اختبار (إجابة صحيحة واحدة)',
        questionTypeMultiple: 'إجابات متعددة',
        questionTypeTf: 'صحيح / خطأ',
        questionTypeShort: 'إجابة قصيرة',
        questionTypeNumeric: 'رقمي',
        questionTypePoll: 'استطلاع (بدون نقاط)',
        questionTypeMatching: 'مطابقة (أزواج)',
        matchingHint: 'اكتب كل زوج. أثناء اللعبة يُخلط العمود الأيمن.',
        matchingLeft: 'يسار',
        matchingRight: 'يمين',
        matchingAddPair: '+ إضافة زوج',
        matchingImpostors: 'عناصر مضلِّلة: عناصر في العمود الأيمن بلا زوج (اختياري)',
        matchingAddImpostor: '+ إضافة عنصر مضلِّل',
        matchingCount: '{n} من 8 عناصر في العمود الأيمن',
        matchingRemove: 'إزالة',
        matchingErrorPairs: 'السؤال {n}: تحتاج المطابقة إلى زوجين كاملين على الأقل.',
        matchingErrorIncomplete: 'السؤال {n}: املأ عمودي كل زوج أو أزله.',
        matchingErrorDuplicate: 'السؤال {n}: لا يمكن تكرار عناصر العمود الأيمن.',
        matchingErrorMax: 'السؤال {n}: 8 عناصر كحد أقصى في العمود الأيمن.',
        questionTypeOrder: 'ترتيب (فرز)',
        orderHint: 'اكتب العناصر بالترتيب الصحيح. أثناء اللعبة تُخلط.',
        orderItemLabel: 'العنصر {n}',
        orderAddItem: '+ إضافة عنصر',
        orderCount: '{n} من 8 عناصر',
        orderGradingLabel: 'التقييم',
        orderGradingAbsolute: 'الموضع المطلق (جزئي)',
        orderGradingAll: 'الكل أو لا شيء',
        orderGradingRelativeCorrect: 'نسبةً إلى الموضع الصحيح',
        orderGradingNextExclude: 'نسبةً إلى العنصر التالي (دون الأخير)',
        orderGradingNextInclude: 'نسبةً إلى العنصر التالي (مع الأخير)',
        orderGradingOnePrevNext: 'نسبةً إلى العنصرين السابق والتالي',
        orderGradingAllPrevNext: 'نسبةً إلى كل العناصر السابقة والتالية',
        orderGradingLongestOrdered: 'أطول مجموعة جزئية مرتبة',
        orderGradingLongestContiguous: 'أطول مجموعة جزئية متجاورة',
        orderLayoutLabel: 'التخطيط',
        orderLayoutVertical: 'عمودي',
        orderLayoutHorizontal: 'أفقي',
        orderErrorItems: 'السؤال {n}: يحتاج الترتيب إلى عنصرين على الأقل.',
        orderErrorMax: 'السؤال {n}: 8 عناصر كحد أقصى.',
        orderErrorDuplicate: 'السؤال {n}: لا يمكن تكرار العناصر.',
        questionTypeMultiHint: 'حدّد كل إجابة صحيحة.',
        questionTimeLabel: 'الحد الزمني (ثوانٍ)',
        shortAnswersLabel: 'الإجابات المقبولة (مفصولة بـ |)',
        numericAnswerLabel: 'الإجابة الرقمية',
        numericToleranceLabel: 'التفاوت (±)',
        imageLabel: 'صورة (رابط اختياري)',
        videoLabel: 'فيديو (رابط اختياري)',
        namePlaceholder: 'مثال: مراجعة الطاقة',
        tagsPlaceholder: 'مثال: فيزياء، ثانية إعدادي، طاقة',
        languagePlaceholder: 'مثال: العربية، español، català',
        licensePlaceholder: 'مثال: CC BY-SA 4.0',
        descriptionPlaceholder: 'وصف مختصر للاختبار',
        urlPlaceholder: 'https://...',
        playErrorName: 'أعطه اسماً',
        playErrorTags: 'أضف وسماً واحداً على الأقل',
        playErrorQuestions: 'أضف أسئلة',
        loadError: 'تعذّر تحميل الاختبار.',
        saveError: 'تعذّر حفظ الاختبار.',
        saveOk: 'تم تحديث الاختبار',
        confirmCancel: 'هل أنت متأكد؟ ستضيع التغييرات.',
        realtimeError: 'تعذّر الاتصال بالخادم الفوري. أعد تحميل الصفحة وحاول مرة أخرى.',
        fixedActionsLabel: 'إجراءات الاختبار'
    },
    fr: {
        dlgOk: 'OK',
        dlgCancel: 'Annuler',
        vTitle: 'Données manquantes',
        vIntro: 'Pour enregistrer le quiz, il faut :',
        vName: 'Un nom d\'au moins 3 caractères.',
        vTags: 'Au moins 1 étiquette.',
        vBlank: 'La question {n} n\'a pas de texte.',
        errTitle: 'Enregistrement impossible',
        back: 'Bibliothèque', backHome: 'Accueil',
        title: 'Créateur de quiz',
        subtitle: 'Conçois des questions et enregistre ta partie pour la lancer quand tu veux.',
        langLabel: 'Langue',
        configEyebrow: 'Réglages',
        configTitle: 'Données du quiz',
        configDesc: 'Donne-lui un nom pour l\'identifier dans la bibliothèque.',
        quizTitle: 'Titre du quiz',
        tagsLabel: 'Tags (séparés par des virgules)',
        visibilityLabel: 'Visibilité du quiz',
        visibilityPrivate: 'Moi seul (privé)',
        visibilityUnlisted: 'Par lien/ID',
        visibilityPublic: 'Public dans la bibliothèque',
        publicWarning: 'Les quiz publics font partie de la bibliothèque globale et ne peuvent plus être modifiés sauf si tu te connectes.',
        allowCloneLabel: 'Autoriser la copie',
        languageLabel: 'Langue du contenu (facultatif)',
        licenseLabel: 'Licence (facultatif)',
        descriptionLabel: 'Description (facultatif)',
        detailsLegend: 'Informations du quiz (facultatif)',
        paginationPrev: 'Précédent',
        paginationNext: 'Suivant',
        paginationPageInfo: 'Page {current} sur {total}',
        pageSizeLabel: 'Par page',
        tfHint: 'Sélectionnez la bonne réponse.',
        quizCorrectHint: 'Sélectionnez la bonne réponse.',
        libViewLabel: 'Vue',
        libViewCards: 'Cartes',
        libViewDetail: 'Liste',
        suggestedTags: 'Tags suggérés (touche pour ajouter)',
        questionsEyebrow: 'Questions',
        questionsTitle: 'Crée les questions',
        questionsDesc: 'Ajoute des réponses et choisis un mode pour chaque question.',
        addQuestion: '+ Ajouter une question',
        moveUp: 'Monter la question',
        moveDown: 'Descendre la question',
        moveToPosition: 'Déplacer à la position',
        clearQuestions: 'Vider les questions',
        replaceFromFile: 'Remplacer depuis un fichier…',
        confirmClearQuestions: 'Supprimer toutes les questions du quiz ? Tu peux annuler en quittant sans enregistrer.',
        confirmReplaceQuestions: 'Supprimer toutes les questions et charger celles du fichier ?',
        questionsLoadedSuffix: 'questions chargées depuis le fichier',
        questionsFileError: 'Impossible de lire le fichier.',
        btnSave: 'Enregistrer le quiz',
        btnPlayLocal: 'Jouer sans enregistrer',
        btnCancel: 'Annuler et revenir',
        backToQuiz: 'Retour au quiz',
        btnSaveShort: 'Enregistrer',
        leaveEdit: 'Continuer à modifier',
        leaveDiscard: 'Ne pas enregistrer',
        editingQuestion: 'Modification d\'une seule question. En enregistrant ou en annulant, tu reviens à l\'écran d\'où tu viens.',
        quizWord: 'Questionnaire',
        localInfo: 'Sans session : « Enregistrer » ou « Jouer sans enregistrer » créent un quiz anonyme. « Moi seul » expire en 24 h ; « Par lien/Public » est stocké globalement. Avec une session, il est enregistré sur ton compte.',
        questionLabel: 'Question',
        answerLabel: 'Réponse',
        correctLabel: 'Bonne réponse (1-4)',
        questionTypeLabel: 'Mode de question',
        questionTypeSingle: 'Quiz (1 correcte)',
        questionTypeMultiple: 'Réponses multiples',
        questionTypeTf: 'Vrai / Faux',
        questionTypeShort: 'Réponse courte',
        questionTypeNumeric: 'Numérique',
        questionTypePoll: 'Sondage (sans points)',
        questionTypeMatching: 'Association (relier)',
        matchingHint: 'Écris chaque paire. Pendant la partie, la colonne de droite est mélangée.',
        matchingLeft: 'Gauche',
        matchingRight: 'Droite',
        matchingAddPair: '+ Ajouter une paire',
        matchingImpostors: 'Leurres : éléments de la colonne de droite sans paire (facultatif)',
        matchingAddImpostor: '+ Ajouter un leurre',
        matchingCount: '{n} sur 8 éléments dans la colonne de droite',
        matchingRemove: 'Supprimer',
        matchingErrorPairs: 'Question {n} : l\'association demande au moins 2 paires complètes.',
        matchingErrorIncomplete: 'Question {n} : remplis les deux colonnes de chaque paire ou supprime-la.',
        matchingErrorDuplicate: 'Question {n} : les éléments de la colonne de droite ne peuvent pas se répéter.',
        matchingErrorMax: 'Question {n} : 8 éléments maximum dans la colonne de droite.',
        questionTypeOrder: 'Ordre (classer)',
        orderHint: 'Écris les éléments dans le bon ordre. Pendant la partie, ils sont mélangés.',
        orderItemLabel: 'Élément {n}',
        orderAddItem: '+ Ajouter un élément',
        orderCount: '{n} sur 8 éléments',
        orderGradingLabel: 'Notation',
        orderGradingAbsolute: 'Position absolue (partielle)',
        orderGradingAll: 'Tout ou rien',
        orderGradingRelativeCorrect: 'Relative à la bonne position',
        orderGradingNextExclude: 'Relative à l\'élément suivant (sans compter le dernier)',
        orderGradingNextInclude: 'Relative à l\'élément suivant (en comptant le dernier)',
        orderGradingOnePrevNext: 'Relative aux éléments précédent et suivant',
        orderGradingAllPrevNext: 'Relative à tous les éléments précédents et suivants',
        orderGradingLongestOrdered: 'Plus long sous-ensemble ordonné',
        orderGradingLongestContiguous: 'Plus long sous-ensemble contigu',
        orderLayoutLabel: 'Disposition',
        orderLayoutVertical: 'Verticale',
        orderLayoutHorizontal: 'Horizontale',
        orderErrorItems: 'Question {n} : l\'ordre demande au moins 2 éléments.',
        orderErrorMax: 'Question {n} : 8 éléments maximum.',
        orderErrorDuplicate: 'Question {n} : les éléments ne peuvent pas se répéter.',
        questionTypeMultiHint: 'Coche toutes les réponses qui comptent.',
        questionTimeLabel: 'Limite de temps (secondes)',
        shortAnswersLabel: 'Réponses acceptées (séparées par |)',
        numericAnswerLabel: 'Réponse numérique',
        numericToleranceLabel: 'Tolérance (±)',
        imageLabel: 'Image (URL facultative)',
        videoLabel: 'Vidéo (URL facultative)',
        namePlaceholder: 'ex. : Révision sur l\'énergie',
        tagsPlaceholder: 'ex. : physique, 4e, énergie',
        languagePlaceholder: 'ex. : français, español, català',
        licensePlaceholder: 'ex. : CC BY-SA 4.0',
        descriptionPlaceholder: 'Brève description du quiz',
        urlPlaceholder: 'https://...',
        playErrorName: 'Donne-lui un nom',
        playErrorTags: 'Ajoute au moins un tag',
        playErrorQuestions: 'Ajoute des questions',
        loadError: 'Impossible de charger le quiz.',
        saveError: 'Impossible d\'enregistrer le quiz.',
        saveOk: 'Quiz mis à jour',
        confirmCancel: 'Sûr ? Les modifications seront perdues.',
        realtimeError: 'Impossible de se connecter au serveur en temps réel. Recharge la page et réessaie.',
        fixedActionsLabel: 'Actions du quiz'
    },
    ca: {
        dlgOk: 'Acceptar',
        dlgCancel: 'Cancel·lar',
        vTitle: 'Falten dades',
        vIntro: 'Per a guardar el qüestionari cal:',
        vName: 'Un nom d\'almenys 3 caràcters.',
        vTags: 'Almenys 1 etiqueta.',
        vBlank: 'La pregunta {n} no té text.',
        errTitle: 'No s\'ha pogut guardar',
        back: "Biblioteca", backHome: 'Inici',
        title: 'Creador de qüestionaris',
        subtitle: 'Dissenya les preguntes i desa el joc per llançar-lo quan vulguis.',
        langLabel: 'Idioma',
        configEyebrow: 'Configuració',
        configTitle: 'Dades del qüestionari',
        configDesc: 'Posa-li un nom per identificar-lo a la biblioteca.',
        quizTitle: 'Títol del qüestionari',
        tagsLabel: 'Etiquetes (separades per comes)',
        visibilityLabel: 'Visibilitat del qüestionari',
        visibilityPrivate: 'Només jo (privat)',
        visibilityUnlisted: 'Per enllaç/ID',
        visibilityPublic: 'Públic a la biblioteca',
        publicWarning: 'Els qüestionaris públics passen a formar part de la biblioteca global i no es poden editar després sense iniciar sessió.',
        allowCloneLabel: 'Permetre còpia',
        languageLabel: 'Idioma del contingut (opcional)',
        licenseLabel: 'Llicència (opcional)',
        descriptionLabel: 'Descripció (opcional)',
        detailsLegend: 'Dades del qüestionari (opcionals)',
        paginationPrev: 'Anterior',
        paginationNext: 'Següent',
        paginationPageInfo: 'Pàgina {current} de {total}',
        pageSizeLabel: 'Per pàgina',
        tfHint: 'Marca quina és la correcta.',
        quizCorrectHint: 'Marca la resposta correcta.',
        libViewLabel: 'Vista',
        libViewCards: 'Targetes',
        libViewDetail: 'Llista',
        suggestedTags: 'Etiquetes usades (toca per afegir)',
        questionsEyebrow: 'Preguntes',
        questionsTitle: 'Construeix les preguntes',
        questionsDesc: 'Afegeix respostes i tria el mode de cada pregunta.',
        addQuestion: '+ Afegir pregunta',
        moveUp: 'Pujar la pregunta',
        moveDown: 'Baixar la pregunta',
        moveToPosition: 'Moure a la posició',
        clearQuestions: 'Buidar preguntes',
        replaceFromFile: 'Reemplaçar des de fitxer…',
        confirmClearQuestions: 'Voleu esborrar totes les preguntes del qüestionari? Podeu desfer-ho sortint sense desar.',
        confirmReplaceQuestions: 'Voleu esborrar totes les preguntes i carregar les del fitxer?',
        questionsLoadedSuffix: 'preguntes carregades des del fitxer',
        questionsFileError: 'No s\'ha pogut llegir el fitxer.',
        btnSave: 'Desar el qüestionari',
        btnPlayLocal: 'Jugar sense desar',
        btnCancel: 'Cancel·lar i tornar',
        backToQuiz: 'Tornar al qüestionari',
        btnSaveShort: 'Guardar',
        leaveEdit: 'Editar',
        leaveDiscard: 'No guardar',
        editingQuestion: 'Editant només una pregunta. En guardar o cancel·lar tornes a la pantalla d\'on véns.',
        quizWord: 'Qüestionari',
        localInfo: 'Sense sessió: “Desar” o “Jugar sense desar” creen un qüestionari anònim. "Només jo" caduca en 24h; "Per enllaç/Públic" es guarda globalment. Amb sessió, queda al teu usuari.',
        questionLabel: 'Enunciat',
        answerLabel: 'Resposta',
        correctLabel: 'Resposta correcta (1-4)',
        questionTypeLabel: 'Mode de pregunta',
        questionTypeSingle: 'Resposta única (1 correcta)',
        questionTypeMultiple: 'Resposta múltiple',
        questionTypeTf: 'Vertader / Fals',
        questionTypeShort: 'Resposta curta',
        questionTypeNumeric: 'Numèrica',
        questionTypePoll: 'Enquesta (sense puntuació)',
        questionTypeMatching: 'Correspondència (emparellar)',
        matchingHint: 'Escriu cada parella. En la partida, la columna dreta es barreja.',
        matchingLeft: 'Esquerra',
        matchingRight: 'Dreta',
        matchingAddPair: '+ Afegir parella',
        matchingImpostors: 'Impostores: elements de la dreta sense parella (opcional)',
        matchingAddImpostor: '+ Afegir impostora',
        matchingCount: '{n} de 8 elements en la columna dreta',
        matchingRemove: 'Llevar',
        matchingErrorPairs: 'Pregunta {n}: la correspondència necessita almenys 2 parelles completes.',
        matchingErrorIncomplete: 'Pregunta {n}: completa les dues columnes de cada parella o lleva-la.',
        matchingErrorDuplicate: 'Pregunta {n}: els elements de la dreta no es poden repetir.',
        matchingErrorMax: 'Pregunta {n}: com a màxim 8 elements en la columna dreta.',
        questionTypeOrder: 'Ordenació',
        orderHint: "Escriu els elements en l'ordre correcte. En la partida, es barregen.",
        orderItemLabel: 'Element {n}',
        orderAddItem: '+ Afegir element',
        orderCount: '{n} de 8 elements',
        orderGradingLabel: 'Puntuació',
        orderGradingAbsolute: 'Posició absoluta (parcial)',
        orderGradingAll: 'Tot o res',
        orderGradingRelativeCorrect: 'Relativa a la posició correcta',
        orderGradingNextExclude: 'Relativa a l\'element següent (sense comptar l\'últim)',
        orderGradingNextInclude: 'Relativa a l\'element següent (comptant l\'últim)',
        orderGradingOnePrevNext: 'Relativa a l\'anterior i al següent',
        orderGradingAllPrevNext: 'Relativa a tots els anteriors i següents',
        orderGradingLongestOrdered: 'Subconjunt ordenat més llarg',
        orderGradingLongestContiguous: 'Subconjunt contigu més llarg',
        orderLayoutLabel: 'Disposició',
        orderLayoutVertical: 'Vertical',
        orderLayoutHorizontal: 'Horitzontal',
        orderErrorItems: 'Pregunta {n}: ordenar necessita almenys 2 elements.',
        orderErrorMax: 'Pregunta {n}: com a màxim 8 elements.',
        orderErrorDuplicate: 'Pregunta {n}: els elements no es poden repetir.',
        questionTypeMultiHint: 'Marca totes les respostes correctes.',
        questionTimeLabel: 'Temps límit (segons)',
        shortAnswersLabel: 'Respostes vàlides (separades per |)',
        numericAnswerLabel: 'Resposta numèrica',
        numericToleranceLabel: 'Tolerància (±)',
        imageLabel: 'Imatge (URL opcional)',
        videoLabel: 'Vídeo (URL opcional)',
        namePlaceholder: 'Ex: Repàs d\'energia',
        tagsPlaceholder: 'ex: física, 2nESO, energia',
        languagePlaceholder: 'ex: català, español, english',
        licensePlaceholder: 'ex: CC BY-SA 4.0',
        descriptionPlaceholder: 'Breu descripció del qüestionari',
        urlPlaceholder: 'https://...',
        playErrorName: 'Posa-li un nom',
        playErrorTags: 'Afegeix almenys una etiqueta',
        playErrorQuestions: 'Afegeix preguntes',
        loadError: 'No s\'ha pogut carregar el qüestionari.',
        saveError: 'No s\'ha pogut desar el qüestionari.',
        saveOk: 'Qüestionari actualitzat',
        confirmCancel: 'Segur que vols sortir? Es perdran els canvis.',
        realtimeError: 'No s\'ha pogut connectar amb el servidor en temps real. Recarrega la pàgina i torna-ho a provar.',
        fixedActionsLabel: 'Accions del qüestionari',
    },
    va: {
        dlgOk: 'Acceptar',
        dlgCancel: 'Cancel·lar',
        vTitle: 'Falten dades',
        vIntro: 'Per a guardar el qüestionari cal:',
        vName: 'Un nom d\'almenys 3 caràcters.',
        vTags: 'Almenys 1 etiqueta.',
        vBlank: 'La pregunta {n} no té text.',
        errTitle: 'No s\'ha pogut guardar',
        subtitle: 'Dissenya les preguntes i guarda el joc per llançar-lo quan vulgues.',
        btnSave: 'Guardar el qüestionari',
        btnPlayLocal: 'Jugar sense guardar',
        localInfo: 'Sense sessió: “Guardar” o “Jugar sense guardar” creen un qüestionari anònim. "Només jo" caduca en 24h; "Per enllaç/Públic" es guarda globalment. Amb sessió, queda al teu usuari.',
        confirmCancel: 'Segur que vols eixir? Es perdran els canvis.',
        realtimeError: 'No s\'ha pogut connectar amb el servidor en temps real. Recarrega la pàgina i torna-ho a intentar.',
    }
};

function tfText(i){
    var lang = ui.lang === 'va' ? 'va' : ui.lang;
    return window.EduhootTf ? EduhootTf.text('', i, lang) : (i === 0 ? 'Verdadero' : 'Falso');
}

function t(key){
    var chain = ui.lang === 'va' ? ['va', 'ca', 'es'] : [ui.lang, 'en', 'es'];
    for(var i = 0; i < chain.length; i++){
        var dict = i18n[chain[i]];
        if(dict && dict[key]) return dict[key];
    }
    return key;
}

// Solo traduce lo que queda fuera de la app de Vue (cabecera y subtítulo);
// dentro, la plantilla usa t() y se repinta sola al cambiar ui.lang.
function applyI18n(){
    document.querySelectorAll('[data-i18n]').forEach(function(el){
        if(el.closest('#creator-app')) return;
        var key = el.getAttribute('data-i18n');
        if(key === 'subtitle'){
            el.innerHTML = t(key);
        }else{
            el.textContent = t(key);
        }
    });
    var langSelect = document.getElementById('lang-select');
    if(langSelect) langSelect.value = ui.lang;
}

// Título de la pestaña con el apodo del usuario (el formato depende del entorno: ver env-badge.js).
function updateTitleUserId(name){
    if(window.EduhootTitle) window.EduhootTitle.setUser(name || '');
}

function refreshAuthStatus(){
    fetch('/api/auth/me', { credentials: 'include' })
        .then(function(res){
            if(!res.ok) throw new Error();
            return res.json();
        })
        .then(function(user){
            session.authenticated = true;
            updateTitleUserId(user && (user.nickname || user.email));
            // Quiz nuevo con sesión: la forma de compartir guardada en el perfil; la primera vez, un modal la explica
            // y la pide (issue #39). Sin sesión se queda privado (un quiz público anónimo no se puede editar después).
            // Solo si el formulario sigue sin tocar.
            var params = new URLSearchParams(window.location.search);
            if(!editingId && !params.get('id') && window.EduhootSharing){
                EduhootSharing.ensure().then(function(choice){
                    if(editingId || !choice || form.visibility !== 'private' || form.allowClone) return;
                    form.visibility = choice.visibility;
                    form.allowClone = choice.allowClone;
                });
            }
        })
        .catch(function(){
            session.authenticated = false;
            updateTitleUserId(null);
        });
}

function updateDatabase(){
    var quiz = buildQuizPayload();
    quiz.id = editingId || 0;
    if(!validateQuizBasics(quiz)){
        return;
    }

    if(editingId){
        saveExistingQuiz(editingId, quiz);
        return;
    }

    // Si no hay sesión, guarda local y lanza
    fetch('/api/auth/me', { credentials: 'include' })
        .then(function(res){
            if(!res.ok) throw new Error();
            return res.json();
        })
        .then(function(){
            if(socket){
                socket.emit('newQuiz', quiz);
            }else{
                notifyError(t('realtimeError'));
            }
        })
        .catch(function(){
            saveLocal();
        });
}

function buildQuizPayload(){
    var questions = [];
    var name = form.name;
    var tags = parseTagsInput();
    var visibility = form.visibility || 'private';
    var allowClone = !!form.allowClone;
    var language = form.language.trim();
    var license = form.license.trim();
    var description = form.description.trim();
    questionCards.forEach(function(card){
        var question = card.question;
        var correct = card.correct;
        var shortText = card.short;
        var numText = card.num;
        var tolText = card.tol;
        var timeText = card.time;
        var image = card.image;
        var video = card.video;
        var questionType = card.type || 'quiz';
        var correctValues = [];
        if(questionType === 'multiple'){
            card.multi.forEach(function(checked, idx){
                if(checked) correctValues.push(idx + 1);
            });
        }
        if(!correctValues.length && questionType !== 'poll'){
            var single = parseInt(correct, 10);
            if(Number.isNaN(single) || single < 1 || single > 4){
                single = 1;
            }
            correctValues.push(single);
        }
        var answers = card.answers.slice();
        // Verdadero/Falso: las dos opciones son fijas (en el idioma de la interfaz) y solo se elige la correcta.
        if(questionType === 'true-false'){
            answers = [tfText(0), tfText(1), '', ''];
            correctValues = [Number(correct) === 2 ? 2 : 1];
        }
        var time = parseInt(timeText, 10);
        if(Number.isNaN(time) || time < 5) time = 20;
        if(time > 120) time = 120;

        function splitAccepted(raw){
            var s = (raw || '').toString().trim();
            if(!s) return [];
            var parts = s.split(/[|\n]+/g);
            var out = [];
            var seen = {};
            parts.forEach(function(p){
                p.split(',').forEach(function(pp){
                    var clean = (pp || '').toString().trim();
                    if(!clean) return;
                    var key = clean.toLowerCase();
                    if(seen[key]) return;
                    seen[key] = true;
                    out.push(clean);
                });
            });
            return out;
        }

        function parseLenientNumber(v){
            if(v === undefined || v === null) return null;
            var raw = String(v).trim();
            if(!raw) return null;
            raw = raw.replace(/\s+/g, '').replace(',', '.');
            var n = parseFloat(raw);
            return isFinite(n) ? n : null;
        }

        var base = {
            "question": question,
            "answers": answers,
            "correct": correctValues[0],
            "correctAnswers": correctValues,
            "type": questionType,
            "time": time,
            "image": image,
            "video": video
        };

        if(questionType === 'poll') base.correctAnswers = [];

        if(questionType === 'short-answer'){
            base.answers = ['', '', '', ''];
            base.correct = 1;
            base.correctAnswers = [1];
            base.acceptedAnswers = splitAccepted(shortText);
        }

        // Correspondencia: parejas completas y, al final, impostoras (sin izquierda).
        if(questionType === 'matching'){
            base.answers = ['', '', '', ''];
            base.correct = 1;
            base.correctAnswers = [1];
            base.pairs = matchingPairsOf(card);
        }

        // Ordenar: els elements en l'ordre correcte (les files buides no es guarden); a la partida es barregen.
        if(questionType === 'order'){
            base.answers = ['', '', '', ''];
            base.correct = 1;
            base.correctAnswers = [1];
            base.items = orderItemsOf(card);
            base.orderGrading = card.orderGrading;
            base.layout = card.orderLayout;
        }

        if(questionType === 'numeric'){
            base.answers = ['', '', '', ''];
            base.correct = 1;
            base.correctAnswers = [1];
            base.numericAnswer = parseLenientNumber(numText);
            var tol = parseLenientNumber(tolText);
            base.tolerance = (tol === null ? 0 : tol);
        }

        questions.push(base);
    });
    return {
        name: name,
        tags: tags,
        visibility: visibility,
        allowClone: allowClone,
        language: language,
        license: license,
        description: description,
        questions: questions
    };
}

var MATCHING_MAX_ITEMS = 8;
var ORDER_MAX_ITEMS = 8;

function trimText(v){
    return (v === undefined || v === null) ? '' : String(v).trim();
}

function matchingPairsOf(card){
    var out = [];
    (card.pairs || []).forEach(function(p){
        var left = trimText(p.left);
        var right = trimText(p.right);
        if(left && right) out.push({ left: left, right: right });
    });
    (card.impostors || []).forEach(function(text){
        var right = trimText(text);
        if(right) out.push({ left: '', right: right });
    });
    return out;
}

// Mensaje de error de la primera correspondencia mal hecha, o '' si están bien.
function matchingCardError(card, num){
    var msg = function(key){ return t(key).replace('{n}', num); };
    var incomplete = (card.pairs || []).some(function(p){
        return !trimText(p.left) !== !trimText(p.right);
    });
    if(incomplete) return msg('matchingErrorIncomplete');
    var pairs = matchingPairsOf(card);
    if(pairs.filter(function(p){ return p.left; }).length < 2) return msg('matchingErrorPairs');
    if(pairs.length > MATCHING_MAX_ITEMS) return msg('matchingErrorMax');
    var seen = {};
    var duplicate = pairs.some(function(p){
        var key = p.right.toLowerCase();
        if(seen[key]) return true;
        seen[key] = true;
        return false;
    });
    return duplicate ? msg('matchingErrorDuplicate') : '';
}

function orderItemsOf(card){
    return (card.orderItems || []).map(trimText).filter(function(v){ return v; });
}

// Mensaje de error de la pregunta de ordenar, o '' si está bien.
function orderCardError(card, num){
    var msg = function(key){ return t(key).replace('{n}', num); };
    var items = orderItemsOf(card);
    if(items.length < 2) return msg('orderErrorItems');
    if(items.length > ORDER_MAX_ITEMS) return msg('orderErrorMax');
    var seen = Object.create(null);
    var duplicate = items.some(function(v){
        if(seen[v]) return true;
        seen[v] = true;
        return false;
    });
    return duplicate ? msg('orderErrorDuplicate') : '';
}

// Diálogos modales del proyecto (dialog.js) en lugar de alert() y confirm() (W31).
function notify(message, options){
    EduhootDialog.setLabels({ ok: t('dlgOk'), cancel: t('dlgCancel') });
    return EduhootDialog.alert(message, options);
}

function ask(message, options){
    EduhootDialog.setLabels({ ok: t('dlgOk'), cancel: t('dlgCancel') });
    return EduhootDialog.confirm(message, options);
}

function notifyError(message){
    return notify(message || t('saveError'), { title: t('errTitle'), tone: 'error' });
}

// Mínimo de caracteres del nombre al crear un quiz (los quizzes antiguos con nombres cortos se siguen pudiendo editar).
var NAME_MIN = 3;

// A dónde volver al guardar o cancelar (NT31): ?from= o la página del mismo origen desde la que se llegó;
// por defecto, la biblioteca. Solo se aceptan rutas del propio sitio.
function creatorOriginUrl(){
    function sameSitePath(value){
        if(!value) return '';
        try{
            var u = new URL(value, window.location.origin);
            if(u.origin !== window.location.origin) return '';
            if(u.pathname.indexOf('/create/quiz-creator') === 0) return '';
            return u.pathname + u.search + u.hash;
        }catch(e){ return ''; }
    }
    var from = new URLSearchParams(window.location.search).get('from');
    // ?from= debe ser una ruta relativa al sitio (no //otro-sitio ni esquemas).
    if(from && from.charAt(0) === '/' && from.charAt(1) !== '/'){
        var fromPath = sameSitePath(from);
        if(fromPath) return fromPath;
    }
    return sameSitePath(document.referrer) || '../';
}

function focusField(selector){
    var el = selector ? document.querySelector(selector) : null;
    if(!el) return;
    try{ el.focus(); if(el.scrollIntoView) el.scrollIntoView({ block: 'center' }); }catch(e){}
}

// Valida el quiz y, si falta algo, muestra UN aviso con todo lo que falta y lleva el foco al primer campo (NT32, NT34).
function validateQuizBasics(quiz){
    var problems = [];
    var focus = '';
    var name = (quiz.name || '').trim();
    // Editando una sola pregunta no se ven ni se tocan el nombre, las etiquetas ni las demás preguntas: solo se valida la que se edita.
    if(!ui.single){
        if(editingId ? !name : name.length < NAME_MIN){
            problems.push(editingId ? t('playErrorName') : t('vName'));
            focus = focus || '#name';
        }
        if(!quiz.tags || !quiz.tags.length){
            problems.push(t('vTags'));
            focus = focus || '#tags';
        }
    }
    if(!quiz.questions.length) problems.push(t('playErrorQuestions'));
    questionCards.forEach(function(card, i){
        var num = i + 1;
        if(ui.single && num !== ui.single) return;
        var errors = [];
        if(!trimText(card.question)) errors.push(t('vBlank').replace('{n}', num));
        if(card.type === 'matching') errors.push(matchingCardError(card, num));
        if(card.type === 'order') errors.push(orderCardError(card, num));
        errors = errors.filter(function(e){ return e; });
        if(errors.length){
            problems = problems.concat(errors);
            focus = focus || ('#q' + num);
        }
    });
    if(!problems.length) return true;
    notify(t('vIntro'), { title: t('vTitle'), items: problems, tone: 'error' }).then(function(){ focusField(focus); });
    return false;
}

async function saveLocal(){
    var quiz = buildQuizPayload();
    if(!validateQuizBasics(quiz)){
        return;
    }
    try{
        var res = await fetch('/api/quizzes/local', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: quiz.name,
                questions: quiz.questions,
                tags: quiz.tags,
                visibility: quiz.visibility,
                allowClone: quiz.allowClone,
                language: quiz.language,
                license: quiz.license,
                description: quiz.description,
                ownerToken: getAnonOwnerToken()
            })
        });
        var body = await res.json();
        if(!res.ok){
            notifyError(body.error);
            return;
        }
        rememberClaimableQuizId(body.id);
        window.location.href = '../../host/?id=' + body.id;
    }catch(err){
        notifyError();
    }
}

function normalizeSvgDataUrlForImg(url){
    if(!url) return url;
    var raw = String(url).trim();
    if(!raw) return raw;
    var lower = raw.toLowerCase();
    if(!lower.startsWith('data:image/svg+xml')) return raw;
    var comma = raw.indexOf(',');
    if(comma === -1) return raw;
    var header = raw.slice(0, comma + 1);
    var payload = raw.slice(comma + 1);
    if(!payload) return raw;
    if(/;base64/i.test(header)) return raw;

    // Ya URL-encoded: recortar cualquier sufijo tras </svg>
    if(/%[0-9a-fA-F]{2}/.test(payload)){
        var lp = payload.toLowerCase();
        var endEnc = '%3c%2fsvg%3e';
        var posEnc = lp.lastIndexOf(endEnc);
        if(posEnc !== -1) return header + payload.slice(0, posEnc + endEnc.length);
        return raw;
    }

    // Raw: recortar tras </svg> y URL-encode
    var lpr = payload.toLowerCase();
    var endRaw = '</svg>';
    var posRaw = lpr.lastIndexOf(endRaw);
    if(posRaw !== -1){
        payload = payload.slice(0, posRaw + endRaw.length);
    }
    if(payload.indexOf('<') !== -1 || payload.indexOf('#') !== -1 || payload.indexOf('"') !== -1 || payload.indexOf("'") !== -1){
        return header + encodeURIComponent(payload);
    }
    return raw;
}

// Tarjetas de preguntas (Subfase B, bloque 1). Cada tarjeta es un objeto de
// questionCards y la plantilla #creator-tpl lo pinta; buildQuizPayload lee
// de aquí, no del DOM. Los campos de texto se guardan como texto, igual que
// los valores de los <input> de antes.
function clampTime(value){
    var time = Number(value);
    if(!Number.isFinite(time) || time < 5) return 20;
    if(time > 120) return 120;
    return Math.round(time);
}

// Lo que antes hacía refreshTypeDependent al cambiar de tipo: V/F solo usa
// dos respuestas y respuesta corta/numérica ninguna.
function applyTypeRules(card){
    if(card.type === 'true-false'){
        card.answers = ['', '', '', ''];
        if(Number(card.correct) !== 2) card.correct = 1;
    }
    if(card.type === 'short-answer' || card.type === 'numeric' || card.type === 'matching'){
        card.answers = ['', '', '', ''];
    }
    if(card.type === 'matching'){
        while(card.pairs.length < 2) card.pairs.push({ left: '', right: '' });
    }
    if(card.type === 'order'){
        card.answers = ['', '', '', ''];
        while(card.orderItems.length < 2) card.orderItems.push('');
    }
}

function makeQuestionCard(data){
    data = data || {};
    var correctAnswers = Array.isArray(data.correctAnswers) ? data.correctAnswers : [];
    var card = {
        uid: nextQuestionUid++,
        question: data.question || '',
        type: data.type || 'quiz',
        answers: [0, 1, 2, 3].map(function(i){ return (data.answers && data.answers[i]) || ''; }),
        multi: [1, 2, 3, 4].map(function(n){ return correctAnswers.indexOf(n) !== -1; }),
        correct: correctAnswers.length ? correctAnswers[0] : (data.correct || 1),
        time: String(clampTime(data.time)),
        short: Array.isArray(data.acceptedAnswers) ? data.acceptedAnswers.join('|') : '',
        num: (data.numericAnswer !== undefined && data.numericAnswer !== null) ? String(data.numericAnswer) : '',
        tol: (data.tolerance !== undefined && data.tolerance !== null) ? String(data.tolerance) : '0',
        // Correspondencia: parejas (izquierda y derecha) e impostoras (solo derecha).
        pairs: (Array.isArray(data.pairs) ? data.pairs : [])
            .filter(function(p){ return p && trimText(p.left); })
            .map(function(p){ return { left: trimText(p.left), right: trimText(p.right) }; }),
        impostors: (Array.isArray(data.pairs) ? data.pairs : [])
            .filter(function(p){ return p && !trimText(p.left) && trimText(p.right); })
            .map(function(p){ return trimText(p.right); }),
        // Ordenar: elementos en l'ordre correcte, puntuació (0 = posició absoluta, -1 = tot o res) i disposició.
        orderItems: (Array.isArray(data.items) ? data.items : []).map(trimText).filter(function(v){ return v; }),
        orderGrading: (data.orderGrading === undefined || data.orderGrading === null) ? 0 : Number(data.orderGrading),
        orderLayout: String(data.layout || '').toLowerCase() === 'horizontal' ? 'horizontal' : 'vertical',
        image: data.image || '',
        video: data.video || '',
        imageOk: false,
        videoOk: false
    };
    applyTypeRules(card);
    return card;
}

function parseYouTubeId(url){
    if(!url) return null;
    try{
        var u = new URL(url);
        if(u.hostname.includes('youtube.com') || u.hostname.includes('youtu.be')){
            if(u.hostname.includes('youtu.be')){
                return u.pathname.replace('/','');
            }
            if(u.searchParams.get('v')) return u.searchParams.get('v');
            var parts = u.pathname.split('/');
            var last = parts[parts.length-1];
            if(last) return last;
        }
    }catch(e){}
    return null;
}

function addQuestion(prefill, options){
    questionCards.push(makeQuestionCard(prefill));
    pager.page = Math.max(1, Math.ceil(questionCards.length / pager.size));
    if(options && options.focus === false) return;
    Vue.nextTick(function(){
        var fields = document.querySelectorAll('#allQuestions .question');
        if(fields.length) fields[fields.length - 1].focus();
    });
}

// Vigila los dos bloques de acciones (arriba y abajo) y el teclado virtual para mostrar u ocultar la barra fija.
function watchFixedActions(topEl, bottomEl){
    if(typeof IntersectionObserver === 'function' && topEl && bottomEl){
        var observer = new IntersectionObserver(function(entries){
            entries.forEach(function(entry){
                if(entry.target === topEl) fixedBar.topVisible = entry.isIntersecting;
                if(entry.target === bottomEl) fixedBar.bottomVisible = entry.isIntersecting;
            });
            fixedBar.ready = true;
        });
        observer.observe(topEl);
        observer.observe(bottomEl);
    }
    // Teclado virtual (móvil): se oculta la barra mientras se escribe, para no tapar el campo.
    var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    function typing(){
        var el = document.activeElement;
        if(!el) return false;
        var tag = el.tagName;
        if(tag === 'TEXTAREA') return true;
        if(tag !== 'INPUT') return false;
        return ['checkbox', 'radio', 'button', 'submit', 'file', 'range', 'color'].indexOf((el.type || '').toLowerCase()) === -1;
    }
    function updateKeyboard(){
        var vv = window.visualViewport;
        var shrunk = !!(vv && vv.height < window.innerHeight * 0.75);
        fixedBar.keyboard = shrunk || (coarse && typing());
    }
    document.addEventListener('focusin', function(){ setTimeout(updateKeyboard, 0); });
    document.addEventListener('focusout', function(){ setTimeout(updateKeyboard, 0); });
    if(window.visualViewport) window.visualViewport.addEventListener('resize', updateKeyboard);
}

Vue.createApp({
    template: '#creator-tpl',
    data: function(){
        return {
            cards: questionCards,
            ui: ui,
            fixedBar: fixedBar,
            pager: pager,
            pageSizes: PAGE_SIZES,
            form: form,
            session: session,
            // Els nou modes de puntuació de Moodle (gradingtype), amb el seu valor numèric.
            orderGradingChoices: [
                { value: 0, key: 'orderGradingAbsolute' }, { value: -1, key: 'orderGradingAll' },
                { value: 7, key: 'orderGradingRelativeCorrect' }, { value: 1, key: 'orderGradingNextExclude' },
                { value: 2, key: 'orderGradingNextInclude' }, { value: 3, key: 'orderGradingOnePrevNext' },
                { value: 4, key: 'orderGradingAllPrevNext' }, { value: 5, key: 'orderGradingLongestOrdered' },
                { value: 6, key: 'orderGradingLongestContiguous' }
            ],
            typeOptions: [
                ['quiz', 'questionTypeSingle'], ['multiple', 'questionTypeMultiple'],
                ['true-false', 'questionTypeTf'], ['short-answer', 'questionTypeShort'],
                ['numeric', 'questionTypeNumeric'], ['poll', 'questionTypePoll'],
                ['matching', 'questionTypeMatching'], ['order', 'questionTypeOrder']
            ]
        };
    },
    computed: {
        totalPages: function(){ return Math.max(1, Math.ceil(this.cards.length / pager.size)); },
        currentPage: function(){ return Math.max(1, Math.min(pager.page, this.totalPages)); },
        showPager: function(){ return !ui.single && this.cards.length > PAGE_SIZE; },
        pageInfo: function(){
            return this.t('paginationPageInfo').replace('{current}', this.currentPage).replace('{total}', this.totalPages);
        },
        pageOptions: function(){
            var out = [];
            for(var n = 1; n <= this.totalPages; n++) out.push({ n: n, label: this.t('paginationPageInfo').replace('{current}', n).replace('{total}', this.totalPages) });
            return out;
        },
        showFixedPager: function(){
            return pager.ready && this.showPager && this.totalPages > 1 && !pager.topVisible && !pager.bottomVisible && !this.fixedBar.keyboard;
        },
        showPublicWarning: function(){
            return !this.session.authenticated && this.form.visibility !== 'private';
        },
        selectedTags: function(){
            return parseTagsInput();
        }
    },
    mounted: function(){
        watchFixedActions(this.$refs.topActions, this.$refs.bottomActions);
        var topEl = this.$refs.pagerTop, bottomEl = this.$refs.pagerBottom;
        if(typeof IntersectionObserver === 'function' && topEl && bottomEl){
            var observer = new IntersectionObserver(function(entries){
                entries.forEach(function(e){
                    if(e.target === topEl) pager.topVisible = e.isIntersecting;
                    if(e.target === bottomEl) pager.bottomVisible = e.isIntersecting;
                });
                pager.ready = true;
            });
            observer.observe(topEl);
            observer.observe(bottomEl);
        }
    },
    methods: {
        t: function(key){
            return t(key);
        },
        addTag: addTagToInput,
        addQuestion: function(){ addQuestion(); },
        moveUp: 'Pujar la pregunta',
        moveDown: 'Baixar la pregunta',
        moveToPosition: 'Mou a la posició',
        clearQuestions: function(){
            var cards = this.cards;
            ask(t('confirmClearQuestions')).then(function(ok){
                if(!ok) return;
                cards.splice(0);
                addQuestion(undefined, { focus: false });
            });
        },
        pickReplaceFile: function(){
            var input = this.$refs.replaceFile;
            if(input){ input.value = ''; input.click(); }
        },
        onReplaceFile: async function(ev){
            var file = ev.target.files && ev.target.files[0];
            if(!file) return;
            var cards = this.cards;
            if(!(await ask(t('confirmReplaceQuestions')))) return;
            try {
                var fd = new FormData();
                fd.append('file', file);
                var res = await fetch('/api/parse-questions', { method: 'POST', body: fd });
                var data = await res.json().catch(function(){ return {}; });
                if(!res.ok || !data.questions || !data.questions.length){
                    notifyError(data.error || t('questionsFileError'));
                    return;
                }
                cards.splice(0);
                data.questions.forEach(function(q){ addQuestion(q, { focus: false }); });
                pager.page = 1;
                notify(data.count + ' ' + t('questionsLoadedSuffix') + '.' + (data.skipped && data.skipped.length ? '\n' + data.skipped.length + ' omitidas.' : ''));
            } catch(e){
                notifyError(t('questionsFileError'));
            }
        },
        clearQuestions: 'Buidar preguntes',
        replaceFromFile: 'Reemplaçar des de fitxer…',
        confirmClearQuestions: 'Vols esborrar totes les preguntes del qüestionari? Pots desfer-ho eixint sense guardar.',
        confirmReplaceQuestions: 'Vols esborrar totes les preguntes i carregar les del fitxer?',
        questionsLoadedSuffix: 'preguntes carregades des del fitxer',
        questionsFileError: 'No s\'ha pogut llegir el fitxer.',
        save: function(){ updateDatabase(); },
        playLocal: function(){ saveLocal(); },
        cancel: function(){ cancelQuiz(); },
        pillText: function(num){
            return (this.ui.lang === 'en' ? 'Question ' : 'Pregunta ') + num;
        },
        inPage: function(index){
            if(ui.single) return index + 1 === ui.single;
            var start = (this.currentPage - 1) * pager.size;
            return index >= start && index < start + pager.size;
        },
        goPage: function(n){
            if(n >= 1 && n <= this.totalPages) pager.page = n;
            var el = this.$refs.questionsPanel;
            if(el) el.scrollIntoView({ block: 'start' }); else window.scrollTo({ top: 0 });
        },
        onPageSize: function(ev){
            var v = parseInt(ev.target.value, 10);
            if(PAGE_SIZES.indexOf(v) === -1) return;
            pager.size = v;
            pager.page = 1;
            try{ localStorage.setItem(PAGE_SIZE_KEY, String(v)); }catch(e){}
        },
        setView: function(v){
            pager.view = v === 'list' ? 'list' : 'cards';
            try{ localStorage.setItem(LIST_VIEW_KEY, pager.view); }catch(e){}
        },
        onPageChange: function(ev){ this.goPage(parseInt(ev.target.value, 10)); },
        moveCard: function(index, to){
            var cards = this.cards;
            var target = Math.max(0, Math.min(cards.length - 1, parseInt(to, 10) - (typeof to === 'number' ? 0 : 1)));
            if(isNaN(target) || target === index) return;
            var card = cards.splice(index, 1)[0];
            cards.splice(target, 0, card);
            pager.page = Math.floor(target / pager.size) + 1;
            Vue.nextTick(function(){
                // El foco va al enunciado de la pregunta movida (y la tarjeta se ve entera).
                var el = document.querySelector('#allQuestions .question-card[data-question="' + (target + 1) + '"]');
                var field = el && el.querySelector('textarea.question');
                if(field){
                    try{ field.focus({ preventScroll: true }); }catch(e){ field.focus(); }
                }
                if(el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            });
        },
        onPositionInput: function(ev, index){
            var n = parseInt(ev.target.value, 10);
            if(isNaN(n)){ ev.target.value = index + 1; return; }
            this.moveCard(index, n - 1);
            ev.target.value = Math.max(1, Math.min(this.cards.length, n));
        },
        removeCard: function(index){
            var l = this.ui.lang;
            var msg = l === 'en' ? 'Delete this question?' : { fr: 'Supprimer cette question ?', de: 'Diese Frage löschen?', it: 'Eliminare questa domanda?', pt: 'Eliminar esta pergunta?', bg: 'Да се изтрие ли този въпрос?', ar: 'هل تريد حذف هذا السؤال؟' }[l] || (l === 'va' ? 'Eliminar esta pregunta?' : (l === 'ca' ? 'Eliminar aquesta pregunta?' : '¿Eliminar esta pregunta?'));
            var cards = this.cards;
            ask(msg).then(function(ok){
                if(ok) cards.splice(index, 1);
            });
        },
        onTypeChange: function(card){
            applyTypeRules(card);
        },
        tfLabel: function(i){ return tfText(i); },
        showCorrect: function(card){
            return ['quiz', 'multiple', 'true-false', 'short-answer', 'numeric', 'poll', 'matching', 'order'].indexOf(card.type) === -1;
        },
        // Elementos de la columna derecha (parejas e impostoras); como máximo 8.
        rightCount: function(card){
            return card.pairs.length + card.impostors.length;
        },
        matchingCountText: function(card){
            return t('matchingCount').replace('{n}', this.rightCount(card));
        },
        addPair: function(card){
            if(this.rightCount(card) < MATCHING_MAX_ITEMS) card.pairs.push({ left: '', right: '' });
        },
        addImpostor: function(card){
            if(this.rightCount(card) < MATCHING_MAX_ITEMS) card.impostors.push('');
        },
        orderCountText: function(card){
            return t('orderCount').replace('{n}', card.orderItems.length);
        },
        addOrderItem: function(card){
            if(card.orderItems.length < ORDER_MAX_ITEMS) card.orderItems.push('');
        },
        imageSrc: function(card){
            var url = (card.image || '').trim();
            // Misma normalización que en el juego: un SVG en data URL con #,
            // comillas o markup sin codificar rompe el src.
            return url ? normalizeSvgDataUrlForImg(url) : null;
        },
        youTubeEmbed: function(card){
            var id = parseYouTubeId((card.video || '').trim());
            return id ? 'https://www.youtube-nocookie.com/embed/' + id : null;
        },
        videoSrc: function(card){
            var url = (card.video || '').trim();
            return (url && !parseYouTubeId(url)) ? url : null;
        },
        onImageInput: function(card){
            if(!(card.image || '').trim()) card.imageOk = false;
        },
        onVideoInput: function(card){
            if(!(card.video || '').trim() || parseYouTubeId(card.video.trim())) card.videoOk = false;
        }
    }
}).mount('#creator-app');

//Called when user wants to exit quiz creator
// Cambios sin guardar: se compara lo que se enviaría al guardar con lo que había al cargar el quiz.
var baselinePayload = null;
function payloadSnapshot(){
    try{ return JSON.stringify(buildQuizPayload()); }catch(e){ return null; }
}
function markClean(){ baselinePayload = payloadSnapshot(); }
function hasUnsavedChanges(){
    var now = payloadSnapshot();
    return now === null || baselinePayload === null || now !== baselinePayload;
}

function cancelQuiz(){
    // Sin cambios no hay nada que perder: se sale sin preguntar.
    if(!hasUnsavedChanges()){
        window.location.href = creatorOriginUrl();
        return;
    }
    // Editando una sola pregunta, el aviso ofrece «Editar» (seguir) y «No guardar» (salir sin guardar).
    var options = ui.single ? { okLabel: t('leaveDiscard'), cancelLabel: t('leaveEdit') } : undefined;
    ask(t('confirmCancel'), options).then(function(ok){
        if(ok) window.location.href = creatorOriginUrl();
    });
}

if(socket){
    // Con sesión, guardar un quiz nuevo vuelve a donde se estaba (NT31); para jugar está «Jugar sin guardar».
    socket.on('startGameFromCreator', function(){
        window.location.href = creatorOriginUrl();
    });

    socket.on('quizValidationError', function(payload){
        notifyError(payload && payload.error ? payload.error : '');
    });

    // El servidor no pudo guardar (antes se quedaba sin avisar, NT34).
    socket.on('noGameFound', function(){
        notifyError();
    });
}

async function saveExistingQuiz(id, quiz){
    try{
        var headers = { 'Content-Type': 'application/json' };
        try{
            var token = localStorage.getItem('anonOwnerToken');
            if(token) headers['X-Owner-Token'] = token;
        }catch(e){}
        var res = await fetch('/api/quizzes/' + id, {
            method: 'PUT',
            headers: headers,
            credentials: 'include',
            body: JSON.stringify({
                name: quiz.name,
                questions: quiz.questions,
                tags: quiz.tags,
                visibility: quiz.visibility,
                allowClone: quiz.allowClone,
                language: quiz.language,
                license: quiz.license,
                description: quiz.description
            })
        });
        var result = await res.json();
        if(!res.ok){
            notifyError(result.error);
            return;
        }
        await notify(t('saveOk'));
        window.location.href = creatorOriginUrl();
    }catch(err){
        notifyError();
    }
}

async function loadQuiz(id){
    try{
        var res = await fetch('/api/quizzes/' + id, { credentials: 'include' });
        var quiz = await res.json();
        if(!res.ok){
            notifyError(quiz.error || t('loadError'));
            return;
        }
        editingId = quiz.id;
        ui.quizId = quiz.id === undefined || quiz.id === null ? '' : quiz.id;
        form.name = quiz.name || '';
        form.tags = (quiz.tags && quiz.tags.length) ? quiz.tags.join(', ') : form.tags;
        form.visibility = quiz.visibility || 'public';
        form.allowClone = !!quiz.allowClone;
        form.language = quiz.language || '';
        form.license = quiz.license || '';
        form.description = quiz.description || '';
        questionCards.splice(0);
        (quiz.questions || []).forEach(function(q){
            addQuestion(q);
        });
        if(questionCards.length === 0){
            addQuestion();
        }
        pager.page = 1;
        Vue.nextTick(markClean);
        // Una sola pregunta: si el número no existe se edita el quiz entero.
        if(ui.single > questionCards.length) ui.single = 0;
        // Al editar, el cursor va al títol (addQuestion el posa a la última pregunta; aquest nextTick va després).
        Vue.nextTick(function(){
            var target = ui.single
                ? document.querySelector('.question-card[data-question="' + ui.single + '"] textarea, .question-card[data-question="' + ui.single + '"] input')
                : document.getElementById('name');
            if(target) target.focus();
        });
        var subtitle = document.getElementById('subtitle');
        if(subtitle){
            if(ui.single){
                subtitle.setAttribute('data-i18n', 'editingQuestion');
                subtitle.textContent = t('editingQuestion');
                var back = document.getElementById('back');
                if(back){
                    back.setAttribute('data-i18n', 'backToQuiz');
                    back.textContent = t('backToQuiz');
                    back.href = creatorOriginUrl();
                    // El enlace de arriba también avisa antes de salir sin guardar.
                    back.addEventListener('click', function(ev){ ev.preventDefault(); cancelQuiz(); });
                }
            }else{
                // «Editando quiz ID 72 · Nombre»: el nombre se actualiza mientras se escribe.
                var renderSubtitle = function(){
                    subtitle.textContent = 'Editando quiz ID ' + id + (String(form.name || '').trim() ? ' · ' + String(form.name).trim() : '');
                };
                renderSubtitle();
                Vue.watch(function(){ return form.name; }, renderSubtitle);
            }
        }
    }catch(err){
        notifyError(t('loadError'));
    }
}

function initQuizCreator(){
    addQuestion(undefined, { focus: false });
    var params = new URLSearchParams(window.location.search);
    var idParam = params.get('id');
    var questionParam = parseInt(params.get('question'), 10);
    if(idParam && questionParam >= 1) ui.single = questionParam;
    if(idParam){
        loadQuiz(idParam);
    }else{
        Vue.nextTick(markClean);
        // Quiz nuevo: el foco va al nombre (obligatorio, al menos 3 caracteres).
        Vue.nextTick(function(){ focusField('#name'); });
    }
}

initQuizCreator();
fetchKnownTags();

function parseTagsInput(){
    var raw = form.tags;
    if(!raw) return [];
    return raw.split(',').map(function(t){ return t.trim().toLowerCase(); }).filter(function(t){ return t.length; });
}

function addTagToInput(tag){
    var tags = parseTagsInput();
    if(tags.indexOf(tag) !== -1) return;
    tags.push(tag);
    form.tags = tags.join(', ');
}

function fetchKnownTags(){
    return fetch('/api/tags', { credentials: 'include' })
        .then(function(res){ return res.json(); })
        .then(function(data){
            session.knownTags = Array.isArray(data.tags) ? data.tags : [];
        })
        .catch(function(){
            session.knownTags = [];
        });
}

var langSelector = document.getElementById('lang-select');
if(langSelector){
    langSelector.value = ui.lang;
    langSelector.addEventListener('change', function(){
        ui.lang = langSelector.value;
        EduhootLang.persist(ui.lang);
        applyI18n();
    });
}
applyI18n();
refreshAuthStatus();
