var socket = io({
    reconnection: true,
    reconnectionAttempts: 30,
    reconnectionDelay: 500,
    reconnectionDelayMax: 3000
});
var correct = false;
var name;
var score = 0;
var token = null;
var lastAnswers = [];
var rankingTimeout = null;
var timerInterval = null;
var questionCountdownTimer = null;
var wakeLock = null;
var questionActive = false;
var reconnectGraceTimer = null;
var reconnectGraceMs = 40000;
var RECONNECT_GRACE_STORAGE_KEY = 'playerReconnectGrace';
var ANSWER_SHAPE_KEYS = ['shape_triangle', 'shape_diamond', 'shape_circle', 'shape_square'];
var ANSWER_LETTERS = ['A', 'B', 'C', 'D'];
// Correspondencia: lo que envió el alumno y la proporción de acierto, para la corrección.
var lastMatchAnswers = null;
var lastScoreRatio = 0;
// Color de «parcialmente correcta» (naranja) en todos los tipos de pregunta.
var PARTIAL_COLOR = '#f57c00';

function tPlayer(key, fallback){
    return window.i18nPlayer ? window.i18nPlayer.t(key) : (fallback || key);
}




// Pregunta/respostes (bloc 1) i nom/puntuació/rànquing/missatge (bloc 2):
// tot el que depenia de 156 operacions manuals sobre el DOM ara és estat
// reactiu, en una sola app de Vue (Subfase B).
var app = Vue.createApp({
    template: '#player-game-tpl',
    mounted: function(){
        var self = this;
        EduhootTTS.watchAvailability(this.ttsLang(), function(ok){ self.ttsReady = ok; });
    },
    watch: {
        // En desaparéixer el botó (cuenta atrás o resposta) es para la lectura.
        ttsAvailable: function(ok){
            if(!ok){
                EduhootTTS.cancel();
                this.ttsSpeaking = false;
            }
        }
    },
    data: function(){
        return {
            // Avance automático: cuenta atrás hasta la siguiente pregunta (la marca el servidor).
            autoActive: false,
            autoPaused: false,
            autoLeft: 0,
            autoEndAt: 0,
            leaveConfirming: false,
            // Título del quiz (lo envía el servidor al entrar en la partida).
            quizName: '',
            // Idioma del contenido del quiz, para el atributo `lang` de la pregunta y las respuestas.
            contentLang: '',
            questionText: '',
            ttsSpeaking: false,
            ttsMode: 'question',
            ttsReady: false,
            answers: [],
            questionType: 'quiz',
            blind: false,
            blindActiveCount: 0,
            // Correspondencia: textos de las columnas (o, a ciegas, cuántos hay) y forma de responder.
            matchLeft: null,
            matchRight: null,
            matchLeftCount: 0,
            matchRightCount: 0,
            matchBlindStyle: 'codes',
            matchKey: 0,
            // Ordenar: llista barrejada (o, a ciegues, nombre d'elements) i disposició.
            orderItems: null,
            orderCount: 0,
            orderLayout: 'vertical',
            orderKey: 0,
            multiSelections: [],
            playerAnswered: false,
            answersVisible: true,
            freeAnswerValue: '',
            pointsMultiplier: 1,
            badgeKey: 0,
            countdownVisible: false,
            countdownSeconds: 0,
            countdownPreview: '',
            timerLeft: 20,
            timerTotal: 20,
            answerStatusState: '',
            playerName: '',
            // El icono elegido ya está en la URL o en la última entrada; el servidor lo confirma luego.
            playerIcon: (typeof params !== 'undefined' && params && params.icon) || '',
            playerScore: null,
            handRaised: false,
            // Código de la partida tal como viene en la URL (params aún no existe al montar la app).
            gamePin: (typeof params !== 'undefined' && params && params.pin) || new URLSearchParams(window.location.search).get('pin') || '',
            rankText: '',
            // Puesto del jugador (1…) si el ranking está activo; 0 si queda fuera del Top 10.
            rankPos: 0,
            // Racha de aciertos (feature 11): racha actual y bonificación de la última respuesta.
            streak: 0,
            streakBonus: 0,
            message: '',
            messageDetailHtml: '',
            messageVisible: true,
            // Resultado de la pregunta: «correct» o «incorrect» (para su estilo). La barra de tiempo se oculta mientras se ve.
            messageKind: '',
            resultShown: false,
            // Pantallas intermedias: puntos ganados en la última pregunta, y si la partida ha terminado.
            scoreBefore: null,
            gained: 0,
            gameOver: false,
            ghostText: '',
            // Modo fantasma activado en la partida: se muestra el icono 👻 junto al nombre.
            ghostOn: false,
            rankingVisible: false,
            rankingList: []
        };
    },
    computed: {
        nameLabel: function(){
            return this.t('name', 'Name:');
        },
        scoreLabel: function(){
            return this.t('score', 'Score:');
        },
        nameDisplay: function(){
            // Icono y nombre, sin la etiqueta «Nombre:».
            var icon = this.playerIcon ? this.playerIcon + ' ' : '';
            return icon + (this.playerName || '');
        },
        // Código de la partida, con los dígitos agrupados (p. ej. 273 658).
        pinDisplay: function(){
            var pin = String(this.gamePin || '');
            return /^\d{6}$/.test(pin) ? pin.slice(0, 3) + ' ' + pin.slice(3) : pin;
        },
        autoNextText: function(){
            if(this.autoPaused) return this.t('auto_paused', 'Avance pausado');
            return this.t('auto_next_in', 'Siguiente pregunta en {s} s').replace('{s}', this.autoLeft);
        },
        // Icono grande de las pantallas intermedias (respuesta enviada, resultado, fin de partida).
        resultIcon: function(){
            if(this.gameOver) return window.EduEndCelebration ? window.EduEndCelebration.icon(this.rankPos, !!this.rankText) : '🏁';
            if(!this.messageVisible || !this.message) return '';
            var icons = { correct: '✅', partial: '👍', incorrect: '❌' };
            if(this.messageKind && icons[this.messageKind]) return icons[this.messageKind];
            if(this.resultShown) return '🙏';
            if(this.answerStatusState === 'submitted') return '⏳';
            return '';
        },
        // Lector de pantalla: qué se acaba de mostrar (la pregunta, el envío, el resultado o el final). La región
        // está siempre en la página; si apareciera con el texto dentro, muchos lectores no la leerían.
        liveStatus: function(){
            if(this.countdownVisible) return '';
            var parts = [];
            if(this.messageVisible && this.message){
                parts.push(this.message, plainText(this.messageDetailHtml), this.resultSub);
            }else if(this.questionText){
                parts.push(plainText(this.questionHtml));
            }
            return parts.filter(Boolean).join(' ');
        },
        // Línea de detalle bajo el mensaje: puntuación final, puntos ganados o aviso de que se comentará la respuesta.
        // Mode fantasma: la diferència després de cada pregunta i la marca al final.
        ghostLine: function(){
            return (this.resultShown || this.gameOver) ? this.ghostText : '';
        },
        resultSub: function(){
            if(this.gameOver){
                var line = this.playerScore !== null ? (this.scoreLabel + ' ' + this.playerScore) : '';
                return this.rankText ? (line ? line + ' · ' : '') + this.rankText : line;
            }
            if(!this.resultShown) return '';
            if((this.messageKind === 'correct' || this.messageKind === 'partial') && this.gained > 0){
                return this.t('sp_points_gained', '+{n} puntos').replace('{n}', this.gained);
            }
            if(this.messageKind === 'incorrect' && !this.messageDetailHtml){
                return this.t('result_no_answer', 'El profesorado comentará la respuesta correcta.');
            }
            return '';
        },
        streakText: function(){
            var txt = '🔥 ' + this.streak;
            if(this.streakBonus > 0) txt += ' · +' + this.streakBonus;
            return txt;
        },
        // Amarillo corporativo (#ffc800) que vira a rojo según la racha: a más racha, más rojo (rojo pleno a 10).
        scoreColor: function(){
            var ratio = Math.min(Math.max(Number(this.streak) || 0, 0), 10) / 10;
            return 'hsl(' + Math.round(47 * (1 - ratio)) + ', 100%, ' + Math.round(50 + 5 * ratio) + '%)';
        },
        scoreDisplay: function(){
            return this.playerScore !== null ? (this.scoreLabel + ' ' + this.playerScore) : this.scoreLabel;
        },
        questionHtml: function(){
            return formatRichText(this.questionText);
        },
        // Lectura en veu alta (proposta 13). Mai amb el mode «a cegues»:
        // llavors el text no arriba a l'alumnat.
        ttsAnswersAvailable: function(){
            return this.ttsAvailable && (this.answers || []).length > 0;
        },
        ttsAvailable: function(){
            // Només mentre la pregunta està en pantalla i encara no s'ha contestat.
            return !this.blind && !!this.questionText && this.ttsReady && !this.countdownVisible && !this.playerAnswered;
        },
        freeAnswerType: function(){
            return this.questionType === 'short-answer' || this.questionType === 'numeric';
        },
        freeRowVisible: function(){
            return this.freeAnswerType && !this.playerAnswered && this.answersVisible;
        },
        matchingVisible: function(){
            return this.questionType === 'matching' && !this.playerAnswered && this.answersVisible;
        },
        orderVisible: function(){
            return this.questionType === 'order' && !this.playerAnswered && this.answersVisible;
        },
        multiRowVisible: function(){
            return this.questionType === 'multiple' && !this.playerAnswered && this.answersVisible;
        },
        freePlaceholder: function(){
            return this.questionType === 'numeric'
                ? this.t('numeric_placeholder', 'Introduce un número')
                : this.t('text_placeholder', 'Escribe tu respuesta');
        },
        badgeVisible: function(){
            var m = Number(this.pointsMultiplier);
            return Number.isFinite(m) && m > 1;
        },
        badgeText: function(){
            return 'x' + this.pointsMultiplier + ' · ' + this.t('points_double', 'Double points');
        },
        answerStatusVisible: function(){
            return this.answerStatusState === 'pending' || this.answerStatusState === 'submitted';
        },
        answerStatusText: function(){
            return this.answerStatusState === 'submitted'
                ? this.t('status_submitted', 'Respuesta enviada')
                : this.t('status_pending', 'Responde ahora');
        },
        timerPct: function(){
            return Math.max(0, Math.min(100, (this.timerLeft / this.timerTotal) * 100));
        },
        timerColor: function(){
            var pct = this.timerPct;
            if(pct < 35) return 'linear-gradient(135deg, #f97316, #ef4444)';
            if(pct < 60) return 'linear-gradient(135deg, #facc15, #f97316)';
            return 'linear-gradient(135deg, #22c55e, #16a34a)';
        },
        timerText: function(){
            return Math.max(0, Math.ceil(this.timerLeft)) + 's';
        }
    },
    methods: {
        askLeave: function(){
            var self = this;
            if(!this.leaveConfirming){
                this.leaveConfirming = true;
                clearTimeout(leaveResetTimer);
                leaveResetTimer = setTimeout(function(){ self.leaveConfirming = false; }, 4000);
                return;
            }
            clearTimeout(leaveResetTimer);
            this.leaveConfirming = false;
            socket.emit('playerLeave');
        },
        t: function(key, fallback){
            return tPlayer(key, fallback);
        },
        buttonHasContent: function(i){
            if(this.blind) return i < this.blindActiveCount;
            var text = this.answers[i];
            return !!(text && String(text).trim());
        },
        buttonVisible: function(i){
            if(this.questionType === 'matching' || this.questionType === 'order') return false;
            return this.answersVisible && this.buttonHasContent(i);
        },
        buttonHtml: function(i){
            return this.blind ? '' : formatRichText(this.answers[i] || '');
        },
        buttonAriaLabel: function(i){
            if(!this.blind) return null;
            var active = i < this.blindActiveCount;
            return active
                ? (this.t('answer_option') + ' ' + ANSWER_LETTERS[i] + ': ' + this.t(ANSWER_SHAPE_KEYS[i]))
                : '';
        },
        isMultiSelected: function(num){
            return this.multiSelections.indexOf(num) !== -1;
        },
        onAnswerClick: function(num){
            if(this.questionType === 'multiple'){
                this.toggleMultiAnswer(num);
                return;
            }
            if(this.freeAnswerType) return;
            this.submitAnswer(num);
        },
        toggleMultiAnswer: function(num){
            if(this.playerAnswered) return;
            var idx = this.multiSelections.indexOf(num);
            if(idx === -1){
                this.multiSelections.push(num);
            }else{
                this.multiSelections.splice(idx, 1);
            }
        },
        submitMultiAnswers: function(){
            if(this.playerAnswered || !this.multiSelections.length) return;
            this.submitAnswer(this.multiSelections.slice());
        },
        submitFree: function(){
            if(this.playerAnswered) return;
            if(!this.freeAnswerType) return;
            var raw = (this.freeAnswerValue || '').toString();
            if(this.questionType === 'numeric'){
                this.submitAnswer({ number: raw });
            }else{
                this.submitAnswer({ text: raw });
            }
        },
        submitOrder: function(order){
            if(this.playerAnswered) return;
            this.submitAnswer(order);
        },
        submitMatching: function(answers){
            if(this.playerAnswered) return;
            lastMatchAnswers = answers.slice();
            this.submitAnswer(answers);
        },
        submitAnswer: function(payload){
            if(this.playerAnswered) return;
            this.playerAnswered = true;
            socket.emit('playerAnswer', payload);
            this.answersVisible = false;
            this.multiSelections = [];
            this.answerStatusState = 'submitted';
            showMessage(tPlayer('submitted', 'Answer Submitted! Waiting on other players...'));
        },
        // Selección múltiple: el botón marcado se anuncia como pulsado (antes solo cambiaba el color).
        answerPressed: function(num){
            if(this.questionType !== 'multiple') return null;
            return this.isMultiSelected(num) ? 'true' : 'false';
        },
        hidePlayerRanking: function(){
            this.rankingVisible = false;
        },
        // Mano levantada: el anfitrión la ve junto al nombre del alumno durante la pregunta.
        toggleHand: function(){
            var next = !this.handRaised;
            this.handRaised = next;
            socket.emit('raiseHand', { raised: next });
        },
        // Només les respostes (botó 📢); la pregunta es llig amb l'altre botó.
        // Idioma de lectura (NT22): el del contingut del quiz; si no lo tiene, el de la interfaz.
        ttsLang: function(){
            return this.contentLang || document.documentElement.lang;
        },
        toggleSpeechAnswers: function(){
            this.toggleSpeech('answers');
        },
        toggleSpeech: function(what){
            var self = this;
            if(this.ttsSpeaking){
                EduhootTTS.cancel();
                this.ttsSpeaking = false;
                return;
            }
            var onlyAnswers = what === 'answers';
            var shown = (this.answers || []).length ? this.answers : EduhootTTS.itemsParts(this.questionType, this.matchLeft, this.matchRight, this.orderItems);
            var parts = onlyAnswers ? shown.slice() : [this.questionText].concat(shown);
            if(!parts.length) return;
            this.ttsMode = onlyAnswers ? 'answers' : 'question';
            this.ttsSpeaking = true;
            var started = EduhootTTS.speakParts(parts, this.ttsLang(), function(){
                self.ttsSpeaking = false;
            });
            if(!started) this.ttsSpeaking = false;
        }
    }
}).component('matching-board', window.EduhootMatchingBoard).component('order-board', window.EduhootOrderBoard).mount('#player-game');

