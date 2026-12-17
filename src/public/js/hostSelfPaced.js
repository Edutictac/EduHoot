// Pantalla del anfitrión en el modo autoritme (feature 3): progreso por alumno y cierre de la partida.
// Eventos: spProgress (lista), updatePlayerLobby (entradas y salidas → se pide el progreso),
// spEnd (cerrar), GameOver (podio). La puntuación no se muestra en vivo (decisión 2 del plan).
// Reintentos suficientes para cubrir el periodo de gracia máximo (300 s) con el retardo máximo de 3 s.
var socket = io({ reconnection: true, reconnectionAttempts: 200, reconnectionDelay: 500, reconnectionDelayMax: 3000 });
var lang = EduhootLang.init({ preferKey: 'lang-host' });
var params = jQuery.deparam(window.location.search);

var i18n = {
    es: {myGames: 'Partidas',  endGame: 'Acabar partida', endConfirm: 'Confirmar: acabar', reportExpiresNotice: 'Descarga el informe ahora: se borra del servidor en {n} h.', reportSavedNotice: 'El informe queda guardado {d} días en «Partidas». Aquí se borra en {n} h.', downloadReport: 'Descargar informe (CSV)', downloadReportError: 'No se ha podido descargar el informe de la sesión.',
        backToLibrary: 'Biblioteca', noStudents: 'Esperando alumnado…', finished: 'Terminado', handRaised: 'Mano levantada', kickBtn: 'Expulsar', kickConfirm: '¿Seguro?',
        topPlayers: 'Mejores jugadores', hostScores: 'Mostrar puntuaciones y ranking en el anfitrión', summary: '{n} alumnos · {f} han terminado', summaryEnded: 'Partida terminada · {n} alumnos' },
    en: {myGames: 'Games',  endGame: 'End game', endConfirm: 'Confirm: end it', reportExpiresNotice: 'Download the report now: it is deleted from the server in {n} h.', reportSavedNotice: 'The report is kept for {d} days in “Games”. Here it is deleted in {n} h.', downloadReport: 'Download report (CSV)', downloadReportError: 'Could not download the session report.',
        backToLibrary: 'Library', noStudents: 'Waiting for students…', finished: 'Finished', handRaised: 'Hand raised', kickBtn: 'Kick', kickConfirm: 'Sure?',
        topPlayers: 'Top players', hostScores: 'Show scores and ranking on the host screen', summary: '{n} students · {f} finished', summaryEnded: 'Game over · {n} students' },
    de: {
        myGames: 'Spiele',
        endGame: 'Spiel beenden',
        endConfirm: 'Bestätigen: beenden',
        reportExpiresNotice: 'Lade den Bericht jetzt herunter: Er wird in {n} Std. vom Server gelöscht.', reportSavedNotice: 'Der Bericht bleibt {d} Tage unter „Partien“ gespeichert. Hier wird er in {n} Std. gelöscht.', downloadReport: 'Bericht herunterladen (CSV)',
        downloadReportError: 'Der Sitzungsbericht konnte nicht heruntergeladen werden.',
        backToLibrary: 'Bibliothek',
        noStudents: 'Warten auf Schüler…',
        finished: 'Fertig',
        handRaised: 'Hand gehoben',
        kickBtn: 'Entfernen',
        kickConfirm: 'Sicher?',
        topPlayers: 'Beste Spieler',
        hostScores: 'Punkte und Rangliste auf dem Bildschirm der Leitung anzeigen',
        summary: '{n} Schüler · {f} fertig',
        summaryEnded: 'Spiel vorbei · {n} Schüler'
    },
    it: {
        myGames: 'Partite',
        endGame: 'Termina la partita',
        endConfirm: 'Conferma: termina',
        reportExpiresNotice: 'Scarica ora il report: verrà eliminato dal server tra {n} h.', reportSavedNotice: 'Il report resta salvato per {d} giorni in «Partite». Qui viene eliminato tra {n} h.', downloadReport: 'Scarica il report (CSV)',
        downloadReportError: 'Impossibile scaricare il report della sessione.',
        backToLibrary: 'Libreria',
        noStudents: 'In attesa degli studenti…',
        finished: 'Finito',
        handRaised: 'Mano alzata',
        kickBtn: 'Rimuovi',
        kickConfirm: 'Sicuro?',
        topPlayers: 'Migliori giocatori',
        hostScores: 'Mostra punteggi e classifica sullo schermo dell\'host',
        summary: '{n} studenti · {f} hanno finito',
        summaryEnded: 'Partita finita · {n} studenti'
    },
    pt: {
        myGames: 'Jogos',
        endGame: 'Terminar o jogo',
        endConfirm: 'Confirmar: terminar',
        reportExpiresNotice: 'Descarregue o relatório agora: será apagado do servidor em {n} h.', reportSavedNotice: 'O relatório fica guardado {d} dias em «Partidas». Aqui é apagado em {n} h.', downloadReport: 'Descarregar relatório (CSV)',
        downloadReportError: 'Não foi possível descarregar o relatório da sessão.',
        backToLibrary: 'Biblioteca',
        noStudents: 'A aguardar alunos…',
        finished: 'Terminou',
        handRaised: 'Mão levantada',
        kickBtn: 'Remover',
        kickConfirm: 'Tem a certeza?',
        topPlayers: 'Melhores jogadores',
        hostScores: 'Mostrar pontuações e classificação no ecrã do anfitrião',
        summary: '{n} alunos · {f} terminaram',
        summaryEnded: 'Jogo terminado · {n} alunos'
    },
    bg: {
        myGames: 'Игри',
        endGame: 'Край на играта',
        endConfirm: 'Потвърди: край',
        reportExpiresNotice: 'Изтеглете отчета сега: ще бъде изтрит от сървъра след {n} ч.', reportSavedNotice: 'Отчетът се пази {d} дни в «Игри». Тук се изтрива след {n} ч.', downloadReport: 'Изтегли отчета (CSV)',
        downloadReportError: 'Отчетът за сесията не можа да се изтегли.',
        backToLibrary: 'Библиотека',
        noStudents: 'Изчакване на ученици…',
        finished: 'Завършил',
        handRaised: 'Вдигната ръка',
        kickBtn: 'Премахни',
        kickConfirm: 'Сигурен ли си?',
        topPlayers: 'Най-добри играчи',
        hostScores: 'Показвай точките и класирането на екрана на водещия',
        summary: '{n} ученици · {f} завършили',
        summaryEnded: 'Край на играта · {n} ученици'
    },
    ar: {
        myGames: 'الألعاب',
        endGame: 'إنهاء اللعبة',
        endConfirm: 'تأكيد: إنهاء',
        reportExpiresNotice: 'نزّل التقرير الآن: سيُحذف من الخادم بعد {n} ساعة.', reportSavedNotice: 'يُحفظ التقرير {d} يومًا في «المباريات». سيُحذف من هنا بعد {n} ساعة.', downloadReport: 'تنزيل التقرير (CSV)',
        downloadReportError: 'تعذّر تنزيل تقرير الجلسة.',
        backToLibrary: 'المكتبة',
        noStudents: 'في انتظار التلاميذ…',
        finished: 'انتهى',
        handRaised: 'يد مرفوعة',
        kickBtn: 'إزالة',
        kickConfirm: 'هل أنت متأكد؟',
        topPlayers: 'أفضل اللاعبين',
        hostScores: 'إظهار النقاط والترتيب على شاشة المنشّط',
        summary: '{n} تلاميذ · {f} أنهوا',
        summaryEnded: 'انتهت اللعبة · {n} تلاميذ'
    },
    fr: {
        myGames: 'Parties',
        endGame: 'Terminer la partie',
        endConfirm: 'Confirmer : terminer',
        reportExpiresNotice: 'Téléchargez le rapport maintenant : il sera supprimé du serveur dans {n} h.', reportSavedNotice: 'Le rapport est conservé {d} jours dans « Parties ». Ici, il est supprimé dans {n} h.', downloadReport: 'Télécharger le rapport (CSV)',
        downloadReportError: 'Impossible de télécharger le rapport de la session.',
        backToLibrary: 'Bibliothèque',
        noStudents: 'En attente des élèves…',
        finished: 'Terminé',
        handRaised: 'Main levée',
        kickBtn: 'Exclure',
        kickConfirm: 'Sûr ?',
        topPlayers: 'Meilleurs joueurs',
        hostScores: 'Afficher les scores et le classement sur l\'écran de l\'animateur',
        summary: '{n} élèves · {f} ont terminé',
        summaryEnded: 'Partie terminée · {n} élèves'
    },
    ca: {myGames: 'Partides',  endGame: 'Acabar partida', endConfirm: 'Confirmar: acabar', reportExpiresNotice: 'Descarrega l\'informe ara: s\'esborra del servidor en {n} h.', reportSavedNotice: 'L\'informe queda desat {d} dies a «Partides». Aquí s\'esborra en {n} h.', downloadReport: 'Descarregar informe (CSV)', downloadReportError: 'No s\'ha pogut descarregar l\'informe de la sessió.',
        backToLibrary: 'Biblioteca', noStudents: 'Esperant alumnat…', finished: 'Acabat', handRaised: 'Mà alçada', kickBtn: 'Expulsar', kickConfirm: 'Segur?',
        topPlayers: 'Millors jugadors', hostScores: 'Mostrar puntuacions i rànquing a la pantalla principal', summary: '{n} alumnes · {f} han acabat', summaryEnded: 'Partida acabada · {n} alumnes' },
    // Valencià: només el que canvia respecte del català.
    va: { hostScores: 'Mostrar puntuacions i rànquing en la pantalla principal' }
};
function t(key){
    var chain = lang === 'va' ? ['va', 'ca', 'es'] : [lang, 'en', 'es'];
    for(var i = 0; i < chain.length; i++){
        var d = i18n[chain[i]];
        if(d && d[key]) return d[key];
    }
    return key;
}
function fmt(key, vars){
    return t(key).replace(/\{(\w+)\}/g, function(_, k){ return String(vars[k]); });
}

