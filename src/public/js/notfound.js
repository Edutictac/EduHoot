// Página 404: textos en es / va / ca / en (el resto de idiomas cae al inglés) y una broma al azar.
(function(){
    var TEXTS = {
        es: {
            eyebrow: 'Error 404', title: 'Esta pregunta no tiene respuesta correcta',
            sub: 'La página que buscas no existe. Elige una opción antes de que se acabe el tiempo.',
            a1: 'Volver al inicio', a2: 'Entrar con un PIN', a3: 'Jugar yo solo', a4: 'Esperar a que aparezca',
            wait: '⏱️ ¡Tiempo agotado! 0 puntos. Las páginas no aparecen solas, pero la racha sigue viva.',
            jokes: ['Esta página se ha ido al recreo y no ha vuelto.', 'Pista: la respuesta correcta era «A».', 'Tranquilo, aquí nadie pierde puntos.', 'Hemos buscado debajo del pupitre y nada.', 'Incluso el profe se ha equivocado de enlace alguna vez.']
        },
        va: {
            eyebrow: 'Error 404', title: 'Esta pregunta no té resposta correcta',
            sub: 'La pàgina que busques no existeix. Tria una opció abans que s\'acabe el temps.',
            a1: 'Tornar a l\'inici', a2: 'Entrar amb un PIN', a3: 'Jugar jo sol', a4: 'Esperar que aparega',
            wait: '⏱️ Temps esgotat! 0 punts. Les pàgines no apareixen soles, però la ratxa continua viva.',
            jokes: ['Esta pàgina se n\'ha anat al pati i no ha tornat.', 'Pista: la resposta correcta era «A».', 'Tranquil·la, ací ningú perd punts.', 'Hem mirat davall del pupitre i res.', 'Fins i tot el professorat s\'ha equivocat d\'enllaç alguna vegada.']
        },
        en: {
            eyebrow: 'Error 404', title: 'This question has no correct answer',
            sub: 'The page you are looking for does not exist. Pick an option before time runs out.',
            a1: 'Back to home', a2: 'Join with a PIN', a3: 'Play on my own', a4: 'Wait for it to show up',
            wait: '⏱️ Time\'s up! 0 points. Pages do not show up on their own, but your streak is safe.',
            jokes: ['This page went out for break and never came back.', 'Hint: the correct answer was “A”.', 'Relax, nobody loses points here.', 'We looked under the desk and found nothing.', 'Even teachers click the wrong link sometimes.']
        }
    };
    // Català (Catalunya): propi, no el valencià (accentuació i formes verbals pròpies).
    TEXTS.ca = {
        eyebrow: 'Error 404', title: 'Aquesta pregunta no té resposta correcta',
        sub: 'La pàgina que cerques no existeix. Tria una opció abans que s\'acabi el temps.',
        a1: 'Tornar a l\'inici', a2: 'Entrar amb un PIN', a3: 'Jugar jo sol', a4: 'Esperar que aparegui',
        wait: '⏱️ Temps esgotat! 0 punts. Les pàgines no apareixen soles, però la ratxa continua viva.',
        jokes: ['Aquesta pàgina se n\'ha anat al pati i no ha tornat.', 'Pista: la resposta correcta era «A».', 'Tranquil·la, aquí ningú perd punts.', 'Hem mirat sota el pupitre i res.', 'Fins i tot el professorat s\'ha equivocat d\'enllaç alguna vegada.']
    };
    var lang = EduhootLang.init({ preferKey: 'lang', fallback: 'en' });
    var dict = TEXTS[lang] || TEXTS.en;
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach(function(el){
        var v = dict[el.getAttribute('data-i18n')];
        if(v) el.textContent = v;
    });
    var joke = document.getElementById('nf-joke');
    joke.textContent = dict.jokes[Math.floor(Math.random() * dict.jokes.length)];
    var result = document.getElementById('nf-result');
    document.getElementById('nf-wait').addEventListener('click', function(){
        result.textContent = dict.wait;
        result.hidden = false;
    });
    document.title = '404 · EduHoot';

    // Selector de idioma: se guarda la elección y se recarga la página.
    EduhootLang.render();
    var box = document.getElementById('nf-lang');
    function setLang(code){ if(code){ EduhootLang.persist(code); window.location.reload(); } }
    box.addEventListener('click', function(ev){
        var b = ev.target.closest && ev.target.closest('button[data-lang]');
        if(b) setLang(b.getAttribute('data-lang'));
    });
    box.addEventListener('change', function(ev){ if(ev.target.tagName === 'SELECT') setLang(ev.target.value); });
    Array.prototype.forEach.call(box.querySelectorAll('button[data-lang]'), function(b){
        b.classList.toggle('active', b.getAttribute('data-lang') === lang);
    });
})();
