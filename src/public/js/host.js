var socket = io({
    reconnection: true,
    reconnectionAttempts: 200,
    reconnectionDelay: 500,
    reconnectionDelayMax: 3000
});
var params = jQuery.deparam(window.location.search);
var lastHostKey = 'lastHostId';
var lastPinKey = 'lastGamePin';
var hostLangSelect = document.getElementById('host-lang-select');
var hostErrorTimeout = null;
var hostStartClicked = false;
var hostStartGameEmitted = false;
var hostStartWatchdog = null;
var hostStartLastOpts = null;
var HOST_START_ACK_TIMEOUT_MS = 9000;

var HOST_AUTOPLAY_MUSIC_KEY = 'eduhoot_host_autoplay_music';
var HOST_MUSIC_SHOULD_PLAY_KEY = 'eduhoot_host_music_should_play';

var hostLobbyMusicPlayerInstance = null;

var hostLobbyGongAudio = null;
var hostLobbyGongUrl = '/effects/gong.mp3';
var HOST_GONG_VOLUME_BOOST = 1.25;
// Máximo tiempo que esperamos al gong antes de iniciar la partida.
// (Así suena el “golpe” del gong pero no se siente lento.)
var HOST_START_GONG_MAX_WAIT_MS = 2900;

function getHostLobbyMusicVolume(){
    try{
        if(hostLobbyMusicPlayerInstance && hostLobbyMusicPlayerInstance.audio && typeof hostLobbyMusicPlayerInstance.audio.volume === 'number'){
            return hostLobbyMusicPlayerInstance.audio.volume;
        }
    }catch(e){}
    try{
        var v = localStorage.getItem('eduhoot-host-music:volume');
        if(v != null){
            var parsed = parseFloat(v);
            if(!isNaN(parsed)) return parsed;
        }
    }catch(e){}
    return 0.7;
}

function getHostLobbyGongVolume(){
    var base = getHostLobbyMusicVolume();
    if(typeof base !== 'number' || isNaN(base)) base = 0.7;
    if(base < 0) base = 0;
    if(base > 1) base = 1;
    var v = base * HOST_GONG_VOLUME_BOOST;
    if(v > 1) v = 1;
    if(v < 0) v = 0;
    return v;
}

function initHostLobbyGong(){
    if(hostLobbyGongAudio) return;
    try{
        hostLobbyGongAudio = new Audio(hostLobbyGongUrl);
        hostLobbyGongAudio.preload = 'auto';
        // Intentar adelantar carga/decodificación
        try{ hostLobbyGongAudio.load(); }catch(e){}
    }catch(e){
        hostLobbyGongAudio = null;
    }
}

function playHostLobbyGong(){
    initHostLobbyGong();
    if(!hostLobbyGongAudio) return;
    try{
        hostLobbyGongAudio.pause();
        hostLobbyGongAudio.currentTime = 0;
    }catch(e){}
    try{ hostLobbyGongAudio.volume = getHostLobbyGongVolume(); }catch(e){}
    hostLobbyGongAudio.play().catch(function(){});
}