var endResetTimer = null;
var kickResetTimer = null;
var app = Vue.createApp({
    template: '#host-sp-tpl',
    data: function(){
        return { pin: '', quizName: '', ghostMode: false, timeAttack: false, list: [], ended: false, endConfirming: false, hostScores: false, pendingKickId: null,
            podium: { showPodium: true, num1: '', num2: '', num3: '', num4: '', num5: '' }, langTick: 0 };
    },
    computed: {
        reportNoticeText: function(){
            var d = this.podium;
            if(!this.ended || !d || !(d.reportTtlHours > 0)) return '';
            this.langTick;
            return t(d.reportSaved ? 'reportSavedNotice' : 'reportExpiresNotice').replace('{n}', String(d.reportTtlHours)).replace('{d}', String(d.reportSavedDays || 90));
        },
        pinText: function(){ return 'PIN: ' + this.pin; },
        langValue: function(){ void this.langTick; return lang; },
        summaryText: function(){
            var n = this.list.length;
            if(this.ended) return fmt('summaryEnded', { n: n });
            var f = this.list.filter(function(p){ return p.finished; }).length;
            return fmt('summary', { n: n, f: f });
        },
        // Casilla desmarcada: orden alfabético. Marcada: la lista de progreso se ordena por puntos y cada línea lleva su posición
        // (empates: misma posición) y sus puntos; se reordena sola según avanza el alumnado.
        rows: function(){
            var scored = this.hostScores && this.list.some(function(p){ return typeof p.score === 'number'; });
            if(!scored){
                // Sin puntuaciones: orden alfabético.
                return this.list.slice().sort(function(a, b){ return String(a.name).localeCompare(String(b.name)); })
                    .map(function(p){ return { p: p, pos: 0 }; });
            }
            var sorted = this.list.slice().sort(function(a, b){
                var d = (b.score || 0) - (a.score || 0);
                if(d) return d;
                if(a.taMinutes && b.taMinutes && a.taMinutes !== b.taMinutes) return a.taMinutes - b.taMinutes;
                return String(a.name).localeCompare(String(b.name));
            });
            var pos = 0, prev = null;
            return sorted.map(function(p, i){
                if(prev === null || (p.score || 0) !== prev){ pos = i + 1; prev = p.score || 0; }
                return { p: p, pos: pos };
            });
        },
        podiumNames: function(){
            var p = this.podium;
            return [p.num1, p.num2, p.num3, p.num4, p.num5].filter(function(n){ return !!n; });
        }
    },
    methods: {
        t: function(key){ this.langTick; return t(key); },
        pct: function(p){ return p.total ? Math.min(100, Math.round((p.answered / p.total) * 100)) : 0; },
        // Check «Mostrar puntuaciones y ranking en el anfitrión» (prova de concepte del mode a ritme).
        setHostScores: function(ev){
            var on = !!ev.target.checked;
            this.hostScores = on;
            socket.emit('spHostScores', { enabled: on });
        },
        askEnd: function(){
            if(!this.endConfirming){
                this.endConfirming = true;
                clearTimeout(endResetTimer);
                endResetTimer = setTimeout(function(){ app.endConfirming = false; }, 4000);
                return;
            }
            clearTimeout(endResetTimer);
            this.endConfirming = false;
            socket.emit('spEnd');
        },
        askKick: function(p){
            this.pendingKickId = p.playerId;
            clearTimeout(kickResetTimer);
            kickResetTimer = setTimeout(function(){ app.pendingKickId = null; }, 4000);
        },
        confirmKick: function(p){
            clearTimeout(kickResetTimer);
            this.pendingKickId = null;
            socket.emit('kick-player', { playerId: p.playerId });
        },
        goBack: function(){ leaveToLibrary(); },
        downloadReport: function(){ downloadSessionReportCsv(); }
    }
}).component('host-join-header', window.hostJoinHeader).mount('#host-sp');

