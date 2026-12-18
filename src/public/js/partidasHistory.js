// Mis partidas (docente): historial de las partidas acabadas con cuenta (GET /api/partidas, 90 días).
// Vista de tarjetas o detalle, imagen de fondo y paginador compartidos (listPageCommon.js); colores propios.
var lang = EduhootLang.init({ preferKey: 'lang' });

var i18n = {
    es: { footerPrivacy: 'Privacidad', footerCookies: 'Cookies', footerSource: 'Código fuente', colStreak: 'Racha', tipAvTmp: 'Tiempo medio por respuesta (segundos).', tipSumTmp: 'Suma de los tiempos de respuesta (segundos). No incluye el tiempo entre preguntas.', tipRealTmp: 'Duración real desde el inicio hasta el final (segundos). No está disponible en partidas.', delete: 'Borrar', deleteConfirm: 'Pulsa otra vez para borrar', resultsClose: 'Cerrar', results: 'Resultados', resultsLoading: 'Cargando resultados…', resultsError: 'No se pudieron cargar los resultados.', resPlayers: 'Clasificación', resQuestions: 'Por pregunta', colPos: 'Pos.', colStudent: 'Alumno', colPoints: 'Puntos', colCorrect: 'Aciertos', colWrong: 'Fallos', colPartial: 'Parciales', colNoAnswer: 'Sin resp.', colQ: 'Nº', colQText: 'Pregunta', colOkPct: '% acierto', title: 'Mis partidas', langLabel: 'Idioma', loading: 'Cargando…', needLogin: 'Inicia sesión para ver tus partidas.', goLogin: 'Ir a iniciar sesión',
        back: 'Biblioteca', backHome: 'Inicio', myGames: 'Partidas', myHomework: 'Deberes', empty: 'Aún no has terminado ninguna partida. Las partidas que acabes con tu cuenta aparecen aquí durante 90 días.',
        colQuiz: 'Cuestionario', colMode: 'Modo', colStudents: 'Alum', colFinished: 'Estado', colTime: 'Tiempo', colExpires: 'Caduca', downloadCsv: 'Descargar CSV',
        mode_selfPaced: 'A su ritmo', mode_live: 'En directo', recover: 'Recuperar', finish: 'Terminar', finishConfirm: 'Pulsa otra vez para terminar', error_finish: 'No se ha podido terminar la partida (ya no está en curso).', running: 'En curso', progressText: '{finished} de {players} han terminado', error_load: 'No se han podido cargar las partidas.',
        viewLabel: 'Vista', viewCards: 'Tarjetas', viewDetail: 'Lista', coverLabel: 'Imagen de fondo', coverNone: 'Sin imagen', cover10: 'Imagen al 10 %', cover20: 'Imagen al 20 %', cover30: 'Imagen al 30 %', cover40: 'Imagen al 40 %', cover50: 'Imagen al 50 %', adminAll: 'Ver todos los usuarios (admin)', colOwner: 'Propietario',
        paginationPrev: 'Anterior', paginationNext: 'Siguiente', paginationPageInfo: 'Página {current} de {total}', pageSizeLabel: 'Por página', pageSizeAuto: 'Ajustar a la ventana' },
    en: { footerPrivacy: 'Privacy', footerCookies: 'Cookies', footerSource: 'Source code', colStreak: 'Streak', tipAvTmp: 'Average response time per answer (seconds).', tipSumTmp: 'Sum of the response times (seconds). Excludes the time between questions.', tipRealTmp: 'Real duration from start to end (seconds). Not available for games.', delete: 'Delete', deleteConfirm: 'Press again to delete', resultsClose: 'Close', results: 'Results', resultsLoading: 'Loading results…', resultsError: 'Could not load the results.', resPlayers: 'Ranking', resQuestions: 'By question', colPos: 'Pos.', colStudent: 'Student', colPoints: 'Points', colCorrect: 'Correct', colWrong: 'Wrong', colPartial: 'Partial', colNoAnswer: 'No answer', colQ: 'No.', colQText: 'Question', colOkPct: '% correct', title: 'My games', langLabel: 'Language', loading: 'Loading…', needLogin: 'Sign in to see your games.', goLogin: 'Go to sign in',
        back: 'Library', backHome: 'Home', myGames: 'Games', myHomework: 'Homework', empty: 'You have not finished any game yet. Games you finish with your account appear here for 90 days.',
        colQuiz: 'Quiz', colMode: 'Mode', colStudents: 'Stud', colFinished: 'Status', colTime: 'Time', colExpires: 'Expires', downloadCsv: 'Download CSV',
        mode_selfPaced: 'Self-paced', mode_live: 'Live', recover: 'Reopen', finish: 'End', finishConfirm: 'Press again to end', error_finish: 'The game could not be ended (it is no longer running).', running: 'In progress', progressText: '{finished} of {players} finished', error_load: 'The games could not be loaded.',
        viewLabel: 'View', viewCards: 'Cards', viewDetail: 'List', coverLabel: 'Background image', coverNone: 'No image', cover10: 'Image at 10 %', cover20: 'Image at 20 %', cover30: 'Image at 30 %', cover40: 'Image at 40 %', cover50: 'Image at 50 %', adminAll: 'Show all users (admin)', colOwner: 'Owner',
        paginationPrev: 'Previous', paginationNext: 'Next', paginationPageInfo: 'Page {current} of {total}', pageSizeLabel: 'Per page', pageSizeAuto: 'Fit to window' },
    de: { footerPrivacy: 'Datenschutz', footerCookies: 'Cookies', footerSource: 'Quellcode',
        delete: 'Löschen',
        deleteConfirm: 'Nochmal drücken zum Löschen',
        resultsClose: 'Schließen',
        results: 'Ergebnisse',
        resultsLoading: 'Ergebnisse werden geladen…',
        resultsError: 'Ergebnisse konnten nicht geladen werden.',
        resPlayers: 'Rangliste',
        resQuestions: 'Nach Frage',
        colPos: 'Pl.',
        colStudent: 'Schüler',
        colPoints: 'Punkte',
        colCorrect: 'Richtig',
        colWrong: 'Falsch',
        colPartial: 'Teilweise',
        colNoAnswer: 'Ohne Antw.',
        colQ: 'Nr.',
        colQText: 'Frage',
        colOkPct: '% richtig',
        title: 'Meine Spiele',
        langLabel: 'Sprache',
        loading: 'Wird geladen…',
        needLogin: 'Melde dich an, um deine Spiele zu sehen.',
        goLogin: 'Zur Anmeldung',
        back: 'Bibliothek', backHome: 'Startseite',
        myGames: 'Spiele',
        myHomework: 'Hausaufgaben',
        empty: 'Du hast noch kein Spiel beendet. Spiele, die du mit deinem Konto beendest, erscheinen hier 90 Tage lang.',
        colQuiz: 'Quiz',
        colMode: 'Modus',
        colStudents: 'Schüler',
        colFinished: 'Status',
        colTime: 'Zeit',
        colExpires: 'Läuft ab',
        downloadCsv: 'CSV herunterladen',
        mode_selfPaced: 'Im eigenen Tempo',
        mode_live: 'Live',
        error_load: 'Die Spiele konnten nicht geladen werden.',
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
        pageSizeAuto: 'An Fenster anpassen'
    },
    it: { footerPrivacy: 'Privacy', footerCookies: 'Cookie', footerSource: 'Codice sorgente',
        delete: 'Elimina',
        deleteConfirm: 'Premi di nuovo per eliminare',
        resultsClose: 'Chiudi',
        results: 'Risultati',
        resultsLoading: 'Caricamento dei risultati…',
        resultsError: 'Impossibile caricare i risultati.',
        resPlayers: 'Classifica',
        resQuestions: 'Per domanda',
        colPos: 'Pos.',
        colStudent: 'Studente',
        colPoints: 'Punti',
        colCorrect: 'Corrette',
        colWrong: 'Errate',
        colPartial: 'Parziali',
        colNoAnswer: 'Senza risp.',
        colQ: 'N.',
        colQText: 'Domanda',
        colOkPct: '% corrette',
        title: 'Le mie partite',
        langLabel: 'Lingua',
        loading: 'Caricamento…',
        needLogin: 'Accedi per vedere le tue partite.',
        goLogin: 'Vai all\'accesso',
        back: 'Libreria', backHome: 'Home',
        myGames: 'Partite',
        myHomework: 'Compiti',
        empty: 'Non hai ancora terminato nessuna partita. Le partite che termini con il tuo account compaiono qui per 90 giorni.',
        colQuiz: 'Quiz',
        colMode: 'Modalità',
        colStudents: 'Stud.',
        colFinished: 'Stato',
        colTime: 'Tempo',
        colExpires: 'Scade',
        downloadCsv: 'Scarica CSV',
        mode_selfPaced: 'Al proprio ritmo',
        mode_live: 'Dal vivo',
        error_load: 'Impossibile caricare le partite.',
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
        pageSizeAuto: 'Adatta alla finestra'
    },
    pt: { footerPrivacy: 'Privacidade', footerCookies: 'Cookies', footerSource: 'Código-fonte',
        delete: 'Eliminar',
        deleteConfirm: 'Prima outra vez para eliminar',
        resultsClose: 'Fechar',
        results: 'Resultados',
        resultsLoading: 'A carregar resultados…',
        resultsError: 'Não foi possível carregar os resultados.',
        resPlayers: 'Classificação',
        resQuestions: 'Por pergunta',
        colPos: 'Pos.',
        colStudent: 'Aluno',
        colPoints: 'Pontos',
        colCorrect: 'Certas',
        colWrong: 'Erradas',
        colPartial: 'Parciais',
        colNoAnswer: 'Sem resp.',
        colQ: 'N.º',
        colQText: 'Pergunta',
        colOkPct: '% certas',
        title: 'Os meus jogos',
        langLabel: 'Idioma',
        loading: 'A carregar…',
        needLogin: 'Inicie sessão para ver os seus jogos.',
        goLogin: 'Ir para o início de sessão',
        back: 'Biblioteca', backHome: 'Início',
        myGames: 'Jogos',
        myHomework: 'Trabalhos de casa',
        empty: 'Ainda não terminou nenhum jogo. Os jogos que terminar com a sua conta aparecem aqui durante 90 dias.',
        colQuiz: 'Questionário',
        colMode: 'Modo',
        colStudents: 'Alun.',
        colFinished: 'Estado',
        colTime: 'Tempo',
        colExpires: 'Expira',
        downloadCsv: 'Descarregar CSV',
        mode_selfPaced: 'Ao seu ritmo',
        mode_live: 'Em direto',
        error_load: 'Não foi possível carregar os jogos.',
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
        pageSizeAuto: 'Ajustar à janela'
    },
    bg: { footerPrivacy: 'Поверителност', footerCookies: 'Бисквитки', footerSource: 'Изходен код',
        delete: 'Изтрий',
        deleteConfirm: 'Натисни пак, за да изтриеш',
        resultsClose: 'Затвори',
        results: 'Резултати',
        resultsLoading: 'Зареждане на резултатите…',
        resultsError: 'Резултатите не можаха да се заредят.',
        resPlayers: 'Класиране',
        resQuestions: 'По въпрос',
        colPos: 'Поз.',
        colStudent: 'Ученик',
        colPoints: 'Точки',
        colCorrect: 'Верни',
        colWrong: 'Грешни',
        colPartial: 'Частични',
        colNoAnswer: 'Без отг.',
        colQ: '№',
        colQText: 'Въпрос',
        colOkPct: '% верни',
        title: 'Моите игри',
        langLabel: 'Език',
        loading: 'Зареждане…',
        needLogin: 'Влез, за да видиш игрите си.',
        goLogin: 'Към влизането',
        back: 'Библиотека', backHome: 'Начало',
        myGames: 'Игри',
        myHomework: 'Домашни',
        empty: 'Още не си завършил игра. Игрите, които завършиш с профила си, се показват тук 90 дни.',
        colQuiz: 'Куиз',
        colMode: 'Режим',
        colStudents: 'Уч.',
        colFinished: 'Състояние',
        colTime: 'Време',
        colExpires: 'Изтича',
        downloadCsv: 'Изтегли CSV',
        mode_selfPaced: 'В собствен ритъм',
        mode_live: 'На живо',
        error_load: 'Игрите не можаха да се заредят.',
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
        pageSizeAuto: 'Побери в прозореца'
    },
    ar: { footerPrivacy: 'الخصوصية', footerCookies: 'ملفات تعريف الارتباط', footerSource: 'الكود المصدري',
        delete: 'حذف',
        deleteConfirm: 'اضغط مرة أخرى للحذف',
        resultsClose: 'إغلاق',
        results: 'النتائج',
        resultsLoading: 'جارٍ تحميل النتائج…',
        resultsError: 'تعذّر تحميل النتائج.',
        resPlayers: 'الترتيب',
        resQuestions: 'حسب السؤال',
        colPos: 'المرتبة',
        colStudent: 'التلميذ',
        colPoints: 'النقاط',
        colCorrect: 'الصحيحة',
        colWrong: 'الخاطئة',
        colPartial: 'الجزئية',
        colNoAnswer: 'بلا إجابة',
        colQ: 'رقم',
        colQText: 'السؤال',
        colOkPct: '% الصحيحة',
        title: 'ألعابي',
        langLabel: 'اللغة',
        loading: 'جارٍ التحميل…',
        needLogin: 'سجّل الدخول لرؤية ألعابك.',
        goLogin: 'الذهاب إلى تسجيل الدخول',
        back: 'المكتبة', backHome: 'الرئيسية',
        myGames: 'الألعاب',
        myHomework: 'الواجبات',
        empty: 'لم تُنهِ أي لعبة بعد. الألعاب التي تنهيها بحسابك تظهر هنا لمدة 90 يوماً.',
        colQuiz: 'الاختبار',
        colMode: 'النمط',
        colStudents: 'تلام.',
        colFinished: 'الحالة',
        colTime: 'الوقت',
        colExpires: 'تنتهي',
        downloadCsv: 'تنزيل CSV',
        mode_selfPaced: 'بالإيقاع الشخصي',
        mode_live: 'مباشر',
        error_load: 'تعذّر تحميل الألعاب.',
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
        pageSizeAuto: 'ملاءمة النافذة'
    },
    fr: { footerPrivacy: 'Confidentialité', footerCookies: 'Cookies', footerSource: 'Code source',
        delete: 'Supprimer',
        deleteConfirm: 'Appuie encore pour supprimer',
        resultsClose: 'Fermer',
        results: 'Résultats',
        resultsLoading: 'Chargement des résultats…',
        resultsError: 'Impossible de charger les résultats.',
        resPlayers: 'Classement',
        resQuestions: 'Par question',
        colPos: 'Pos.',
        colStudent: 'Élève',
        colPoints: 'Points',
        colCorrect: 'Correctes',
        colWrong: 'Fausses',
        colPartial: 'Partielles',
        colNoAnswer: 'Sans rép.',
        colQ: 'N°',
        colQText: 'Question',
        colOkPct: '% réussite',
        title: 'Mes parties',
        langLabel: 'Langue',
        loading: 'Chargement…',
        needLogin: 'Connecte-toi pour voir tes parties.',
        goLogin: 'Aller à la connexion',
        back: 'Bibliothèque', backHome: 'Accueil',
        myGames: 'Parties',
        myHomework: 'Devoirs',
        empty: 'Tu n\'as terminé aucune partie. Les parties terminées avec ton compte apparaissent ici pendant 90 jours.',
        colQuiz: 'Quiz',
        colMode: 'Mode',
        colStudents: 'Élèv.',
        colFinished: 'État',
        colTime: 'Temps',
        colExpires: 'Expire',
        downloadCsv: 'Télécharger le CSV',
        mode_selfPaced: 'À son rythme',
        mode_live: 'En direct',
        error_load: 'Impossible de charger les parties.',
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
        pageSizeAuto: 'Adapter à la fenêtre'
    },
    ca: { footerPrivacy: 'Privacitat', footerCookies: 'Galetes', footerSource: 'Codi font', colStreak: 'Ratxa', tipAvTmp: 'Temps mitjà per resposta (segons).', tipSumTmp: 'Suma dels temps de resposta (segons). No inclou el temps entre preguntes.', tipRealTmp: 'Durada real des de l\'inici fins al final (segons). No està disponible en partides.', delete: 'Esborrar', deleteConfirm: 'Torna a prémer per a esborrar', resultsClose: 'Tancar', results: 'Resultats', resultsLoading: 'Carregant resultats…', resultsError: 'No s\'han pogut carregar els resultats.', resPlayers: 'Classificació', resQuestions: 'Per pregunta', colPos: 'Pos.', colStudent: 'Alumne', colPoints: 'Punts', colCorrect: 'Encerts', colWrong: 'Errors', colPartial: 'Parcials', colNoAnswer: 'Sense resp.', colQ: 'Nº', colQText: 'Pregunta', colOkPct: '% encert', title: 'Les meves partides', langLabel: 'Idioma', loading: 'Carregant…', needLogin: 'Inicia sessió per a veure les teues partides.', goLogin: 'Anar a iniciar sessió',
        back: 'Biblioteca', backHome: 'Inici', myGames: 'Partides', myHomework: 'Deures', empty: 'Encara no has acabat cap partida. Les partides que acabes amb el teu compte apareixen ací durant 90 dies.',
        colQuiz: 'Qüestionari', colMode: 'Mode', colStudents: 'Alum', colFinished: 'Estat', colTime: 'Temps', colExpires: 'Caduca', downloadCsv: 'Descarregar CSV',
        mode_selfPaced: 'Al seu ritme', mode_live: 'En directe', recover: 'Recuperar', finish: 'Acabar', finishConfirm: 'Prem una altra vegada per a acabar', error_finish: 'No s\'ha pogut acabar la partida (ja no està en curs).', running: 'En curs', progressText: '{finished} de {players} han acabat', error_load: 'No s\'han pogut carregar les partides.',
        viewLabel: 'Vista', viewCards: 'Targetes', viewDetail: 'Llista', coverLabel: 'Imatge de fons', coverNone: 'Sense imatge', cover10: 'Imatge al 10 %', cover20: 'Imatge al 20 %', cover30: 'Imatge al 30 %', cover40: 'Imatge al 40 %', cover50: 'Imatge al 50 %', adminAll: 'Mostrar tots els usuaris (admin)', colOwner: 'Propietari',
        paginationPrev: 'Anterior', paginationNext: 'Següent', paginationPageInfo: 'Pàgina {current} de {total}', pageSizeLabel: 'Per pàgina', pageSizeAuto: 'Ajustar a la finestra' }
};