function plainText(html){
    var el = document.createElement('div');
    el.innerHTML = String(html || '').replace(/<br>/g, ' ');
    return el.textContent.trim();
}

// Mostra/oculta el missatge gran (#message), substituint tot el seu
// contingut (igual que feia abans `textContent = ...`, que esborrava
// qualsevol detall afegit amb appendChild).
function showMessage(text){
    app.message = text;
    app.messageKind = '';
    app.messageVisible = true;
    app.messageDetailHtml = '';
}

function hideMessage(clearText){
    app.messageVisible = false;
    if(clearText){
        app.message = '';
        app.messageDetailHtml = '';
    }
}

var params = jQuery.deparam(window.location.search); //Gets the id from url
try{
    var last = localStorage.getItem('playerLastJoin');
    if(last && (!params.pin || !params.name)){
        var parsed = JSON.parse(last);
        if(parsed && parsed.pin && parsed.name){
            params.pin = params.pin || parsed.pin;
            params.name = params.name || parsed.name;
            params.icon = params.icon || parsed.icon;
            if(!token && parsed.token) token = parsed.token;
        }
    }
}catch(e){}
if(params.token){
    token = params.token;
}else{
    try{
        var tokens = JSON.parse(localStorage.getItem('playerTokens') || '{}');
        var key = (params.pin || '') + ':' + (params.name || '');
        token = tokens[key];
    }catch(e){}
}