function emitStartGameWhenGongEnds(opts){
    if(hostStartGameEmitted) return;
    function emitNow(){
        if(hostStartGameEmitted) return;
        hostStartGameEmitted = true;
        hostStartLastOpts = opts || null;
        if(hostStartWatchdog){
            clearTimeout(hostStartWatchdog);
        }
        hostStartWatchdog = setTimeout(function(){
            hostStartGameEmitted = false;
            hostStartWatchdog = null;
            lobby.starting = false;
            lobby.showErrorKey('host_error');
        }, HOST_START_ACK_TIMEOUT_MS);
        socket.emit('startGame', opts);
    }
    if(!hostLobbyGongAudio){
        emitNow();
        return;
    }
    var remainingMs = null;
    try{
        var d = hostLobbyGongAudio.duration;
        var t = hostLobbyGongAudio.currentTime;
        if(typeof d === 'number' && isFinite(d) && d > 0 && typeof t === 'number' && isFinite(t) && t >= 0){
            remainingMs = Math.ceil(Math.max(0, d - t) * 1000);
        }
    }catch(e){}
    var maxWaitMs = HOST_START_GONG_MAX_WAIT_MS;
    if(typeof maxWaitMs !== 'number' || !isFinite(maxWaitMs) || maxWaitMs < 0) maxWaitMs = 0;
    // Si conocemos lo que queda, esperamos como mucho hasta ese final (con un pequeño margen), pero capado.
    // Si no lo conocemos, esperamos el máximo establecido.
    var waitMs = (typeof remainingMs === 'number') ? Math.min(maxWaitMs, remainingMs + 80) : maxWaitMs;
    var fired = false;
    function done(){
        if(fired) return;
        fired = true;
        try{ hostLobbyGongAudio.removeEventListener('ended', done); }catch(e){}
        emitNow();
    }
    try{
        if(hostLobbyGongAudio.ended){
            emitNow();
            return;
        }
    }catch(e){}
    try{ hostLobbyGongAudio.addEventListener('ended', done, { once: true }); }catch(e){}
    setTimeout(done, waitMs);
}

var hostLobbyMusicI18n = {
    es: {
        bgMusicTitle: 'Música de fondo',
        bgMusicChoose: 'Elige un tema',
        bgMusicPlay: 'Reproducir música',
        bgMusicPause: 'Pausar música',
        bgMusicPrev: 'Anterior',
        bgMusicNext: 'Siguiente',
        bgMusicVolume: 'Volumen',
        bgMusicNone: 'Sin música',
    },
    en: {
        bgMusicTitle: 'Background music',
        bgMusicChoose: 'Choose a track',
        bgMusicPlay: 'Play music',
        bgMusicPause: 'Pause music',
        bgMusicPrev: 'Prev',
        bgMusicNext: 'Next',
        bgMusicVolume: 'Volume',
        bgMusicNone: 'No music',
    },
    de: {
        bgMusicTitle: 'Hintergrundmusik',
        bgMusicChoose: 'Titel wählen',
        bgMusicPlay: 'Musik abspielen',
        bgMusicPause: 'Musik pausieren',
        bgMusicPrev: 'Zurück',
        bgMusicNext: 'Weiter',
        bgMusicVolume: 'Lautstärke',
        bgMusicNone: 'Keine Musik'
    },
    it: {
        bgMusicTitle: 'Musica di sottofondo',
        bgMusicChoose: 'Scegli un brano',
        bgMusicPlay: 'Riproduci musica',
        bgMusicPause: 'Metti in pausa la musica',
        bgMusicPrev: 'Prec.',
        bgMusicNext: 'Succ.',
        bgMusicVolume: 'Volume',
        bgMusicNone: 'Nessuna musica'
    },
    pt: {
        bgMusicTitle: 'Música de fundo',
        bgMusicChoose: 'Escolher uma faixa',
        bgMusicPlay: 'Reproduzir música',
        bgMusicPause: 'Pausar música',
        bgMusicPrev: 'Ant.',
        bgMusicNext: 'Seg.',
        bgMusicVolume: 'Volume',
        bgMusicNone: 'Sem música'
    },
    bg: {
        bgMusicTitle: 'Фонова музика',
        bgMusicChoose: 'Избери парче',
        bgMusicPlay: 'Пусни музика',
        bgMusicPause: 'Пауза на музиката',
        bgMusicPrev: 'Назад',
        bgMusicNext: 'Напред',
        bgMusicVolume: 'Сила на звука',
        bgMusicNone: 'Без музика'
    },
    ar: {
        bgMusicTitle: 'موسيقى الخلفية',
        bgMusicChoose: 'اختر مقطعاً',
        bgMusicPlay: 'شغّل الموسيقى',
        bgMusicPause: 'أوقف الموسيقى مؤقتاً',
        bgMusicPrev: 'السابق',
        bgMusicNext: 'التالي',
        bgMusicVolume: 'مستوى الصوت',
        bgMusicNone: 'بدون موسيقى'
    },
    fr: {
        bgMusicTitle: 'Musique de fond',
        bgMusicChoose: 'Choisir un morceau',
        bgMusicPlay: 'Lire la musique',
        bgMusicPause: 'Mettre la musique en pause',
        bgMusicPrev: 'Préc.',
        bgMusicNext: 'Suiv.',
        bgMusicVolume: 'Volume',
        bgMusicNone: 'Pas de musique'
    },
    ca: {
        bgMusicTitle: 'Música de fons',
        bgMusicChoose: 'Tria un tema',
        bgMusicPlay: 'Reproduir música',
        bgMusicPause: 'Aturar la música',
        bgMusicPrev: 'Anterior',
        bgMusicNext: 'Següent',
        bgMusicVolume: 'Volum',
        bgMusicNone: 'Sense música',
    },
    va: {
        bgMusicTitle: 'Música de fons',
        bgMusicChoose: 'Tria un tema',
        bgMusicPlay: 'Reproduir música',
        bgMusicPause: 'Aturar la música',
        bgMusicPrev: 'Anterior',
        bgMusicNext: 'Següent',
        bgMusicVolume: 'Volum',
        bgMusicNone: 'Sense música',
    }
};

