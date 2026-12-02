// Portada: sección «Difunde EduHoot». Muestra los últimos carteles (/api/promo/latest)
// y copia el enlace de /promo/ al portapapeles. Los textos los pone promo.js (data-i18n).
(function(){
    var posters = document.getElementById('share-posters');
    var copyBtn = document.getElementById('share-copy');
    var note = document.getElementById('share-copied');
    if(!posters || !copyBtn || !note) return;

    fetch('/api/promo/latest').then(function(r){ return r.ok ? r.json() : []; }).then(function(list){
        if(!Array.isArray(list) || !list.length) return;
        list.forEach(function(src){
            var img = document.createElement('img');
            img.src = src; img.alt = ''; img.loading = 'lazy';
            posters.appendChild(img);
        });
        posters.hidden = false;
    }).catch(function(){});

    function fallbackCopy(text){
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var ok = false;
        try{ ok = document.execCommand('copy'); }catch(e){}
        document.body.removeChild(ta);
        return ok;
    }
    var timer = null;
    copyBtn.addEventListener('click', function(){
        var url = window.location.origin + '/promo/';
        var done = function(){
            note.hidden = false;
            clearTimeout(timer);
            timer = setTimeout(function(){ note.hidden = true; }, 3000);
        };
        if(navigator.clipboard && navigator.clipboard.writeText){
            navigator.clipboard.writeText(url).then(done, function(){ if(fallbackCopy(url)) done(); });
        }else if(fallbackCopy(url)){
            done();
        }
    });
})();