function persistJoinState(){
    try{
        var data = {
            pin: params.pin || '',
            name: params.name || '',
            token: token || '',
            icon: params.icon || ''
        };
        localStorage.setItem('playerLastJoin', JSON.stringify(data));
    }catch(e){}
}

function removePlayerToken(){
    try{
        var tokens = JSON.parse(localStorage.getItem('playerTokens') || '{}');
        var key = (params.pin || '') + ':' + (params.name || '');
        if(tokens && Object.prototype.hasOwnProperty.call(tokens, key)){
            delete tokens[key];
            localStorage.setItem('playerTokens', JSON.stringify(tokens));
        }
    }catch(e){}
}

function clearPersistedJoinState(){
    try{ localStorage.removeItem('playerLastJoin'); }catch(e){}
    removePlayerToken();
    token = null;
}

function saveReconnectGrace(ms){
    var graceMs = Number(ms);
    if(!Number.isFinite(graceMs) || graceMs <= 0) return;
    reconnectGraceMs = graceMs;
    var existingExpiresAt = null;
    try{
        var prev = JSON.parse(localStorage.getItem(RECONNECT_GRACE_STORAGE_KEY) || '{}');
        var prevExpiresAt = Number(prev.expiresAt);
        if(Number.isFinite(prevExpiresAt) && prevExpiresAt > Date.now()){
            existingExpiresAt = prevExpiresAt;
        }
    }catch(e){}
    try{
        localStorage.setItem(RECONNECT_GRACE_STORAGE_KEY, JSON.stringify({
            ms: graceMs,
            expiresAt: existingExpiresAt
        }));
    }catch(e){}
}