if(window.EduhootLang && typeof window.EduhootLang.render === 'function') window.EduhootLang.render();
document.querySelectorAll('select[data-lang-options]').forEach(function(sel){
    sel.value = lang;
    sel.addEventListener('change', function(){ lang = sel.value; EduhootLang.persist(lang); app.langTick += 1; if(spMusicPlayer) spMusicPlayer.updateLabels(musicLabels()); });
});

// La música de la sala (iniciada en el lobby) sigue sonando en la ventana principal cuando esta vista va incrustada
// en ella: al acabar o cerrar la partida se para, y la salida se hace en la ventana principal.
function stopSharedMusic(){
    try{
        var shared = window.parent && window.parent !== window && window.parent.eduhootHostAudio;
        if(shared && shared.music) shared.music.pause();
    }catch(e){}
}
function leaveToLibrary(){
    stopSharedMusic();
    (window.top || window).location.href = '/create/';
}
window.addEventListener('pagehide', stopSharedMusic);

// Música de fons (com al lobby i a la vista de juego): si la pàgina és dins del lobby, reutilitza el mateix <audio>.
var musicI18n = {
    es: { title: 'Música de fondo', choose: 'Elige un tema', play: 'Reproducir música', pause: 'Pausar música', prev: 'Anterior', next: 'Siguiente', volume: 'Volumen', none: 'Sin música' },
    en: { title: 'Background music', choose: 'Choose a track', play: 'Play music', pause: 'Pause music', prev: 'Prev', next: 'Next', volume: 'Volume', none: 'No music' },
    de: { title: 'Hintergrundmusik', choose: 'Titel wählen', play: 'Musik abspielen', pause: 'Musik pausieren', prev: 'Zurück', next: 'Weiter', volume: 'Lautstärke', none: 'Keine Musik' },
    it: { title: 'Musica di sottofondo', choose: 'Scegli un brano', play: 'Riproduci musica', pause: 'Metti in pausa la musica', prev: 'Prec.', next: 'Succ.', volume: 'Volume', none: 'Nessuna musica' },
    pt: { title: 'Música de fundo', choose: 'Escolher uma faixa', play: 'Reproduzir música', pause: 'Pausar música', prev: 'Ant.', next: 'Seg.', volume: 'Volume', none: 'Sem música' },
    bg: { title: 'Фонова музика', choose: 'Избери парче', play: 'Пусни музика', pause: 'Пауза на музиката', prev: 'Назад', next: 'Напред', volume: 'Сила на звука', none: 'Без музика' },
    ar: { title: 'موسيقى الخلفية', choose: 'اختر مقطعاً', play: 'شغّل الموسيقى', pause: 'أوقف الموسيقى مؤقتاً', prev: 'السابق', next: 'التالي', volume: 'مستوى الصوت', none: 'بدون موسيقى' },
    fr: { title: 'Musique de fond', choose: 'Choisir un morceau', play: 'Lire la musique', pause: 'Mettre la musique en pause', prev: 'Préc.', next: 'Suiv.', volume: 'Volume', none: 'Pas de musique' },
    ca: { title: 'Música de fons', choose: 'Tria un tema', play: 'Reproduir música', pause: 'Aturar la música', prev: 'Anterior', next: 'Següent', volume: 'Volum', none: 'Sense música' }
};
musicI18n.va = musicI18n.ca;
function musicLabels(){
    var d = musicI18n[lang] || musicI18n.es;
    return { title: d.title, choose: d.choose, play: d.play, pause: d.pause, prev: d.prev, next: d.next, volume: d.volume, none: d.none };
}
var hostSharedAudio = (function(){
    try{
        if(window.parent && window.parent !== window && window.parent.eduhootHostAudio) return window.parent.eduhootHostAudio;
    }catch(e){}
    return null;
})();
var spMusicPlayer = null;
function initSpMusicPlayer(){
    if(typeof initBackgroundMusic !== 'function') return;
    spMusicPlayer = initBackgroundMusic('#sp-music-player', {
        // Només es reutilitza un <audio> de veritat (el del lobby); si no, el reproductor en crea un de propi.
        sharedAudio: (hostSharedAudio && hostSharedAudio.music instanceof HTMLMediaElement) ? hostSharedAudio.music : null,
        storageKey: 'eduhoot-host-music',
        randomStart: true,
        volume: 0.7,
        noneOption: true,
        labels: musicLabels()
    });
}
initSpMusicPlayer();