function getHostLobbyLang(){
    var l = EduhootLang.fromStorage('lang-host');
    if(l && hostLobbyMusicI18n[l]) return l;
    return 'es';
}

function hostLobbyT(key){
    var l = getHostLobbyLang();
    return (hostLobbyMusicI18n[l] && hostLobbyMusicI18n[l][key]) || hostLobbyMusicI18n.es[key] || key;
}

function updateHostLobbyMusicLabels(){
    if(!hostLobbyMusicPlayerInstance || typeof hostLobbyMusicPlayerInstance.updateLabels !== 'function') return;
    hostLobbyMusicPlayerInstance.updateLabels({
        title: hostLobbyT('bgMusicTitle'),
        choose: hostLobbyT('bgMusicChoose'),
        play: hostLobbyT('bgMusicPlay'),
        pause: hostLobbyT('bgMusicPause'),
        prev: hostLobbyT('bgMusicPrev'),
        next: hostLobbyT('bgMusicNext'),
        volume: hostLobbyT('bgMusicVolume')
    });
}

function initHostLobbyMusicPlayer(){
    if(typeof initBackgroundMusic !== 'function') return;
    hostLobbyMusicPlayerInstance = initBackgroundMusic('#host-lobby-music-player', {
        // Reutiliza la misma selección que en la vista de juego.
        storageKey: 'eduhoot-host-music',
        randomStart: true,
        volume: 0.7,
        noneOption: true,
        labels: {
            title: hostLobbyT('bgMusicTitle'),
            choose: hostLobbyT('bgMusicChoose'),
            play: hostLobbyT('bgMusicPlay'),
            pause: hostLobbyT('bgMusicPause'),
            prev: hostLobbyT('bgMusicPrev'),
            next: hostLobbyT('bgMusicNext'),
            volume: hostLobbyT('bgMusicVolume'),
            none: hostLobbyT('bgMusicNone')
        }
    });
}

function syncLangStorage(val){
    if(!val) return;
    EduhootLang.persist(val);
}

// Lobby (Vue): PIN, QR, error, opciones y jugadores salen de estos datos y
// Vue repinta solo cuando cambian. Los textos se traducen con t(), que lee
// Temporizador que cancela la confirmación de expulsión si no se confirma a tiempo.
var kickResetTimer = null;

// `lang` para que Vue sepa que debe repintar al cambiar de idioma.
// Mostrar la pregunta durant la compte arrere (partida en vivo): marcada per defecte; es recorda en este navegador.
function readShowQuestionCountdownHost(){
    try{
        if(localStorage.getItem('eduhoot-host-show-question-countdown') === '0') return false;
    }catch(e){}
    return true;
}