function loadReconnectGrace(){
    try{
        var raw = localStorage.getItem(RECONNECT_GRACE_STORAGE_KEY);
        if(!raw) return null;
        var parsed = JSON.parse(raw);
        if(!parsed || typeof parsed !== 'object') return null;
        var ms = Number(parsed.ms);
        var expiresAt = Number(parsed.expiresAt);
        if(!Number.isFinite(ms) || ms <= 0 || !Number.isFinite(expiresAt)) return null;
        reconnectGraceMs = ms;
        return { ms: ms, expiresAt: expiresAt };
    }catch(e){
        return null;
    }
}

function clearReconnectGrace(){
    if(reconnectGraceTimer){
        clearInterval(reconnectGraceTimer);
        reconnectGraceTimer = null;
    }
    try{ localStorage.removeItem(RECONNECT_GRACE_STORAGE_KEY); }catch(e){}
}

function setReconnectMessage(text){
    showMessage(text);
}

function tPlayerFormat(key, fallback, vars){
    var txt = tPlayer(key, fallback || key);
    if(!vars || typeof vars !== 'object') return txt;
    return String(txt).replace(/\{(\w+)\}/g, function(_, name){
        return Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : '';
    });
}

function startReconnectGraceCountdown(){
    if(reconnectGraceTimer){
        clearInterval(reconnectGraceTimer);
        reconnectGraceTimer = null;
    }
    var grace = loadReconnectGrace();
    if(!grace){
        grace = { ms: reconnectGraceMs, expiresAt: Date.now() + reconnectGraceMs };
    }else if(!Number.isFinite(grace.expiresAt) || grace.expiresAt <= Date.now()){
        grace.expiresAt = Date.now() + grace.ms;
    }
    try{
        localStorage.setItem(RECONNECT_GRACE_STORAGE_KEY, JSON.stringify({
            ms: grace.ms,
            expiresAt: grace.expiresAt
        }));
    }catch(e){}

    if(grace.ms > 0){
        reconnectGraceMs = grace.ms;
    }

    function render(){
        var remainingMs = Math.max(0, grace.expiresAt - Date.now());
        var remainingSec = Math.ceil(remainingMs / 1000);
        if(!navigator.onLine){
            setReconnectMessage(
                tPlayerFormat(
                    'reconnecting_waiting_network',
                    'Sin conexión - esperando red... ({seconds} s)',
                    { seconds: remainingSec }
                )
            );
        }else{
            setReconnectMessage(
                tPlayerFormat(
                    'reconnecting_saved_spot',
                    'Reconectando... te hemos guardado el sitio durante {seconds} s',
                    { seconds: remainingSec }
                )
            );
        }
        if(remainingMs <= 0){
            clearReconnectGrace();
            clearPersistedJoinState();
            setReconnectMessage(tPlayer('reconnecting_kicked', 'Has salido de la partida'));
        }
    }

    render();
    reconnectGraceTimer = setInterval(render, 500);
}

async function requestWakeLock(){
    if(!questionActive) return;
    if(!('wakeLock' in navigator)) return;
    if(wakeLock && !wakeLock.released) return;
    try{
        wakeLock = await navigator.wakeLock.request('screen');
        if(wakeLock && typeof wakeLock.addEventListener === 'function'){
            wakeLock.addEventListener('release', function(){
                if(wakeLock && wakeLock.released){
                    wakeLock = null;
                }
            });
        }
    }catch(e){}
}

function releaseWakeLock(){
    if(wakeLock){
        try{ wakeLock.release(); }catch(e){}
        wakeLock = null;
    }
}

function emitJoin(){
    var payload = Object.assign({}, params);
    if(token) payload.token = token;
    socket.emit('player-join-game', payload);
}

socket.on('connect', function() {
    persistJoinState();
    //Tell server that it is host connection from game view
    emitJoin();

    app.answersVisible = true;

    // Hide language switcher once in game view
    var langSw = document.getElementById('lang-switcher');
    if (langSw) langSw.style.display = 'none';

    resetTimer();
    clearReconnectGrace();
    if(questionActive){
        requestWakeLock();
    }
});

// NOTA: no registrar 'reconnect' — Socket.io ya dispara 'connect' al reconectar,
// registrar ambos causaría doble player-join-game al servidor.

socket.on('disconnect', function(){
    startReconnectGraceCountdown();
});

socket.on('playerGracePeriod', function(data){
    if(data && data.ms){
        saveReconnectGrace(data.ms);
    }
});

// Mentre l'amfitrió no torna es mostra un avís; en tornar, l'alumne recupera el missatge que tenia
// («Resposta enviada», el resultat de la pregunta…), si mentrestant no n'ha arribat un altre.
var messageBeforeHostLoss = null;
socket.on('hostReconnecting', function(){
    if(!messageBeforeHostLoss){
        messageBeforeHostLoss = { text: app.message, kind: app.messageKind, detail: app.messageDetailHtml, visible: app.messageVisible };
    }
    showMessage(tPlayer('waiting_host', 'Esperando a que vuelva el profesorado...'));
});

socket.on('hostReconnected', function(){
    var prev = messageBeforeHostLoss;
    messageBeforeHostLoss = null;
    if(!prev || app.message !== tPlayer('waiting_host', 'Esperando a que vuelva el profesorado...')) return;
    app.message = prev.text;
    app.messageKind = prev.kind;
    app.messageDetailHtml = prev.detail;
    app.messageVisible = prev.visible;
});

