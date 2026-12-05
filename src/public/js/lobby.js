var socket = io({
    reconnection: true,
    reconnectionAttempts: 30,
    reconnectionDelay: 500,
    reconnectionDelayMax: 3000
});

var joinAck = false;
var joinRetryTimer = null;

function resolveLobbyToken(params){
    if(params && params.token){
        return params.token;
    }
    try{
        var pin = params && params.pin ? String(params.pin) : '';
        var name = params && params.name ? String(params.name) : '';
        if(pin && name){
            var map = JSON.parse(localStorage.getItem('playerTokens') || '{}');
            var key = pin + ':' + name;
            if(map[key]) return map[key];
        }
    }catch(e){}
    try{
        var last = JSON.parse(localStorage.getItem('playerLastJoin') || '{}');
        var samePin = params && params.pin && last && String(last.pin) === String(params.pin);
        var sameName = params && params.name && last && String(last.name) === String(params.name);
        if(samePin && sameName && last.token){
            return last.token;
        }
    }catch(e){}
    return '';
}

function tLobby(key){
    return window.i18nPlayer ? window.i18nPlayer.t(key) : key;
}

// Subfase B: els dos missatges de la sala són estat d'una app de Vue.
var initialParams = jQuery.deparam(window.location.search) || {};

var lobby = Vue.createApp({
    template: '#lobby-tpl',
    data: function(){
        return {
            title: tLobby('lobby_wait'),
            detail: tLobby('lobby_check'),
            // Nombre e icono tal como los ve el profesor en la pantalla compartida.
            playerName: initialParams.name ? String(initialParams.name) : '',
            playerIcon: initialParams.icon ? String(initialParams.icon) : '',
            // connecting | joined | slow | reconnecting | offline
            connState: 'connecting',
            leaveConfirming: false,
            // Número de alumnos en la sala. Solo se guarda el total, nunca los nombres.
            count: null,
            // Código de la partida, para comprobar que se está en la correcta.
            pin: initialParams.pin ? String(initialParams.pin) : '',
            // Título del quiz (llega con la confirmación de entrada).
            quizName: '',
            // Modo fantasma activado por el anfitrión en la sala (icono 👻 junto al título).
            ghost: false,
            // Modo de partida (live | selfPaced), que el anfitrión puede cambiar antes de empezar.
            mode: '',
            autoAdvanceSec: 0
        };
    },
    computed: {
        ghostTitle: function(){ return window.i18nPlayer ? window.i18nPlayer.t('ghostBadge') : 'Modo fantasma'; },
        countText: function(){
            if(this.count === null) return '';
            return tLobby('lobby_count').replace('{n}', String(this.count));
        },
        modeText: function(){
            if(!this.mode) return '';
            return (this.mode === 'selfPaced' ? '🟢 ' : '⛔ ') + tLobby('game_mode') + ': ' + tLobby(this.mode === 'selfPaced' ? 'mode_self' : 'mode_live') + (this.mode === 'selfPaced' ? '' : ' · ' + tLobby('mode_advance') + ': ' + (this.autoAdvanceSec > 0 ? this.autoAdvanceSec + ' s' : tLobby('mode_advance_manual')));
        },
        startNote: function(){
            return tLobby('lobby_start_note');
        },
        pinText: function(){
            return tLobby('lobby_pin') + ' ' + this.pin;
        },
        leaveLabel: function(){
            return this.leaveConfirming ? tLobby('lobby_leave_confirm') : tLobby('lobby_leave');
        }
    },
    methods: {
        askLeave: function(){
            if(!this.leaveConfirming){
                this.leaveConfirming = true;
                clearTimeout(leaveResetTimer);
                leaveResetTimer = setTimeout(function(){ lobby.leaveConfirming = false; }, 4000);
                return;
            }
            clearTimeout(leaveResetTimer);
            this.leaveConfirming = false;
            socket.emit('playerLeave');
        }
    }
}).mount('#lobby-app');

// Salir de la sala (confirmado por el alumnado): el servidor confirma y volvemos a la portada.
var leaveResetTimer = null;
socket.on('playerLeft', function(){
    try{ localStorage.removeItem('playerLastJoin'); }catch(e){}
    socket.disconnect();
    window.location.href = '../';
});

function setLobbyStatus(waiting, detail){
    lobby.title = waiting || lobby.title;
    if(detail !== undefined){
        lobby.detail = detail;
    }
}

// Si en 10 s no llega la confirmación, se avisa sin abandonar la sala: sigue reintentando.
var slowTimer = null;
function clearSlowTimer(){
    if(slowTimer){
        clearTimeout(slowTimer);
        slowTimer = null;
    }
}
function startSlowTimer(){
    clearSlowTimer();
    slowTimer = setTimeout(function(){
        slowTimer = null;
        if(joinAck) return;
        lobby.connState = 'slow';
        setLobbyStatus(undefined, tLobby('lobby_slow'));
    }, 10000);
}

// Igual que en la partida: que el móvil no se bloquee mientras espera (si se bloquea, se pierde la conexión).
var wakeLockSentinel = null;
function requestLobbyWakeLock(){
    if(!('wakeLock' in navigator)) return;
    if(wakeLockSentinel && !wakeLockSentinel.released) return;
    navigator.wakeLock.request('screen').then(function(sentinel){
        wakeLockSentinel = sentinel;
        sentinel.addEventListener('release', function(){
            wakeLockSentinel = null;
        });
    }).catch(function(){});
}
document.addEventListener('visibilitychange', function(){
    if(document.visibilityState === 'visible') requestLobbyWakeLock();
});