var lobby = Vue.createApp({
    template: '#host-lobby-tpl',
    data: function(){
        return {
            lang: getHostLobbyLang(),
            // Clave de la ayuda «?» abierta (null = ninguna).
            helpOpen: null,
            // Estat del botó «Copiar enlace» (copiat, no copiat o res): nivell superior, no és una opció de partida.
            // true mientras se aplica la vista que llega de la cuenta (así no se vuelve a guardar).
            pin: '',
            players: [],
            // Alumno pendiente de confirmar la expulsión (dos pasos, issue #29).
            pendingKickId: '',
            cancelConfirming: false,
            // Al pulsar «Iniciar partida», mientras suena el gong y llega la confirmación.
            starting: false,
            // Alumnado expulsado en esta partida (sin tokens), para poder desbloquearlo.
            kickedList: [],
            // El quiz tiene alguna correspondencia: se ofrece cómo responderla a ciegas.
            hasMatching: false,
            hasComposite: false,
            // El quiz té alguna pregunta amb vídeo: només aleshores es mostra l'inici del vídeo.
            hasVideo: false,
            // Aviso de caducidad del informe (solo partida sin cuenta): horas, o 0 si queda guardado en «Partidas».
            reportNoticeHours: 0,
            reportNoticeDays: 90,
            // Título del quiz elegido (lo envía el servidor con el PIN).
            quizName: '',
            matchingExtraChoices: [25, 50, 75, 100],
            errorKey: '',
            errorText: '',
            options: {
                randomQuestions: false,
                randomAnswers: true,
                sendToStudents: true,
                showScoresBetween: true,
                // Mostrar respuestas: por defecto activado; si se desactiva, el alumnado no ve la correcta.
                showCorrectAnswers: true,
                // typed: el alumnado escribe su nombre; random: nombre aleatorio de la lista (feature 12).
                nameMode: 'typed',
                // Racha de aciertos (feature 11): bonificación para quien encadena aciertos.
                streak: true,
                // Mode fantasma en aula (opcional): cada alumne compara amb la seua millor marca, al seu navegador.
                ghostMode: false,
                // Solo proyección (feature 31): partida en vivo sin alumnado.
                projectionOnly: false,
                // Time Attack en aula (solo «A su ritmo»): un cronómetro por alumno, con los minutos que elija.
                timeAttack: false,
                restrictSymbols: false,
                restrictNumbers: false,
                // Avance automático entre preguntas: 0 = manual; 3–20 s.
                autoAdvanceSec: 0,
                // Modo de la partida: 'live' (en directo) o 'selfPaced' (cada alumno a su ritmo).
                mode: 'live',
                // Correspondencia a ciegas: codes (toques, por defecto), select o steps.
                matchingBlindStyle: 'codes',
                // Más tiempo en las correspondencias: 25, 50, 75 o 100 % (por defecto, 50 %).
                matchingExtraTime: 50,
                // Tiempos ampliados de esta partida (issue #13). Vacío = mínimo.
                timings: { hostReconnectSec: '', playerReconnectSec: '', cleanupSec: '', inactivityMin: '' },
                time: '',
                // Fase del vídeo: segon en què comença el vídeo (0 = des del principi).
                videoStartSec: 0,
                // Mostrar la pregunta durant la compte arrere: marcada per defecte; es recorda en este navegador.
                showQuestionDuringCountdown: readShowQuestionCountdownHost()
            }
        };
    },
    watch: {
        // La sala de espera del alumnado enseña el 👻 mientras esté activado.
        'options.ghostMode': function(value){
            socket.emit('setLobbyGhost', { enabled: !!value });
        },
        // El alumnado ve y cumple las reglas de nombres del lobby, incluso con su ventana ya abierta.
        'options.mode': function(){
            if(this.options.mode === 'selfPaced') this.options.projectionOnly = false;
            this.emitLobbyMode();
        },
        'options.projectionOnly': function(value){
            socket.emit('setLobbyProjection', { enabled: !!value });
            this.emitNameRules();
        },
        'options.autoAdvanceSec': function(){ this.emitLobbyMode(); },
        'options.restrictSymbols': function(){ this.emitNameRules(); },
        'options.restrictNumbers': function(){ this.emitNameRules(); },
        'options.showQuestionDuringCountdown': function(value){
            try{ localStorage.setItem('eduhoot-host-show-question-countdown', value ? '1' : '0'); }catch(e){}
        }
    },
    computed: {
        // Selector «Modo de partida»: en directo, a su ritmo o solo proyección (en directo y sin alumnado).
        modeChoice: {
            get: function(){
                if(this.options.mode === 'selfPaced') return 'selfPaced';
                return this.options.projectionOnly ? 'projection' : 'live';
            },
            set: function(value){
                this.options.mode = value === 'selfPaced' ? 'selfPaced' : 'live';
                this.options.projectionOnly = value === 'projection';
            }
        },
        modeTip: function(){
            return this.t('tip_mode') + (this.options.projectionOnly ? '\n' + this.t('tip_projection') : '');
        },
        reportNoticeText: function(){
            return this.reportNoticeHours > 0 ? this.t('report_lobby_notice').replace('{n}', String(this.reportNoticeHours)).replace('{d}', String(this.reportNoticeDays)) : '';
        },
        autoAdvanceChoices: function(){
            var list = [];
            for(var n = 3; n <= 20; n++) list.push(n);
            return list;
        },
        // Se guarda la clave (no el texto) para que el error cambie de idioma
        // con el resto; los errores que envía el servidor llegan ya escritos.
        errorMessage: function(){
            return this.errorKey ? this.t(this.errorKey) : this.errorText;
        },
        // Con alumnado unido no se puede cambiar cómo se llaman (nombres escritos o aleatorios).
        nameModeLocked: function(){
            return this.players.length > 0;
        },
        // NT20: las restricciones del nombre solo existen si el alumnado escribe su nombre.
        // Si no, el grupo está oculto e inactivo (no se envían ni se aplican).
        nameRulesActive: function(){
            return !this.options.projectionOnly && this.options.nameMode === 'typed';
        }
    },
    methods: {
        toggleHelp: function(key){ this.helpOpen = (this.helpOpen === key) ? null : key; },
        // Expulsión en dos pasos: el primer toque pide confirmación durante unos segundos.
        askKick: function(player){
            this.pendingKickId = player.playerId;
            clearTimeout(kickResetTimer);
            kickResetTimer = setTimeout(function(){
                lobby.pendingKickId = '';
            }, 4000);
        },
        emitGameTimings: function(){
            var payload = {};
            var t = this.options.timings;
            Object.keys(t).forEach(function(key){
                if(t[key] !== '' && t[key] !== null && t[key] !== undefined) payload[key] = Number(t[key]);
            });
            socket.emit('setGameTimings', payload);
        },
        emitNameRules: function(){
            var active = this.nameRulesActive;
            socket.emit('setNameRules', { restrictSymbols: active && !!this.options.restrictSymbols, restrictNumbers: active && !!this.options.restrictNumbers });
        },
        emitLobbyMode: function(){
            socket.emit('setLobbyMode', { mode: this.options.mode === 'selfPaced' ? 'selfPaced' : 'live', autoAdvanceSec: parseInt(this.options.autoAdvanceSec, 10) || 0 });
        },
        emitNameMode: function(){
            socket.emit('setRandomNames', { enabled: this.options.nameMode === 'random' });
            this.emitNameRules();
        },
        unkick: function(entry){
            socket.emit('unkick-player', { id: entry.id });
        },
        confirmKick: function(player){
            clearTimeout(kickResetTimer);
            this.pendingKickId = '';
            socket.emit('kick-player', { playerId: player.playerId });
        },
        t: function(key){
            void this.lang;
            return window.getHostTranslation ? window.getHostTranslation(key) : key;
        },
        showErrorKey: function(key){
            this.errorText = '';
            this.errorKey = key;
            // Si el error llega al intentar iniciar, la partida no arranca: se reactiva el botón.
            this.starting = false;
        },
        showErrorText: function(text){
            this.errorKey = '';
            this.errorText = text || '';
        },
        startGame: function(){
            startGame();
        },
        askCancelLobby: function(){
            askCancelLobbyStep();
        }
    }
}).component('host-join-header', window.hostJoinHeader).mount('#host-lobby');

