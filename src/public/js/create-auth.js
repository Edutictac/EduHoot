// Esta pàgina demana /api/auth/me i publica l'usuari (eduhoot:user): env-badge.js no el torna a demanar.
window.eduhootPublishesUser = true;
// Sesión y cuenta en /create/: login, chip de EduTicTac, propiedad de quizzes anónimos y reclamarlos al entrar, extraído de create.js
// Estado de la zona de cuenta (aviso de entrada, mensajes y modal de
// preferencias/admin), Subfase B, bloque 3. La plantilla #account-tpl lo lee.
var accountState = Vue.reactive({
    modalOpen: false,
    authMessage: '',
    accountMessage: '',
    nick: '',
    authentikEnabled: false,
    importPublicEnabled: false,
    adminReplace: false,
    // Horas que se conserva el informe CSV de una partida terminada (solo admin).
    reportTtl: { hours: '', min: 1, max: 168, status: '' },
    adminImportStatus: '',
    jobs: {
        kahoot: { busy: false, text: '' },
        external: { busy: false, text: '' },
        importPublic: { busy: false, text: '' }
    }
});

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

function ownsLocal(id){
    if(id === undefined || id === null) return false;
    try{
        var stored = JSON.parse(localStorage.getItem('localQuizzes') || '[]');
        return stored.map(function(x){ return String(x); }).indexOf(String(id)) !== -1;
    }catch(e){
        return false;
    }
}

function openAuthModal(){
    // El apodo ya guardado es el que se muestra al abrir las preferencias.
    accountState.nick = (authState.user && authState.user.nickname) || '';
    accountState.modalOpen = true;
    document.body.classList.add('modal-open');
    Vue.nextTick(function(){
        try{ document.getElementById('auth-nick').focus(); }catch(e){}
    });
}

function closeAuthModal(){
    accountState.modalOpen = false;
    document.body.classList.remove('modal-open');
    // Devuelve el foco al botón que abrió el cuadro (teclado y lector de pantalla).
    try{ var opener = document.getElementById('open-account'); if(opener && !opener.classList.contains('hidden')) opener.focus(); }catch(e){}
}

function openCentralAccountMenu(){
    var menu = document.querySelector('edutictac-account details.eta-account');
    if(!menu){
        // Sense xip (Commons no respon): l'accés propi d'EduHoot fa de respost.
        if(accountState.authentikEnabled) loginWithAuthentik();
        else accountState.authMessage = t('accountUnavailable');
        return;
    }
    // El xip tanca el menú amb qualsevol clic de fora: s'obri quan este clic ja ha passat.
    window.setTimeout(function(){
        menu.open = true;
        try{ menu.querySelector('summary').focus(); }catch(e){}
    }, 0);
}

function requireLogin(message){
    accountState.authMessage = message || t('loginToSave');
    openCentralAccountMenu();
}

function warnNoPermission(message){
    var msg = message || t('permissionDenied');
    if(!(authState && authState.user)){
        requireLogin(msg);
        return;
    }
    try{ window.alert(msg); }catch(e){}
}

// Título de la pestaña con el apodo del usuario (el formato depende del entorno: ver env-badge.js).
function updateTitleUserId(){
    var name = authState.user && (authState.user.nickname || authState.user.email);
    if(window.EduhootTitle) window.EduhootTitle.setUser(name || '');
}

// Lo que depende de la sesión fuera de las plantillas de Vue (botón de
// preferencias de la cabecera y título de la pestaña).
function updateAuthUI(){
    var isLogged = !!(authState && authState.user);
    var openAccountBtn = document.getElementById('open-account');
    if(openAccountBtn) openAccountBtn.classList.toggle('hidden', !isLogged);
    // «Mis partidas» (historial de partidas de la cuenta) solo con sesión.
    var myGames = document.getElementById('my-games');
    if(myGames) myGames.classList.toggle('hidden', !isLogged);
    // «Deberes» también solo con sesión (igual que el botón de asignar).
    var myHomework = document.getElementById('my-homework');
    if(myHomework) myHomework.classList.toggle('hidden', !isLogged);

    // Las imágenes SVG de la IA solo con sesión (la plantilla oculta la casilla).
    if(!isLogged){
        iaState.genSvg = false;
        try{ localStorage.setItem('eduh_ia_gen_svg', '0'); }catch(e){}
    }

    updateTitleUserId();
}