function t(key){
    var chain = lang === 'va' ? ['va', 'ca', 'es'] : [lang, 'en', 'es'];
    for(var i = 0; i < chain.length; i++){
        var d = i18n[chain[i]];
        if(d && d[key]) return d[key];
    }
    return key;
}

var eduApp = Vue.createApp({
    template: '#pt-tpl',
    mixins: [EduhootListMixin],
    data: function(){
        return {
            listKey: 'partidas', page: eduhootReadPage('partidas'), loading: true, user: null, showAll: eduhootReadShowAll(), list: [], error: '', langTick: 0,
            results: null, resultsGame: '', resultsQuizId: '', resultsQuizHref: '', resultsLoading: false, resultsError: '', deleting: '', finishing: '',
            listView: eduhootReadView('partidas'), pageSizeChoice: eduhootReadSizeChoice('partidas'), coverLevel: eduhootReadCoverLevel()
        };
    },
    mounted: function(){
        var self = this;
        EduhootLang.render();
        window.addEventListener('resize', function(){ self.measure(); });
        fetch('/api/auth/me', { credentials: 'include' })
            .then(function(res){ return res.ok ? res.json() : null; })
            .then(function(user){
                self.user = user;
                if(!user) return null;
                return fetch(self.listUrl(), { credentials: 'include' })
                    .then(function(res){ if(!res.ok) throw new Error('load'); return res.json(); })
                    .then(function(list){ self.list = Array.isArray(list) ? list : []; });
            })
            .catch(function(){ self.error = 'error_load'; })
            .then(function(){
                self.loading = false;
                self.$nextTick(function(){ self.measure(); bindLangSelect(); self.observePager(); });
            });
    },
    methods: {
        t: function(key){ this.langTick; return t(key); },
        quizWord: function(){ this.langTick; return eduhootQuizWord(); },
        // Administración: casilla para ver las partidas de todos los usuarios (por defecto, solo las propias).
        isAdmin: function(){ return !!(this.user && this.user.role === 'admin'); },
        listUrl: function(){ return '/api/partidas' + eduhootListQuery(this.isAdmin() && this.showAll, this.quizFilter); },
        isMine: function(g){ return !g.ownerId || !this.user || String(g.ownerId) === String(this.user.id); },
        toggleAll: function(){
            var self = this;
            eduhootSaveShowAll(this.showAll);
            this.error = '';
            this.page = 1;
            return fetch(this.listUrl(), { credentials: 'include' })
                .then(function(res){ if(!res.ok) throw new Error('load'); return res.json(); })
                .then(function(list){ self.list = Array.isArray(list) ? list : []; self.$nextTick(function(){ self.measure(); }); })
                .catch(function(){ self.error = 'error_load'; });
        },
        dateText: function(iso){
            if(!iso) return '—';
            var d = new Date(iso);
            if(isNaN(d.getTime())) return '—';
            return d.toLocaleString(lang === 'va' ? 'ca' : lang, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
        },
        // Partida en curs: «En curso · 3 de 12 han terminado»; terminada: su fecha.
        finishedText: function(g){
            if(g.status !== 'running') return this.dateText(g.finishedAt);
            var p = g.progress || { players: g.playersCount || 0, finished: 0 };
            return this.t('running') + ' · ' + this.t('progressText').replace('{finished}', p.finished).replace('{players}', p.players);
        },
        // Color del estado: en curso (ámbar), en curso con todo el alumnado terminado (celeste), acabada (verde claro).
        statusClass: function(g){
            if(g.status !== 'running') return 'pt-status--done';
            var p = g.progress || { players: g.playersCount || 0, finished: 0 };
            return p.players > 0 && p.finished >= p.players ? 'pt-status--all' : 'pt-status--running';
        },
        // Resultats d'una partida: classificació i aciertos per pregunta (com a Mis deberes).
        openResults: function(g){
            var self = this;
            this.resultsGame = g.quizName || '';
            this.resultsQuizId = g.quizId === undefined || g.quizId === null ? '' : g.quizId;
            // El título lleva a la visualización del quiz si quien consulta puede verlo.
            this.resultsQuizHref = g.quizViewable && g.quizId ? '/create/quiz/?id=' + encodeURIComponent(g.quizId) : '';
            this.results = null;
            this.resultsError = '';
            this.resultsLoading = true;
            // El detall ocupa el lloc de la llista: la finestra es queda dalt (no a l'altura de la fila premuda).
            window.scrollTo(0, 0);
            fetch('/api/partidas/' + encodeURIComponent(g.id) + '/results', { credentials: 'include' })
                .then(function(res){ if(!res.ok) throw new Error('results'); return res.json(); })
                .then(function(data){ self.results = data; })
                .catch(function(){ self.resultsError = 'error'; })
                .then(function(){ self.resultsLoading = false; });
        },
        // Correcciones de administración sobre el informe de una partida acabada: cambiar el nombre o quitar a un participante.
        adminActions: function(){
            var self = this;
            if(!this.isAdmin() || !this.results || this.results.status === 'running') return [];
            return [
                { key: 'rename', icon: '✏️', title: eduhootAdminText('renameTip'), run: function(r){ self.renameParticipant(r); } },
                { key: 'delete', icon: '🗑️', danger: true, title: eduhootAdminText('deleteTip'), run: function(r){ self.removeParticipant(r); } }
            ];
        },
        adminUrl: function(){ return '/api/partidas/' + encodeURIComponent(this.results.id) + '/participants'; },
        reloadResults: function(){
            var self = this;
            return fetch('/api/partidas/' + encodeURIComponent(this.results.id) + '/results', { credentials: 'include' })
                .then(function(res){ if(!res.ok) throw new Error('results'); return res.json(); })
                .then(function(data){ self.results = data; });
        },
        renameParticipant: function(row){
            var self = this;
            return eduhootAdminAsk(row.name).then(function(next){
                if(next === null || next.trim() === '' || next.trim() === row.name) return null;
                return eduhootAdminRequest('PATCH', self.adminUrl(), { from: row.name, to: next.trim(), position: row.position }).then(function(out){
                    return out.error ? eduhootAdminFail(out.error) : self.reloadResults();
                });
            });
        },
        removeParticipant: function(row){
            var self = this;
            return eduhootAdminConfirm('deleteGameConfirm', { name: row.name }).then(function(yes){
                if(!yes) return null;
                return eduhootAdminRequest('DELETE', self.adminUrl() + '?name=' + encodeURIComponent(row.name) + '&position=' + encodeURIComponent(row.position)).then(function(out){
                    return out.error ? eduhootAdminFail(out.error) : self.reloadResults();
                });
            });
        },
        closeResults: function(){
            var self = this;
            this.results = null; this.resultsError = '';
            // El paginador se vuelve a crear al cerrar: hay que volver a observarlo (barra flotante).
            this.$nextTick(function(){ self.measure(); self.observePager(); });
        },
        // Esborrar una partida: primer clic demana confirmació (4 s), el segon l'esborra.
        // Terminar una partida en curs (doble pulsación, como borrar): el servidor cierra la partida y guarda el informe.
        askFinish: function(g){
            var self = this;
            if(this.finishing !== g.id){
                this.finishing = g.id;
                clearTimeout(finishTimer);
                finishTimer = setTimeout(function(){ self.finishing = ''; }, 4000);
                return;
            }
            this.finishing = '';
            fetch('/api/partidas/' + encodeURIComponent(g.id) + '/finish', { method: 'POST', credentials: 'include' })
                .then(function(res){ if(!res.ok) throw new Error('finish'); return res.json(); })
                .then(function(){ return fetch(self.listUrl(), { credentials: 'include' }).then(function(r){ return r.json(); }); })
                .then(function(list){ self.list = Array.isArray(list) ? list : []; })
                .catch(function(){ self.error = 'error_finish'; });
        },
        recoverUrl: function(g){ return '/host/self-paced/?pin=' + encodeURIComponent(g.pin); },
        askDelete: function(g){
            var self = this;
            if(this.deleting !== g.id){
                this.deleting = g.id;
                clearTimeout(deleteTimer);
                deleteTimer = setTimeout(function(){ self.deleting = ''; }, 4000);
                return;
            }
            this.deleting = '';
            fetch('/api/partidas/' + encodeURIComponent(g.id), { method: 'DELETE', credentials: 'include' })
                .then(function(res){ if(!res.ok) throw new Error('delete'); return res.json(); })
                .then(function(){
                    self.list = self.list.filter(function(x){ return x.id !== g.id; });
                    if(self.results && self.results.id === g.id) self.closeResults();
                })
                .catch(function(){ self.error = 'error_delete'; });
        },
        // Participants: columnes comunes amb Mis deberes (alumne, punts i % d'encert) més posició, errors i sense resposta.
        playerRows: function(){
            return (this.results ? this.results.players : []).map(function(p){
                var w = eduhootAxWeighted(p.answers);
                return { weighted: p.correct + w.value, partialCount: w.partial, rowKey: p.position + '-' + p.name, position: p.position, name: p.name, icon: p.icon, score: p.score, correct: p.correct, total: p.correct + p.wrong + p.unanswered, wrong: p.wrong, unanswered: p.unanswered, streak: p.streak, avgSeconds: p.avgSeconds, sumSeconds: p.sumSeconds, realSeconds: p.realSeconds };
            });
        },
        playerColumns: function(){
            var self = this;
            return [
                { key: 'position', label: this.t('colPos') },
                { key: 'name', label: this.t('colStudent'), text: function(r){ return (r.icon ? r.icon + ' ' : '') + r.name; } },
                { key: 'score', label: this.t('colPoints') },
                { key: 'pct', label: this.t('colOkPct'), text: function(r){ return eduhootPctW(r.weighted, r.total, r.partialCount); }, sortValue: function(r){ return r.total ? r.weighted / r.total : 0; } },
                { key: 'wrong', label: this.t('colWrong') },
                { key: 'unanswered', label: this.t('colNoAnswer') },
                { key: 'streak', label: this.t('colStreak'), text: function(r){ return r.streak === null || r.streak === undefined ? '—' : String(r.streak); } },
                { key: 'avgSeconds', label: 'AvTm', tip: this.t('tipAvTmp'), headClass: 'col-time-head', text: function(r){ return r.avgSeconds === null || r.avgSeconds === undefined ? '—' : r.avgSeconds.toFixed(1) + ' s'; }, sortValue: function(r){ return r.avgSeconds || 0; } },
                { key: 'sumSeconds', label: 'SuTm', tip: this.t('tipSumTmp'), headClass: 'col-time-head', text: function(r){ return r.sumSeconds === null || r.sumSeconds === undefined ? '—' : r.sumSeconds.toFixed(1) + ' s'; }, sortValue: function(r){ return r.sumSeconds || 0; } },
                { key: 'realSeconds', label: 'ReTm', tip: this.t('tipRealTmp'), headClass: 'col-time-head', text: function(r){ return r.realSeconds === null || r.realSeconds === undefined ? '—' : r.realSeconds.toFixed(1) + ' s'; }, sortValue: function(r){ return r.realSeconds || 0; } }
            ];
        },
        // Capçalera del detall (vore results-head): línia d'informació, CSV i etiquetes de la botonera.
        infoLine: function(){
            var r = this.results;
            return (this.resultsQuizId !== '' ? this.quizWord() + ' #' + this.resultsQuizId + ' · ' : '') + this.t('mode_' + r.mode) + ' · PIN ' + r.pin + ' · ' + this.t('colFinished') + ': ' + this.finishedText(r) + ' · ' + this.t('colStudents') + ': ' + r.playersCount;
        },
        csvHref: function(){ return '/api/partidas/' + encodeURIComponent(this.results.id) + '/report.csv'; },
        headLabels: function(){ return { csv: this.t('downloadCsv'), close: this.t('resultsClose') }; },
        questionRows: function(){
            var players = this.results ? this.results.players : [];
            return (this.results ? this.results.questions : []).map(function(q){
                // Valor de los parciales de esta pregunta (de las respuestas de cada alumno).
                var partialValue = 0;
                players.forEach(function(p){ (p.answers || []).forEach(function(a){ if(a.number === q.number && a.result === 'partial') partialValue += Number(a.ratio) || 0; }); });
                return { weighted: q.correct + partialValue, number: q.number, text: q.text, correct: q.correct, total: q.correct + q.partial + q.wrong + q.unanswered, partial: q.partial, wrong: q.wrong, unanswered: q.unanswered };
            });
        },
        // Respuestas de cada alumno (componente «answers-explorer»): una partida en directo tiene un solo intento por alumno.
        axQuestions: function(){
            return (this.results ? this.results.questions : []).map(function(q){ return { number: q.number, text: q.text, expected: q.expected }; });
        },
        // La clave es única aunque un informe antiguo repita un nombre (la posición no se repite); el nombre repetido
        // se distingue con «(2)», «(3)»… para que cada registro se vea por separado.
        axPeople: function(){
            var seen = {};
            return (this.results ? this.results.players : []).map(function(p){
                seen[p.name] = (seen[p.name] || 0) + 1;
                return { key: p.position + '|' + p.name, name: seen[p.name] > 1 ? p.name + ' (' + seen[p.name] + ')' : p.name, icon: p.icon || '', attempts: [{ no: 1, score: p.score, answers: p.answers || [] }] };
            });
        },
        questionLabels: function(){
            return { q: this.t('colQ'), text: this.t('colQText'), ok: this.t('colOkPct'), partial: this.t('colPartial'), wrong: this.t('colWrong'), noAnswer: this.t('colNoAnswer') };
        },
        // La portada és la del quiz de la partida (si ja no existeix, el logo).
        coverSrc: function(g){
            return '/api/quizzes/' + encodeURIComponent(g.quizId || '') + '/cover';
        }
    }
});
eduhootRegisterResultsTables(eduApp);
eduhootRegisterAnswersExplorer(eduApp);
var app = eduApp.mount('#pt-app');

var deleteTimer = null;
var finishTimer = null;

function bindLangSelect(){
    var select = document.getElementById('lang-select');
    if(!select || select.__bound) return;
    select.__bound = true;
    EduhootLang.render();
    select.value = lang;
    select.addEventListener('change', function(){ EduhootLang.persist(select.value); window.location.reload(); });
}