// Mostrar botón de reanudar si hay partida activa guardada
try{
    var storedPin = localStorage.getItem(lastPinKey);
    if(storedPin){
        params.pin = params.pin || storedPin;
        lobby.pin = storedPin;
    }
    // inicializar selector de idioma con preferencia previa
    var storedLang = EduhootLang.fromStorage('lang-host');
    if(hostLangSelect && storedLang){
        hostLangSelect.value = storedLang;
        syncLangStorage(storedLang);
    }
}catch(e){}

if(hostLangSelect){
    hostLangSelect.addEventListener('change', function(){
        syncLangStorage(hostLangSelect.value);
        if(window.applyHostTranslations){
            window.applyHostTranslations(hostLangSelect.value);
        }
        lobby.lang = getHostLobbyLang();
        updateHostLobbyMusicLabels();
    });
}

initHostLobbyMusicPlayer();

//When host connects to server
socket.on('connect', function() {
    hostStartGameEmitted = false;
    lobby.starting = false;
    if(hostStartWatchdog){
        clearTimeout(hostStartWatchdog);
        hostStartWatchdog = null;
    }
    if(!params.id){
        lobby.showErrorKey('host_error_missing_id');
        return;
    }
    //Tell server that it is host connection
    socket.emit('host-join', params);
    setTimeout(function(){
        if(!lobby.pin){
            socket.emit('host-join', params);
        }
    }, 2000);
    clearTimeout(hostErrorTimeout);
    hostErrorTimeout = setTimeout(function(){
        if(!lobby.pin){
            lobby.showErrorKey('host_error_timeout');
        }
    }, 4000);
});