function fetchMe(){
    return fetch('/api/auth/me', { credentials: 'include' })
        .then(function(res){
            if(!res.ok) throw new Error();
            return res.json();
        })
        .then(function(user){
            authState.user = user;
            authState.checked = true;
            // Lo usan otras piezas de la pantalla (env-badge.js) sin pedir /api/auth/me otra vez.
            window.eduhootCurrentUser = user;
            window.dispatchEvent(new CustomEvent('eduhoot:user', { detail: user }));
            sessionBridge.clearAttempt();
            updateAuthUI();
            // Al entrar se marca «Sólo mis cuestionarios», salvo que la persona ya lo haya cambiado en esta sesión.
            var savedMine = storedMineOnly();
            currentFilters.mineOnly = savedMine === null ? true : savedMine;
            fetchWithFilters(true);
            loadUserLibraryPageSize();
            claimPendingQuizAfterLogin();
        })
        .catch(function(){
            authState.user = null;
            authState.checked = true;
            window.eduhootCurrentUser = null;
            window.dispatchEvent(new CustomEvent('eduhoot:user', { detail: null }));
            updateAuthUI();
            fetchWithFilters(true);
        });
}

function logout(){
    return fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
        .then(function(){
            authState.user = null;
            currentFilters.mineOnly = false;
            storeMineOnly(null);
            updateAuthUI();
            closeAuthModal();
            reconnectSocket();
            fetchWithFilters();
        })
        .catch(function(){});
}

// Pont de sessió amb el xip d'EduTicTac (session-bridge.js).
var sessionBridge = EduhootSessionBridge.create({
    storageKey: 'eduh_auth_bridge',
    defaultNext: '/create/',
    getUser: function(){ return authState.user; },
    isChecked: function(){ return authState.checked; },
    isAuthentikEnabled: function(){ return accountState.authentikEnabled; },
    onCentralLogout: function(){ return logout(); },
    listenChipEvents: true
});

function loginWithAuthentik(){ sessionBridge.login(); }
function syncCentralSession(){ sessionBridge.sync(); }

function removeLocalQuizId(id){
    if(!id) return;
    try{
        var stored = JSON.parse(localStorage.getItem('localQuizzes') || '[]');
        stored = stored.filter(function(x){ return String(x) !== String(id); });
        localStorage.setItem('localQuizzes', JSON.stringify(stored));
    }catch(e){}
}

function rememberClaimableQuizId(id){
    if(id === undefined || id === null || authState.user) return;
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

async function claimQuizToAccount(id, options){
    var silent = options && options.silent;
    if(!id) return false;
    if(!authState.user){
        try{ localStorage.setItem(PENDING_ACCOUNT_SAVE_KEY, String(id)); }catch(e){}
        requireLogin(t('loginToSave'));
        return false;
    }
    if(!silent) accountState.authMessage = t('savingToAccount');
    try{
        var res = await fetch('/api/quizzes/' + encodeURIComponent(id) + '/claim', {
            method: 'POST',
            headers: { 'X-Owner-Token': getAnonOwnerToken() },
            credentials: 'include'
        });
        var body = {};
        try{ body = await res.json(); }catch(e){}
        if(!res.ok){
            if(!silent) accountState.authMessage = body.error || t('saveToAccountError');
            if(!silent) alert(body.error || t('saveToAccountError'));
            return false;
        }
        removeLocalQuizId(body.previousId || id);
        try{ localStorage.removeItem(PENDING_ACCOUNT_SAVE_KEY); }catch(e){}
        accountState.authMessage = t('saveToAccountOk');
        socket.emit('requestDbNames');
        fetchWithFilters();
        fetchTags();
        return true;
    }catch(err){
        if(!silent) accountState.authMessage = t('saveToAccountError');
        if(!silent) alert(t('saveToAccountError'));
        return false;
    }
}

async function claimPendingQuizAfterLogin(){
    if(!authState.user) return;
    var pending = '';
    try{ pending = localStorage.getItem(PENDING_ACCOUNT_SAVE_KEY) || ''; }catch(e){}
    if(!pending) return;
    await claimQuizToAccount(pending, { silent: true });
}

async function saveNickname(){
    if(!authState.user) return;
    var nick = accountState.nick.trim();
    accountState.accountMessage = t('savingNick') || t('resetWaiting');
    try{
        var res = await fetch('/api/auth/profile', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ nickname: nick })
        });
        var body = {};
        try { body = await res.json(); } catch(e){}
        if(!res.ok){
            accountState.accountMessage = body.error || t('nickSaveError') || t('resetUpdateError');
            return;
        }
        accountState.accountMessage = t('nickSaved') || t('saveOk');
        fetchMe();
    }catch(err){
        accountState.accountMessage = t('nickSaveError') || t('resetUpdateError');
    }
}
