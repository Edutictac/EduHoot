// Maqueta del Generador con IA (NT26). Script externo: la CSP no permite scripts en línea.
(function(){
    var PROMPT = 'Actúa como docente de 1º ESO. Crea 10 preguntas de Geografía sobre las capitales de Europa, tipo test con 4 opciones,\nen CSV con las columnas: pregunta;opcion1;opcion2;opcion3;opcion4;correcta;tiempo.\nDevuelve solo el CSV.';
    var CSV = 'pregunta;opcion1;opcion2;opcion3;opcion4;correcta;tiempo\n¿Capital de Francia?;Lyon;París;Niza;Lille;2;20\n¿Capital de Italia?;Roma;Milán;Turín;Nápoles;1;20';

    // Ancho de los recuadros
    var buttons = document.querySelectorAll('.bar button');
    var stages = document.querySelectorAll('[data-stage]');
    buttons.forEach(function(btn){
        btn.addEventListener('click', function(){
            var w = btn.getAttribute('data-w');
            buttons.forEach(function(b){ b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
            stages.forEach(function(st){ st.style.width = w + 'px'; });
        });
    });

    // Fichas de tipos de pregunta
    document.querySelectorAll('[data-chips] .chip-t').forEach(function(c){
        c.addEventListener('click', function(){ c.setAttribute('aria-pressed', c.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); });
    });

    function preview(box){
        box.hidden = false;
        box.innerHTML = '<div class="q">¿Capital de Francia? <span class="ok">✓ París</span></div><div class="q">¿Capital de Italia? <span class="ok">✓ Roma</span></div>';
    }

    // B · asistente
    var step = 1;
    var wiz = document.getElementById('wiz');
    function showStep(){
        wiz.querySelectorAll('.step').forEach(function(s){ s.classList.toggle('is-on', Number(s.getAttribute('data-step')) === step); });
        wiz.querySelectorAll('.steps li').forEach(function(li){
            var n = Number(li.getAttribute('data-s'));
            if(n === step) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
            li.classList.toggle('done', n < step);
        });
        document.getElementById('wBack').style.visibility = step === 1 ? 'hidden' : 'visible';
        document.getElementById('wNext').style.display = step === 3 ? 'none' : '';
        if(step === 2) document.getElementById('wPrompt').textContent = PROMPT;
    }
    document.getElementById('wNext').addEventListener('click', function(){
        if(step === 1){
            var name = document.getElementById('wName'), lvl = document.getElementById('wLevel');
            if(!name.value.trim() || !lvl.value.trim()){ (name.value.trim() ? lvl : name).focus(); return; }
        }
        step = Math.min(3, step + 1);
        showStep();
    });
    document.getElementById('wBack').addEventListener('click', function(){ step = Math.max(1, step - 1); showStep(); });
    document.getElementById('wCopy').addEventListener('click', function(){ document.getElementById('wCopied').textContent = '✓ Prompt copiado'; });
    document.getElementById('wPrev').addEventListener('click', function(){
        var ta = document.getElementById('wCsv');
        if(!ta.value.trim()) ta.value = CSV;
        preview(document.getElementById('wPreview'));
    });
    document.getElementById('wUpload').addEventListener('click', function(){ document.getElementById('wStatus').textContent = '✓ Quiz subido (simulado).'; });
    showStep();

    // C · dos columnas
    var two = document.getElementById('two');
    two.querySelectorAll('.tabs button').forEach(function(b){
        b.addEventListener('click', function(){
            two.querySelectorAll('.tabs button').forEach(function(x){ x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
            two.querySelectorAll('[data-pane]').forEach(function(p){ p.classList.toggle('is-on', p.getAttribute('data-pane') === b.getAttribute('data-tab')); });
        });
    });
    two.querySelector('[data-pane="res"]').classList.remove('is-on');
    document.getElementById('cGen').addEventListener('click', function(){
        document.getElementById('cPrompt').textContent = PROMPT;
        var res = two.querySelector('.tabs button[data-tab="res"]');
        if(getComputedStyle(two.querySelector('.tabs')).display !== 'none') res.click();
    });
    document.getElementById('cCopy').addEventListener('click', function(){ document.getElementById('cStatus').textContent = '✓ Prompt copiado'; });
    document.getElementById('cPrev').addEventListener('click', function(){
        var ta = document.getElementById('cCsv');
        if(!ta.value.trim()) ta.value = CSV;
        preview(document.getElementById('cPreview'));
    });
    document.getElementById('cUpload').addEventListener('click', function(){ document.getElementById('cStatus').textContent = '✓ Quiz subido (simulado).'; });
})();