socket.on('showGamePin', function(data){
    lobby.pin = (data.pin || '').toString();
    lobby.hasMatching = !!data.hasMatching;
    lobby.hasComposite = !!data.hasComposite;
    lobby.hasVideo = !!data.hasVideo;
    lobby.reportNoticeDays = Number(data.reportSavedDays) || 90;
    lobby.reportNoticeHours = (!data.reportSaved && Number(data.reportTtlHours) > 0) ? Number(data.reportTtlHours) : 0;
    lobby.quizName = (data.quizName || '').toString();
    params.pin = data.pin;
    try{ localStorage.setItem(lastPinKey, data.pin); }catch(e){}
});

//Adds player's name to screen and updates player count
socket.on('updatePlayerLobby', function(data){
    lobby.players = Array.isArray(data) ? data : [];
    socket.emit('getKickedList');
});

// Al crearse la partida, el servidor conoce ya la opción de nombres: se sincroniza la elegida.
socket.on('gamePin', function(){
    if(lobby && lobby.emitNameMode) lobby.emitNameMode();
    if(lobby && lobby.emitNameRules) lobby.emitNameRules();
    if(lobby && lobby.emitLobbyMode) lobby.emitLobbyMode();
    if(lobby && lobby.emitGameTimings) lobby.emitGameTimings();
});

socket.on('kickedList', function(list){
    lobby.kickedList = Array.isArray(list) ? list : [];
});