socket.on('noGameFound', function(){
    window.location.href = '../../';//Redirect user to 'join game' page
});

function restoreAnswerControlsAfterReject(messageText){
    app.playerAnswered = false;
    app.answersVisible = true;
    app.answerStatusState = 'pending';
    showMessage(messageText);
}

socket.on('tooManyAnswers', function(){
    restoreAnswerControlsAfterReject(tPlayer('answer_too_many', 'Has enviado demasiadas respuestas seguidas. Espera un momento y vuelve a probar.'));
});

socket.on('answerRejected', function(data){
    var reason = data && data.reason;
    // Ya constaba una respuesta: no se vuelven a mostrar los botones.
    if(reason === 'already-answered') return;
    restoreAnswerControlsAfterReject(reason === 'paused'
        ? tPlayer('answer_paused', 'La partida está en pausa. Responde cuando se reanude.')
        : tPlayer('answer_not_live', 'La pregunta ya no está activa. Podrás responder la siguiente.'));
});

//Get results on last question
socket.on('answerResult', function(data){
    if(data === true || (data && data.outcome === 'correct')){
        correct = true;
    }else if(data && data.outcome){
        correct = data.outcome;
    }
    lastScoreRatio = (data && data.outcome === 'correct') ? 1 : (Number(data && data.ratio) || 0);
    if(data && typeof data.streak === 'number'){
        app.streak = data.streak;
        app.streakBonus = Number(data.bonus) || 0;
    }
});

// Resultado de una correspondencia: cuántas parejas están bien y, si el anfitrión
// muestra las respuestas (llega matchSolution), la corrección de cada una.
function matchingResultHtml(payload, outcome){
    var total = (payload.matchLeft || []).length;
    var hits = outcome === 'correct' ? total : (outcome === 'partial' ? Math.round(lastScoreRatio * total) : 0);
    var html = '<span class="matching-pairs">' + escapeHtml(tPlayer('matching_pairs_result', '{h} de {t} parejas')
        .replace('{h}', hits).replace('{t}', total)) + '</span>';
    if(outcome === 'correct' || !Array.isArray(payload.matchSolution) || !window.EduhootMatchingReview) return html;
    var rows = window.EduhootMatchingReview(payload, lastMatchAnswers);
    html += '<span class="matching-review">';
    rows.forEach(function(row){
        html += '<span class="matching-review-row" data-ok="' + row.ok + '"><span aria-hidden="true">' + (row.ok ? '✓' : '✗') + '</span><span>' +
            '<b>' + escapeHtml(row.code + ' ' + row.left) + '</b> → ' +
            escapeHtml(row.chosen === null ? tPlayer('matching_unpaired', 'sin emparejar') : row.chosen) +
            (row.ok ? '' : '<span class="matching-review-fix">' + escapeHtml(tPlayer('correct_answer', 'Correct answer:') + ' ' + row.correct) + '</span>') +
            '</span></span>';
    });
    return html + '</span>';
}

function updatePlayerRank(playerData){
    if(!Array.isArray(playerData) || playerData.length === 0){
        app.rankText = '';
        app.rankPos = 0;
        return;
    }
    var sorted = playerData.slice().sort(function(a, b){
        return (b.gameData.score || 0) - (a.gameData.score || 0);
    });
    var position = sorted.findIndex(function(p){ return p.playerId === socket.id; });
    if(position !== -1 && position < 10){
        var label = window.i18nPlayer ? window.i18nPlayer.t('rank_top') : 'Top 10 - Puesto';
        app.rankText = label + ' ' + (position + 1);
        app.rankPos = position + 1;
    }else{
        app.rankText = window.i18nPlayer ? window.i18nPlayer.t('rank_out') : 'Fuera del Top 10';
        app.rankPos = 0;
    }
}

// Mode fantasma en aula: la millor marca de cada alumne és al seu navegador. El servidor només diu
// si el mode està actiu i l'empremta del quiz; la comparació és per pregunta (posició original).
var liveGhost = { started: false, on: false, fp: null, mark: null, origs: [], points: {}, current: null, before: 0, score: 0 };

function liveGhostStorage(){
    try{ return window.localStorage; }catch(e){ return null; }
}

function liveGhostText(key, vars){
    var txt = window.i18nPlayer ? window.i18nPlayer.t(key) : key;
    Object.keys(vars || {}).forEach(function(k){ txt = txt.replace('{' + k + '}', vars[k]); });
    return txt;
}

// Partida nova en esta pàgina: s'inicia una vegada, amb la informació que porta la pregunta (o l'inici).
function liveGhostStart(data){
    if(liveGhost.started || !data || !('ghostMode' in data)) return;
    liveGhost.started = true;
    liveGhost.origs = [];
    liveGhost.points = {};
    liveGhost.current = null;
    liveGhost.score = 0;
    liveGhost.on = !!(data.ghostMode && data.ghostFingerprint && window.EduhootGhost);
    app.ghostOn = liveGhost.on;
    if(!liveGhost.on) return;
    liveGhost.fp = data.ghostFingerprint;
    // La marca és la del quiz (la mateixa que a solo): s'identifica per l'empremta, no per l'id.
    liveGhost.mark = EduhootGhost.loadGhost(liveGhostStorage(), liveGhost.fp);
    // Recàrrega a mitad de partida: es retoma el progrés guardat d'esta mateixa partida (només si la pàgina
    // s'ha recarregat; des de la sala d'espera és una navegació nova i no es retoma res).
    if(liveGhostReloaded()){
        var saved = liveGhostReadRun();
        if(saved && saved.pin === String(params.pin || '') && saved.fp === liveGhost.fp){
            liveGhost.origs = Array.isArray(saved.origs) ? saved.origs : [];
            liveGhost.points = saved.points || {};
            liveGhost.score = Number(saved.score) || 0;
        }
    }
}

