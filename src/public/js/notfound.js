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
    TEXTS.fr = {
        eyebrow: 'Erreur 404', title: 'Cette question n\'a pas de bonne réponse',
        sub: 'La page que vous cherchez n\'existe pas. Choisissez une option avant la fin du temps.',
        a1: 'Retour à l\'accueil', a2: 'Rejoindre avec un PIN', a3: 'Jouer seul', a4: 'Attendre qu\'elle apparaisse',
        wait: '⏱️ Temps écoulé ! 0 point. Les pages n\'apparaissent pas toutes seules, mais votre série est sauve.',
        jokes: ['Cette page est partie en récré et n\'est jamais revenue.', 'Indice : la bonne réponse était « A ».', 'Détendez-vous, personne ne perd de points ici.', 'Nous avons cherché sous le bureau : rien.', 'Même les profs se trompent de lien parfois.']
    };
    TEXTS.de = {
        eyebrow: 'Fehler 404', title: 'Diese Frage hat keine richtige Antwort',
        sub: 'Die gesuchte Seite existiert nicht. Wähle eine Option, bevor die Zeit abläuft.',
        a1: 'Zur Startseite', a2: 'Mit PIN beitreten', a3: 'Allein spielen', a4: 'Warten, bis sie auftaucht',
        wait: '⏱️ Zeit abgelaufen! 0 Punkte. Seiten tauchen nicht von selbst auf, aber deine Serie bleibt.',
        jokes: ['Diese Seite ist in die Pause gegangen und nie zurückgekehrt.', 'Tipp: Die richtige Antwort war „A“.', 'Keine Sorge, hier verliert niemand Punkte.', 'Wir haben unter dem Pult nachgesehen: nichts.', 'Sogar Lehrkräfte klicken manchmal den falschen Link.']
    };
    TEXTS.it = {
        eyebrow: 'Errore 404', title: 'Questa domanda non ha risposta corretta',
        sub: 'La pagina che cerchi non esiste. Scegli un\'opzione prima che scada il tempo.',
        a1: 'Torna alla home', a2: 'Entra con un PIN', a3: 'Gioca da solo', a4: 'Aspetta che compaia',
        wait: '⏱️ Tempo scaduto! 0 punti. Le pagine non compaiono da sole, ma la tua serie è salva.',
        jokes: ['Questa pagina è uscita per la ricreazione e non è più tornata.', 'Indizio: la risposta corretta era «A».', 'Tranquillo, qui nessuno perde punti.', 'Abbiamo guardato sotto il banco: niente.', 'Anche i docenti sbagliano link, a volte.']
    };
    TEXTS.pt = {
        eyebrow: 'Erro 404', title: 'Esta pergunta não tem resposta certa',
        sub: 'A página que procura não existe. Escolha uma opção antes que o tempo acabe.',
        a1: 'Voltar ao início', a2: 'Entrar com um PIN', a3: 'Jogar sozinho', a4: 'Esperar que apareça',
        wait: '⏱️ Tempo esgotado! 0 pontos. As páginas não aparecem sozinhas, mas a sua sequência está segura.',
        jokes: ['Esta página foi para o recreio e não voltou.', 'Pista: a resposta certa era «A».', 'Calma, aqui ninguém perde pontos.', 'Procurámos debaixo da carteira: nada.', 'Até os professores se enganam no link às vezes.']
    };
    TEXTS.bg = {
        eyebrow: 'Грешка 404', title: 'Този въпрос няма верен отговор',
        sub: 'Страницата, която търсите, не съществува. Изберете опция, преди да изтече времето.',
        a1: 'Към началото', a2: 'Вход с PIN', a3: 'Играй сам', a4: 'Изчакай да се появи',
        wait: '⏱️ Времето изтече! 0 точки. Страниците не се появяват сами, но серията ви е запазена.',
        jokes: ['Тази страница излезе на почивка и не се върна.', 'Подсказка: верният отговор беше „А“.', 'Спокойно, тук никой не губи точки.', 'Погледнахме под чина: нищо.', 'Дори учителите понякога бъркат връзката.']
    };
    TEXTS.ar = {
        eyebrow: 'خطأ 404', title: 'هذا السؤال ليس له إجابة صحيحة',
        sub: 'الصفحة التي تبحث عنها غير موجودة. اختر خيارًا قبل انتهاء الوقت.',
        a1: 'العودة إلى الرئيسية', a2: 'الدخول برمز PIN', a3: 'اللعب منفردًا', a4: 'انتظر ظهورها',
        wait: '⏱️ انتهى الوقت! 0 نقطة. الصفحات لا تظهر من تلقاء نفسها، لكن سلسلتك بأمان.',
        jokes: ['ذهبت هذه الصفحة إلى الاستراحة ولم تعد.', 'تلميح: الإجابة الصحيحة كانت «أ».', 'اطمئن، لا أحد يخسر نقاطًا هنا.', 'بحثنا تحت المقعد ولم نجد شيئًا.', 'حتى المعلمون يخطئون في الرابط أحيانًا.']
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
    if(window.EduhootTitle) window.EduhootTitle.setBase('404 · EduHoot'); else document.title = '404 · EduHoot';

    // Selector de idioma: se guarda la elección y se recarga la página.
    EduhootLang.render();
    var box = document.getElementById('nf-lang');
    function setLang(code){ if(code){ EduhootLang.persist(code); window.location.reload(); } }
    box.addEventListener('click', function(ev){
        var b = ev.target.closest && ev.target.closest('button[data-lang]');
        if(b) setLang(b.getAttribute('data-lang'));
    });
    box.addEventListener('change', function(ev){ if(ev.target.tagName === 'SELECT') setLang(ev.target.value); });
    EduhootLang.syncMore(lang);
    Array.prototype.forEach.call(box.querySelectorAll('button[data-lang]'), function(b){
        var on = b.getAttribute('data-lang') === lang;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
})();