//Tell server to start game if button is clicked
function startGame(){
    if(hostStartGameEmitted){
        return;
    }
    hostStartClicked = true;
    // Respuesta inmediata: el botón se bloquea y se avisa de que la partida está arrancando.
    lobby.starting = true;
    try{
        sessionStorage.setItem(HOST_AUTOPLAY_MUSIC_KEY, '1');
        // Requisitos:
        // - al iniciar partida: sonar gong
        // - la música debe continuar / arrancar automáticamente aunque no se hubiese dado a "Reproducir"
        sessionStorage.setItem(HOST_MUSIC_SHOULD_PLAY_KEY, '1');
    }catch(e){}

    // Gesto del usuario: podemos disparar audio aquí sin bloqueo de autoplay.
    playHostLobbyGong();
    if(hostLobbyMusicPlayerInstance && typeof hostLobbyMusicPlayerInstance.play === 'function'){
        hostLobbyMusicPlayerInstance.play();
    }

    var options = lobby.options;
    var opts = {
        randomQuestions: !!options.randomQuestions,
        randomAnswers: !!options.randomAnswers,
        sendToStudents: !!options.sendToStudents,
        showScoresBetween: !!options.showScoresBetween,
        showCorrectAnswers: !!options.showCorrectAnswers,
        streak: !!options.streak,
        ghostMode: !!options.ghostMode,
        projectionOnly: options.mode !== 'selfPaced' && !!options.projectionOnly,
        timeAttack: options.mode === 'selfPaced' && !!options.timeAttack,
        // NT20: sin nombres escritos (aleatorios o solo proyección), las restricciones no se envían.
        restrictSymbols: !options.projectionOnly && options.nameMode === 'typed' && !!options.restrictSymbols,
        restrictNumbers: !options.projectionOnly && options.nameMode === 'typed' && !!options.restrictNumbers,
        showQuestionDuringCountdown: !!options.showQuestionDuringCountdown,
        autoAdvanceSec: parseInt(options.autoAdvanceSec, 10) || 0,
        mode: options.mode === 'selfPaced' ? 'selfPaced' : 'live',
        pin: (function(){
            try{
                return (params && params.pin) || localStorage.getItem(lastPinKey) || '';
            }catch(e){
                return (params && params.pin) || '';
            }
        })()
    };
    if(opts.projectionOnly){
        // El papel sigue el orden del quiz: la proyección no baraja preguntas ni respuestas.
        opts.randomQuestions = false;
        opts.randomAnswers = false;
        opts.ghostMode = false;
    }
    if(lobby.hasMatching && !opts.sendToStudents && !opts.projectionOnly){
        opts.matchingBlindStyle = options.matchingBlindStyle || 'codes';
    }
    if(lobby.hasComposite){
        opts.matchingExtraTime = parseInt(options.matchingExtraTime, 10) || 50;
    }
    // v-model en un input numérico da un número o '' si está vacío.
    var rawTime = options.time == null ? '' : String(options.time).trim();
    if(rawTime){
        var parsedTime = parseInt(rawTime, 10);
        if(!isNaN(parsedTime)){
            if(parsedTime < 5) parsedTime = 5;
            if(parsedTime > 120) parsedTime = 120;
            opts.timePerQuestion = parsedTime;
        }
    }
    opts.videoStartSec = Math.max(0, Math.min(3600, parseInt(options.videoStartSec, 10) || 0));
    emitStartGameWhenGongEnds(opts);
}
// Cancelar desde el lobby: pide confirmación (dos pasos) y el servidor cierra la partida.
var lobbyCancelResetTimer = null;
function askCancelLobbyStep(){
    if(!lobby.cancelConfirming){
        lobby.cancelConfirming = true;
        clearTimeout(lobbyCancelResetTimer);
        lobbyCancelResetTimer = setTimeout(function(){ lobby.cancelConfirming = false; }, 4000);
        return;
    }
    clearTimeout(lobbyCancelResetTimer);
    lobby.cancelConfirming = false;
    socket.emit('cancelGame');
}
socket.on('gameCancelled', function(){
    // Cerrar el lobby para la música.
    if(hostLobbyMusicPlayerInstance && typeof hostLobbyMusicPlayerInstance.pause === 'function') hostLobbyMusicPlayerInstance.pause();
    window.location.href = "/";
});