// Progrés de la partida en curs, per a la recàrrega: només a sessionStorage (es perd en tancar la pestanya).
function liveGhostSession(){
    try{ return window.sessionStorage; }catch(e){ return null; }
}

function liveGhostReloaded(){
    try{
        var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
        return !!nav && nav.type === 'reload';
    }catch(e){
        return false;
    }
}

function liveGhostReadRun(){
    try{
        var st = liveGhostSession();
        return st ? JSON.parse(st.getItem('eduh_ghost_run') || 'null') : null;
    }catch(e){
        return null;
    }
}

function liveGhostSaveRun(){
    var st = liveGhostSession();
    if(!st || !liveGhost.on) return;
    try{
        st.setItem('eduh_ghost_run', JSON.stringify({ pin: String(params.pin || ''), fp: liveGhost.fp, origs: liveGhost.origs, points: liveGhost.points, score: liveGhost.score }));
    }catch(e){}
}

function liveGhostClearRun(){
    var st = liveGhostSession();
    if(st){
        try{ st.removeItem('eduh_ghost_run'); }catch(e){}
    }
}

socket.on('gameStartedPlayer', liveGhostStart);

function liveGhostQuestion(data){
    liveGhostStart(data);
    app.ghostText = '';
    liveGhost.current = (liveGhost.on && data && typeof data.originalIndex === 'number' && data.type !== 'poll') ? data.originalIndex : null;
    liveGhost.before = liveGhost.score;
}

function liveGhostAnswer(playerData){
    var me = Array.isArray(playerData) ? playerData.find(function(p){ return p.playerId === socket.id; }) : null;
    if(!me) return;
    var score = Number(me.gameData.score) || 0;
    if(liveGhost.on && liveGhost.current !== null){
        liveGhost.origs.push(liveGhost.current);
        liveGhost.points[liveGhost.current] = score - liveGhost.before;
        var diff = EduhootGhost.diffFor(liveGhost.mark, liveGhost.origs, score);
        app.ghostText = liveGhost.mark ? liveGhostText('ghostDiff', { diff: EduhootGhost.signed(diff) }) : '';
    }
    liveGhost.score = score;
    liveGhost.current = null;
    liveGhostSaveRun();
}

function liveGhostFinish(){
    if(!liveGhost.on) return;
    var saved = EduhootGhost.saveGhost(liveGhostStorage(), liveGhost.fp, liveGhost.score, liveGhost.points);
    liveGhostClearRun();
    if(saved){
        app.ghostText = liveGhostText('ghostNewBest', {});
    }else if(liveGhost.mark){
        app.ghostText = liveGhostText('ghostBest', { score: liveGhost.mark.total, diff: EduhootGhost.signed(liveGhost.score - liveGhost.mark.total) });
    }
}

socket.on('questionOver', function(playerData, payload){
    liveGhostAnswer(playerData);
    // Se muestra el resultado: la barra de tiempo se oculta hasta la siguiente cuenta atrás.
    app.resultShown = true;
    EduhootTTS.cancel();
    questionActive = false;
    releaseWakeLock();
    setMedia(null, null);
    app.answersVisible = false;
    if(correct === 'poll' || (payload && payload.type === 'poll')){
        document.body.style.backgroundColor = '#607d8b';
        showMessage(tPlayer('poll_thanks', '¡Gracias por responder!'));
    }else if(correct === 'partial'){
        document.body.style.backgroundColor = PARTIAL_COLOR;
        showMessage(tPlayer('partial', 'Respuesta parcialmente correcta: has sumado puntos.'));
        app.messageKind = 'partial';
        if(payload && payload.type === 'matching') app.messageDetailHtml = matchingResultHtml(payload, 'partial');
    }else if(correct == true){
        document.body.style.backgroundColor = "#4CAF50";
        showMessage(window.i18nPlayer ? window.i18nPlayer.t('correct') : "Correct!");
        app.messageKind = 'correct';
        if(payload && payload.type === 'matching') app.messageDetailHtml = matchingResultHtml(payload, 'correct');
    }else if(payload && payload.type === 'matching'){
        document.body.style.backgroundColor = "#f94a1e";
        showMessage(window.i18nPlayer ? window.i18nPlayer.t('incorrect') : "Incorrect!");
        app.messageKind = 'incorrect';
        app.messageDetailHtml = matchingResultHtml(payload, 'incorrect');
    }else{
        document.body.style.backgroundColor = "#f94a1e";
        var incorrectMsg = window.i18nPlayer ? window.i18nPlayer.t('incorrect') : "Incorrect!";
        var correctLabel = window.i18nPlayer ? window.i18nPlayer.t('correct_answer') : "Correct answer:";
        var answerTxt = '';
        if(payload && (payload.type === 'short-answer' || payload.type === 'numeric')){
            if(payload.type === 'short-answer'){
                var accepted = Array.isArray(payload.acceptedAnswers) ? payload.acceptedAnswers : [];
                answerTxt = accepted.join(', ');
            }else{
                var n = (payload.numericAnswer !== undefined && payload.numericAnswer !== null) ? payload.numericAnswer : '';
                var tol = (payload.tolerance !== undefined && payload.tolerance !== null) ? payload.tolerance : 0;
                if(n !== ''){
                    if(Number(tol) > 0){
                        answerTxt = String(n) + ' ± ' + String(tol);
                    }else{
                        answerTxt = String(n);
                    }
                }
            }
        }else{
            var correctAnswers = (payload && Array.isArray(payload.correctAnswers)) ? payload.correctAnswers : [];
            var answerList = [];
            (correctAnswers || []).forEach(function(idx){
                if(lastAnswers && idx && lastAnswers[idx - 1]){
                    answerList.push(lastAnswers[idx - 1]);
                }
            });
            answerTxt = answerList.join(', ');
        }
        showMessage(incorrectMsg);
        app.messageKind = 'incorrect';
        if(answerTxt){
            app.messageDetailHtml = escapeHtml(correctLabel + ' ') + formatRichText(answerTxt);
        }
    }
    app.answerStatusState = '';
    // Con la casilla de puntuaciones y ranking desmarcada, el alumno no ve posición ni Top 10.
    var showScores = !payload || payload.showScores !== false;
    if(showScores){
        updatePlayerRank(playerData);
    }else{
        app.rankText = '';
    }
    stopTimer();
    if(rankingTimeout){
        clearTimeout(rankingTimeout);
    }
    if(showScores){
        rankingTimeout = setTimeout(function(){
            showPlayerRanking(playerData);
        }, 3000);
    }
    socket.emit('getScore');
});