//When player connects to server
socket.on('connect', function() {
    joinAck = false;

    var params = jQuery.deparam(window.location.search); //Gets data from url
    var resolvedToken = resolveLobbyToken(params);
    if(resolvedToken){
        params.token = resolvedToken;
    }
    
    //Tell server that it is player connection
    socket.emit('player-join', params);
    lobby.connState = 'connecting';
    setLobbyStatus(tLobby('lobby_wait'), tLobby('lobby_name_hint'));
    startSlowTimer();
    requestLobbyWakeLock();
    if(joinRetryTimer){
        clearTimeout(joinRetryTimer);
    }
    joinRetryTimer = setTimeout(function(){
        if(joinAck) return;
        socket.emit('player-join', params);
    }, 1200);
});

socket.on('playerJoinAck', function(data){
    joinAck = true;
    if(data && data.quizName) lobby.quizName = String(data.quizName);
    lobby.ghost = !!(data && data.ghostMode);
    if(data && data.mode) lobby.mode = data.mode;
    lobby.autoAdvanceSec = Number(data && data.autoAdvanceSec) || 0;
    if(joinRetryTimer){
        clearTimeout(joinRetryTimer);
        joinRetryTimer = null;
    }
    clearSlowTimer();
    lobby.connState = 'joined';
    setLobbyStatus(tLobby('lobby_connected'), tLobby('lobby_connected_hint'));
});

// Contador de la sala: el servidor envía la lista completa en cada entrada o salida;
// aquí solo se usa el número.
socket.on('updatePlayerLobby', function(playersInGame){
    lobby.count = Array.isArray(playersInGame) ? playersInGame.length : null;
});

socket.on('disconnect', function(){
    clearSlowTimer();
    lobby.connState = 'offline';
    setLobbyStatus(undefined, tLobby('lobby_offline'));
});

// Expulsado por el anfitrión (issue #29): no reintenta y vuelve a la portada.
function showKicked(){
    joinAck = false;
    clearSlowTimer();
    if(joinRetryTimer){
        clearTimeout(joinRetryTimer);
        joinRetryTimer = null;
    }
    socket.disconnect();
    setLobbyStatus(tLobby('reconnecting_kicked'), '');
    setTimeout(function(){
        window.location.href = '../';
    }, 2500);
}

socket.on('kicked', showKicked);

socket.on('playerJoinRejected', function(data){
    if(data && data.code === 'kicked'){
        showKicked();
        return;
    }
    joinAck = false;
    if(joinRetryTimer){
        clearTimeout(joinRetryTimer);
        joinRetryTimer = null;
    }
    clearSlowTimer();
    // Issue #28: el nom ja està en ús (dos alumnes entrant alhora amb el
    // mateix nom). Torna a l'entrada amb el PIN per a triar-ne un altre.
    if(data && data.code === 'nameTaken'){
        var joinParams = jQuery.deparam(window.location.search);
        setLobbyStatus(tLobby('join_name_taken'), '');
        setTimeout(function(){
            window.location.href = '/join.html?pin=' + encodeURIComponent(joinParams.pin || '') + '&nameTaken=1';
        }, 1200);
        return;
    }
    // Partida solo de proyección: no admite alumnado.
    if(data && data.code === 'projectionOnly'){
        setLobbyStatus(tLobby('join_projection_only'), '');
        setTimeout(function(){ window.location.href = '../'; }, 2500);
        return;
    }
    // Nombre escrito que no cumple la regla: vuelve a la entrada para corregirlo.
    if(data && data.code === 'invalidName'){
        var invalidParams = jQuery.deparam(window.location.search);
        setLobbyStatus(tLobby('join_name_invalid'), '');
        setTimeout(function(){
            window.location.href = '/join.html?pin=' + encodeURIComponent(invalidParams.pin || '') + '&nameInvalid=1';
        }, 1200);
        return;
    }
    var message = data && data.error ? data.error : tLobby('lobby_access_error');
    setLobbyStatus(message, tLobby('lobby_reenter_hint'));
    setTimeout(function(){
        window.location.href = '../';
    }, 1800);
});

//Boot player back to join screen if game pin has no match
socket.on('noGameFound', function(){
    window.location.href = '../';
});
//If the host disconnects, then the player is booted to main screen
socket.on('hostDisconnect', function(){
    window.location.href = '../';
});

socket.on('hostReconnecting', function(){
    lobby.connState = 'reconnecting';
    setLobbyStatus(tLobby('lobby_reconnecting'), tLobby('lobby_reconnecting_hint'));
});

socket.on('hostReconnected', function(){
    lobby.connState = 'joined';
    setLobbyStatus(tLobby('lobby_wait'), tLobby('lobby_name_hint'));
});

//When the host clicks start game, the player screen changes
socket.on('gameStartedPlayer', function(data){
    var params = jQuery.deparam(window.location.search);
    // Autoritme: pantalla propia, cada alumno avanza a su ritmo.
    var page = (data && data.mode === 'selfPaced') ? '/player/self-paced/' : '/player/game/';
    var url = page + "?id=" + socket.id;
    if(params.pin) url += "&pin=" + encodeURIComponent(params.pin);
    if(params.token) url += "&token=" + encodeURIComponent(params.token);
    if(params.name) url += "&name=" + encodeURIComponent(params.name);
    window.location.href = url;
});

// Hide language switcher if present once the game starts
var langSw = document.getElementById('lang-switcher');
if (langSw) {
    socket.on('gameStartedPlayer', function(){
        langSw.style.display = 'none';
    });
}

socket.on('lobbyMode', function(data){
    if(data && data.mode) lobby.mode = data.mode;
    lobby.autoAdvanceSec = Number(data && data.autoAdvanceSec) || 0;
});

socket.on('lobbyGhost', function(data){
    lobby.ghost = !!(data && data.enabled);
});