//When server starts the game
socket.on('gameStarted', function(id){
    console.log('Game Started!');
    hostStartGameEmitted = false;
    if(hostStartWatchdog){
        clearTimeout(hostStartWatchdog);
        hostStartWatchdog = null;
    }
    try{ localStorage.setItem(lastHostKey, id); }catch(e){}
    var pin = null;
    try{ pin = localStorage.getItem(lastPinKey); }catch(e){}
    var qs = '?id=' + encodeURIComponent(id);
    if(pin) qs += '&pin=' + encodeURIComponent(pin);
    // Autoritme: pantalla propia del anfitrión (progreso por alumno).
    var gameUrl = (lobby.options.mode === 'selfPaced' ? "/host/self-paced/" : "/host/game/") + qs;
    if(!openEmbeddedHostGame(gameUrl)){
        window.location.href = gameUrl;
    }
});

// Carga la vista de juego en un iframe sin salir de esta página. Así la música y el
// gong siguen siendo los <audio> que desbloqueó el clic en "Iniciar partida" y el
// navegador no vuelve a bloquear el autoplay al cambiar de página.
// Títol de la pàgina durant una partida a su ritmo: «EduHoot | <títol del quiz>». Buit en els altres casos.
function setHostTitle(text){
    if(!text) return;
    if(window.EduhootTitle) window.EduhootTitle.setBase(text); else document.title = text;
}

function hostEmbeddedTitle(){
    if(lobby.options.mode !== 'selfPaced') return '';
    var name = (lobby.quizName || '').trim();
    return name ? 'EduHoot | ' + name : 'EduHoot';
}

function openEmbeddedHostGame(url){
    if(!hostStartClicked || document.getElementById('host-game-frame')) return false;
    var music = hostLobbyMusicPlayerInstance;
    if(!music || !music.audio || typeof music.detach !== 'function') return false;
    try{
        music.detach();
        window.eduhootHostAudio = { music: music.audio, gong: hostLobbyGongAudio };
        // La vista de juego abre su propia conexión de anfitrión, como al navegar.
        socket.disconnect();
        var frame = document.createElement('iframe');
        frame.id = 'host-game-frame';
        frame.className = 'host-game-frame';
        frame.setAttribute('allow', 'autoplay; fullscreen');
        frame.setAttribute('allowfullscreen', '');
        frame.addEventListener('load', function(){
            try{
                // El títol de la vista de joc (sense el prefix de l'entorn ni l'usuari, que hi posa EduhootTitle).
                var inner = frame.contentWindow.EduhootTitle ? frame.contentWindow.EduhootTitle.base() : frame.contentDocument.title;
                setHostTitle(hostEmbeddedTitle() || inner);
                frame.contentWindow.focus();
            }catch(e){}
        });
        setHostTitle(hostEmbeddedTitle());
        frame.src = url;
        document.body.classList.add('host-game-embedded');
        document.body.appendChild(frame);
        // Si se recarga, se abre directamente la vista de juego (como antes).
        try{ window.history.replaceState(null, '', url); }catch(e){}
        return true;
    }catch(e){
        return false;
    }
}

// La ayuda «?» se cierra al pulsar fuera o con Esc.
document.addEventListener('click', function(e){
    if(lobby.helpOpen && !e.target.closest('.help')){ lobby.helpOpen = null; }
});
document.addEventListener('keydown', function(e){
    if(e.key === 'Escape' && lobby.helpOpen){ lobby.helpOpen = null; }
});

// Precarga del gong al cargar la portada
initHostLobbyGong();

socket.on('noGameFound', function(){
   hostStartGameEmitted = false;
   if(hostStartWatchdog){
       clearTimeout(hostStartWatchdog);
       hostStartWatchdog = null;
   }
   lobby.showErrorKey('host_error');
});

socket.on('hostError', function(payload){
    hostStartGameEmitted = false;
    lobby.starting = false;
    if(hostStartWatchdog){
        clearTimeout(hostStartWatchdog);
        hostStartWatchdog = null;
    }
    if(payload && payload.error){
        lobby.showErrorText(payload.error);
    }else{
        lobby.showErrorKey('host_error');
    }
});