socket.on('newScore', function(data){
    if(app.resultShown && app.scoreBefore !== null) app.gained = Math.max(0, Number(data) - Number(app.scoreBefore));
    app.playerScore = data;
});

// Salir de la partida (confirmado por el alumnado): el servidor confirma y volvemos a la portada.
var leaveResetTimer = null;
socket.on('playerLeft', function(){
    // Se conserva el token del PIN: así, al volver, recupera su nombre. Solo se olvida el último ingreso.
    try{ localStorage.removeItem('playerLastJoin'); }catch(e){}
    socket.disconnect();
    window.location.href = '../../';
});

// Avance automático: el servidor manda el estado; la cuenta atrás se calcula aquí.
socket.on('autoAdvanceState', function(s){
    s = s || {};
    app.autoActive = !!s.active;
    app.autoPaused = !!s.paused;
    var ms = Math.max(0, Number(s.remainingMs) || 0);
    app.autoLeft = Math.ceil(ms / 1000);
    app.autoEndAt = Date.now() + ms;
});
setInterval(function(){
    if(app.autoActive && !app.autoPaused){
        app.autoLeft = Math.max(0, Math.ceil((app.autoEndAt - Date.now()) / 1000));
    }
}, 250);

socket.on('nextQuestionPlayer', function(){
    app.autoActive = false;
    app.resultShown = false;
    correct = false;
    app.playerAnswered = false;
    if(rankingTimeout){
        clearTimeout(rankingTimeout);
        rankingTimeout = null;
    }
    app.questionType = 'quiz';
    app.multiSelections = [];
    app.answersVisible = true;

    hideMessage(false);
    document.body.style.backgroundColor = "white";
    app.rankText = '';
    app.hidePlayerRanking();
    app.handRaised = false;
    stopTimer();
    resetTimer();
    app.answerStatusState = 'pending';
});

socket.on('hostDisconnect', function(){
    window.location.href = "../../";
});

// Expulsado por el anfitrión (issue #29): deja de reconectar y vuelve a la portada.
socket.on('kicked', function(){
    clearReconnectGrace();
    clearPersistedJoinState();
    socket.disconnect();
    setReconnectMessage(tPlayer('reconnecting_kicked', 'Has salido de la partida'));
    setTimeout(function(){
        window.location.href = "../../";
    }, 2500);
});

socket.on('playerGameData', function(data){
   for(var i = 0; i < data.length; i++){
       if(data[i].playerId == socket.id){
           app.playerName = data[i].name;
           app.playerIcon = data[i].icon || '';
           app.playerScore = data[i].gameData.score;
       }
   }
});

socket.on('quizInfo', function(data){
    app.quizName = (data && data.quizName) ? String(data.quizName) : '';
    app.contentLang = (data && data.quizLanguage && window.EduhootLang) ? EduhootLang.contentLang(data.quizLanguage) : '';
});

socket.on('questionMedia', function(data){
    setMedia(data && data.image, data && data.video);
});

function clearQuestionCountdown(){
    if(questionCountdownTimer){
        clearInterval(questionCountdownTimer);
        questionCountdownTimer = null;
    }
    app.countdownVisible = false;
}

function showQuestionCountdown(data){
    clearQuestionCountdown();
    questionActive = false;
    releaseWakeLock();
    stopTimer();
    setMedia(null, null);
    app.playerAnswered = true;
    correct = false;
    app.questionType = 'quiz';
    app.pointsMultiplier = 1;
    app.multiSelections = [];
    app.answersVisible = false;

    var seconds = Math.max(0, Math.ceil(Number(data && data.seconds) || 0));
    // Opció de l'anfitrió: la pregunta es veu durant la compte arrere.
    app.countdownPreview = (data && data.preview && data.preview.question) || '';
    app.questionText = '';
    showMessage('');
    app.answerStatusState = 'pending';
    function render(){
        if(seconds <= 0){
            clearQuestionCountdown();
            return;
        }
        app.countdownVisible = true;
        app.countdownSeconds = seconds;
        seconds -= 1;
    }
    render();
    questionCountdownTimer = setInterval(render, 1000);
}

socket.on('questionCountdown', showQuestionCountdown);

// Fase del vídeo (feature 24): l'alumnat mira la pantalla de l'anfitrió i espera; sense respostes.
socket.on('videoLearnWait', function(){
    questionActive = false;
    app.answersVisible = false;
    app.resultShown = false;
    document.body.style.backgroundColor = "#FFFFFF";
    showMessage(tPlayer('video_wait', 'Mira la pantalla: el profesorado està mostrant un vídeo.'));
});

