// Solo en stage y solo con sesión de administración (el servidor responde 404 o 401 en otro caso).
(function(){
    var API = '/api/admin/settings/stage-redirect';
    var btn = document.getElementById('stage-redirect-toggle');
    var state = null;
    function paint(st){
        state = st;
        document.getElementById('stage-redirect-ico').textContent = st.active ? '🔄' : '🌐';
        document.getElementById('stage-redirect-title').textContent = st.active
            ? 'Redirección activa: quien no ha iniciado sesión va a producción'
            : 'Redirección desactivada: Stage está abierto a todo el mundo';
        document.getElementById('stage-redirect-desc').textContent = st.forcedOff
            ? 'Forzada a «off» con STAGE_REDIRECT=off en el servidor.'
            : (st.active ? 'Pulsa para abrir Stage a todo el mundo.' : 'Pulsa para redirigir a producción a quien no ha iniciado sesión.');
        // En stage, el emoji del estado de la redirección va delante del título.
        var h1 = document.querySelector('h1');
        h1.textContent = (st.active ? '🔄 ' : '🌐 ') + h1.textContent.replace(/^[🔄🌐] /u, '');
        document.title = (st.active ? '🔄 ' : '🌐 ') + document.title.replace(/^[🔄🌐] /u, '');
        btn.setAttribute('aria-pressed', st.active ? 'true' : 'false');
        btn.disabled = st.forcedOff;
    }
    fetch(API, { credentials: 'include' }).then(function(res){ return res.ok ? res.json() : null; }).then(function(st){
        if(!st) return;
        document.getElementById('stage-redirect-section').hidden = false;
        paint(st);
        btn.addEventListener('click', function(){
            fetch(API, {
                method: 'POST', credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ enabled: !state.active })
            }).then(function(res){ return res.ok ? res.json() : null; })
                .then(function(next){ if(next) paint(next); }).catch(function(){});
        });
    }).catch(function(){});
})();