socket.on('connect', function(){ socket.emit('host-join-game', params); });
socket.on('noGameFound', leaveToLibrary);
socket.on('gamePin', function(d){ app.pin = d.pin || ''; app.quizName = d.quizName || ''; app.ghostMode = !!d.ghostMode; app.timeAttack = !!d.timeAttack; if(app.quizName){ if(window.EduhootTitle) window.EduhootTitle.setBase('EduHoot | ' + app.quizName); else document.title = 'EduHoot | ' + app.quizName; } });
socket.on('hostSession', function(d){
    // El anfitrión puede cambiar de conexión: se guarda el id nuevo para el informe.
    if(d && d.hostId) params.id = d.hostId;
    if(d && d.pin) params.pin = d.pin;
});
socket.on('spProgress', function(list){ app.list = Array.isArray(list) ? list : []; });
socket.on('spHostScoresState', function(d){ app.hostScores = !!(d && d.enabled); });
// Entradas, salidas y expulsiones: se pide el progreso actualizado.
socket.on('updatePlayerLobby', function(){ socket.emit('spProgressRequest'); });
socket.on('GameOver', function(data){
    app.podium = data || app.podium;
    app.ended = true;
    app.endConfirming = false;
    stopSharedMusic();
    try{ localStorage.removeItem('lastHostId'); localStorage.removeItem('lastGamePin'); }catch(e){}
});
socket.on('gameCancelled', leaveToLibrary);

async function downloadSessionReportCsv(){
    if(!params.pin || !params.id){ alert(t('downloadReportError')); return; }
    try{
        var url = '/api/live-games/' + encodeURIComponent(params.pin) + '/report.csv?hostId=' + encodeURIComponent(params.id);
        var res = await fetch(url, { credentials: 'include' });
        if(!res.ok) throw new Error('download-failed');
        var disposition = res.headers.get('Content-Disposition') || '';
        var match = disposition.match(/filename="?([^";]+)"?/i);
        var blob = await res.blob();
        var a = document.createElement('a');
        a.href = window.URL.createObjectURL(blob);
        a.download = (match && match[1]) ? match[1] : ('informe-' + params.pin + '.csv');
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(a.href);
    }catch(err){
        alert(t('downloadReportError'));
    }
}