socket.on('playerQuestion', function(data){
    liveGhostQuestion(data);
    app.resultShown = false;
    app.gained = 0;
    app.scoreBefore = app.playerScore;
    EduhootTTS.cancel();
    clearQuestionCountdown();
    questionActive = true;
    requestWakeLock();
    app.playerAnswered = false;
    correct = false;
    document.body.style.backgroundColor = "#FFFFFF";
    hideMessage(true);
    app.questionText = data.blind ? tPlayer('blind_hint', 'Mira la pantalla para ver la pregunta') : (data.question || '');
    app.pointsMultiplier = Number(data && data.pointsMultiplier) > 1 ? Number(data.pointsMultiplier) : 1;
    if(app.pointsMultiplier > 1) app.badgeKey += 1;
    app.questionType = data.type || 'quiz';
    app.multiSelections = [];
    app.freeAnswerValue = '';
    // updatePlayerAnswerButtons() original sempre tornava visibility='visible'
    // als 4 botons en pintar qualsevol pregunta (a cegues o no) — sense això,
    // la primera pregunta de cada partida es queda invisible (l'únic cas on
    // no hi ha un nextQuestionPlayer/connect previ que ja ho faça).
    app.answersVisible = true;
    lastMatchAnswers = null;
    lastScoreRatio = 0;
    if(data.type === 'matching'){
        app.matchLeft = data.blind ? null : (data.matchLeft || []).slice();
        app.matchRight = data.blind ? null : (data.matchRight || []).slice();
        app.matchLeftCount = Number(data.leftCount) || 0;
        app.matchRightCount = Number(data.rightCount) || 0;
        app.matchBlindStyle = data.blindStyle || 'codes';
        app.matchKey += 1;
    }
    if(data.type === 'order'){
        app.orderItems = data.blind ? null : (data.orderItems || []).slice();
        app.orderCount = Number(data.orderCount) || 0;
        app.orderLayout = data.layout || 'vertical';
        app.orderKey += 1;
    }
    if(data.blind){
        app.blind = true;
        app.blindActiveCount = Math.max(0, Number(data.answerCount) || 0);
        app.answers = [];
        lastAnswers = [];
    }else{
        app.blind = false;
        app.blindActiveCount = 0;
        var shown = window.EduhootTf ? window.EduhootTf.localize(data.type, (data.answers || []).slice(0, 4)) : (data.answers || []).slice(0, 4);
        app.answers = shown;
        lastAnswers = shown.slice();
    }
    if(typeof data.time === 'number'){
        // Una compuesta con tiempo extra pasa de 120 s, y a quien reconecta pueden quedarle menos de 5.
        app.timerTotal = Math.max(1, Math.min(600, data.time));
    }else{
        app.timerTotal = 20;
    }
    resetTimer();
    if(!data.blind){
        setMedia(data.image, data.video);
    }

    // Recarga después de responder: se vuelve a la espera, no a los botones.
    if(data.answered){
        app.playerAnswered = true;
        app.answersVisible = false;
        app.answerStatusState = 'submitted';
        showMessage(tPlayer('submitted', 'Answer Submitted! Waiting on other players...'));
        return;
    }

    if(data && (data.type === 'short-answer' || data.type === 'numeric')){
        Vue.nextTick(function(){
            try{ app.$refs.freeAnswerInput.focus(); }catch(e){}
        });
    }
});

socket.on('GameOver', function(){
    liveGhostFinish();
    questionActive = false;
    releaseWakeLock();
    document.body.style.backgroundColor = "#FFFFFF";
    app.answersVisible = false;
    app.gameOver = true;
    showMessage(window.i18nPlayer ? window.i18nPlayer.t('game_over') : "GAME OVER");
    app.pointsMultiplier = 1;
    // Con ranking, la animación refleja el puesto; sin ranking, confeti y fiesta.
    if(window.EduEndCelebration) window.EduEndCelebration.play({ rank: app.rankPos, hasRanking: !!app.rankText });
});




socket.on('hostSkipped', function(){
    showMessage(window.i18nPlayer ? window.i18nPlayer.t('host_skipped') : 'El anfitrión saltó la pregunta');
});

function showPlayerRanking(playerData){
    var sorted = Array.isArray(playerData) ? playerData.slice().sort(function(a, b){
        return (b.gameData.score || 0) - (a.gameData.score || 0);
    }) : [];
    var top = sorted.slice(0, 10);
    var myId = socket.id;
    var youLabel = (window.i18nPlayer && window.i18nPlayer.t('player_ranking_you')) || 'You';
    if(youLabel === 'player_ranking_you') youLabel = 'You';
    app.rankingList = top.map(function(p){
        var icon = p.icon ? p.icon + ' ' : '';
        var meMark = p.playerId === myId ? ' (' + youLabel + ')' : '';
        return icon + p.name + ' - ' + (p.gameData.score || 0) + meMark;
    });
    app.rankingVisible = true;
    Vue.nextTick(function(){
        try{ app.$refs.rankingClose.focus(); }catch(e){}
    });
}

document.addEventListener('keydown', function(ev){
    if(ev.key === 'Escape' && app.rankingVisible) app.hidePlayerRanking();
});

socket.on('time', function(data){
    if(typeof data.time === 'number'){
        app.timerLeft = Math.max(0, Math.min(app.timerTotal, data.time));
    }
});

function resetTimer(){
    app.timerLeft = app.timerTotal;
    startTimerCountdown();
}

function startTimerCountdown(){
    if(timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(function(){
        if(app.timerLeft > 0){
            app.timerLeft -= 1;
        }
    }, 1000);
}

// El anfitrión pausa, reanuda o amplía el temporizador: se sigue su tiempo y, si está
// pausado, la cuenta atrás del alumno también se para.
socket.on('timerSync', function(data){
    if(!questionActive || !data || typeof data.time !== 'number') return;
    stopTimer();
    app.timerTotal = Math.max(app.timerTotal, data.time);
    app.timerLeft = Math.max(0, Math.min(app.timerTotal, data.time));
    if(!data.paused) startTimerCountdown();
});

// Si el alumno sale de la pestaña, el anfitrión lo ve en su lista de respuestas.
document.addEventListener('visibilitychange', function(){
    socket.emit('tabState', { away: document.hidden });
});

function stopTimer(){
    if(timerInterval){
        clearInterval(timerInterval);
        timerInterval = null;
    }
}

window.addEventListener('online', function(){
    if(!socket.connected){
        socket.connect();
        startReconnectGraceCountdown();
    }
});

window.addEventListener('offline', function(){
    startReconnectGraceCountdown();
});

document.addEventListener('visibilitychange', function(){
    if(document.visibilityState === 'visible'){
        if(!socket.connected){
            socket.connect();
            startReconnectGraceCountdown();
        }
        if(questionActive){
            requestWakeLock();
        }
    }else{
        releaseWakeLock();
    }
});
