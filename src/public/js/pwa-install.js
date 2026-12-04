(function(){
    var installBtn = document.getElementById('installApp');
    var deferredPrompt = null;

    function hideInstall(){
        if(installBtn){
            installBtn.hidden = true;
        }
    }

    function isInstalled(){
        return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    }

    function isChromiumBrowser(){
        var ua = navigator.userAgent || '';
        var isEdge = ua.includes('Edg/');
        var isChrome = ua.includes('Chrome/') || ua.includes('CriOS/');
        var isOpera = ua.includes('OPR/');
        var isBrave = ua.includes('Brave/');
        return (isChrome || isEdge || isOpera || isBrave) && !ua.includes('Firefox/');
    }

    // Pistas para cuando el navegador no ofrece el aviso de instalación (Firefox, Safari, iOS) o se descartó antes.
    var HINTS = {
        es: { ios: 'En Safari: pulsa Compartir y elige «Añadir a la pantalla de inicio».', other: 'Abre el menú del navegador y elige «Instalar app» o «Añadir a la pantalla de inicio».' },
        ca: { ios: 'A Safari: prem Compartir i tria «Afegeix a la pantalla d\'inici».', other: 'Obri el menú del navegador i tria «Instal·la l\'app» o «Afegeix a la pantalla d\'inici».' },
        va: { ios: 'A Safari: prem Compartir i tria «Afegix a la pantalla d\'inici».', other: 'Obri el menú del navegador i tria «Instal·la l\'app» o «Afegix a la pantalla d\'inici».' },
        en: { ios: 'In Safari: tap Share and choose “Add to Home Screen”.', other: 'Open the browser menu and choose “Install app” or “Add to Home Screen”.' },
        fr: { ios: 'Dans Safari : touchez Partager puis « Sur l\'écran d\'accueil ».', other: 'Ouvrez le menu du navigateur et choisissez « Installer l\'app » ou « Ajouter à l\'écran d\'accueil ».' },
        de: { ios: 'In Safari: Teilen antippen und „Zum Home-Bildschirm“ wählen.', other: 'Browsermenü öffnen und „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen.' },
        it: { ios: 'In Safari: tocca Condividi e scegli «Aggiungi alla schermata Home».', other: 'Apri il menu del browser e scegli «Installa app» o «Aggiungi alla schermata Home».' },
        pt: { ios: 'No Safari: toque em Partilhar e escolha «Adicionar ao ecrã principal».', other: 'Abra o menu do navegador e escolha «Instalar app» ou «Adicionar ao ecrã principal».' },
        bg: { ios: 'В Safari: натисни Споделяне и избери «Добавяне към началния екран».', other: 'Отвори менюто на браузъра и избери «Инсталиране на приложението» или «Добавяне към началния екран».' },
        ar: { ios: 'في Safari: اضغط مشاركة ثم «إضافة إلى الشاشة الرئيسية».', other: 'افتح قائمة المتصفح واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».' }
    };

    function isIos(){
        var ua = navigator.userAgent || '';
        return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
    }

    function hintText(){
        var lang = String(document.documentElement.getAttribute('lang') || navigator.language || 'es').toLowerCase().slice(0, 2);
        var set = HINTS[lang] || HINTS.en;
        return isIos() ? set.ios : set.other;
    }

    function showHint(){
        if(!installBtn) return;
        var hint = document.getElementById('installHint');
        if(!hint){
            hint = document.createElement('p');
            hint.id = 'installHint';
            hint.className = 'install-hint';
            hint.setAttribute('role', 'status');
            installBtn.insertAdjacentElement('afterend', hint);
        }
        hint.textContent = hintText();
    }

    // «Instalar app» se ve siempre, salvo si la app ya está instalada.
    function maybeShowInstall(){
        if(!installBtn) return;
        if(isInstalled()) return hideInstall();
        installBtn.hidden = false;
    }

    window.addEventListener('beforeinstallprompt', function(e){
        e.preventDefault();
        if(!isChromiumBrowser()) return;
        deferredPrompt = e;
        maybeShowInstall();
    });

    window.addEventListener('appinstalled', function(){
        deferredPrompt = null;
        hideInstall();
    });

    if(installBtn){
        maybeShowInstall();
        installBtn.addEventListener('click', function(){
            // Sin aviso del navegador: se explican los pasos para instalarla a mano.
            if(!deferredPrompt) return showHint();
            installBtn.disabled = true;
            deferredPrompt.prompt();
            deferredPrompt.userChoice.then(function(choiceResult){
                if(choiceResult.outcome === 'accepted') hideInstall();
            }).finally(function(){
                deferredPrompt = null;
                installBtn.disabled = false;
            });
        });
    }

    if('serviceWorker' in navigator){
        window.addEventListener('load', function(){
            navigator.serviceWorker.register('/sw.js').then(function(reg){
                if(reg && typeof reg.update === 'function'){
                    reg.update();
                }
            }).catch(function(err){
                console.warn('SW registration failed', err);
            });
        });
    }
})();
