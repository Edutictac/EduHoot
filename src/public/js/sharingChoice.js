// Com es compartixen els qüestionaris nous (issue #39, prova de concepte).
// La primera vegada que algú amb sessió crea un qüestionari, un modal li explica la tria per defecte (públic i amb
// còpia permesa), per què es recomana (compartir el coneixement) i les altres opcions. La tria es guarda en el seu
// perfil (`preferences.newQuizSharing`) i s'aplica als qüestionaris que cree després; es pot canviar des de
// «Preferències» o en cada qüestionari.
//   EduhootSharing.ensure()       → Promise<{ visibility, allowClone }>: la tria guardada; si no n'hi ha, obri el modal.
//   EduhootSharing.open(current?) → Promise<{ visibility, allowClone } | null>: obri el modal per a canviar-la.
//   EduhootSharing.load()         → Promise<{ visibility, allowClone } | null>: la tria guardada (null si no n'hi ha).
// Sense sessió no es pregunta res: el qüestionari es queda privat (un qüestionari públic anònim no es pot editar).
(function(root){
    'use strict';

    var DEFAULT = { visibility: 'public', allowClone: true };
    var PRIVATE = { visibility: 'private', allowClone: false };
    var VISIBILITIES = ['public', 'unlisted', 'private'];

    var TEXT = {
        es: {
            notice: 'Tus cuestionarios nuevos se crean: {s}.', change: 'Cambiar', prefTitle: 'Compartir los cuestionarios nuevos',
            title: 'Cómo compartir tus cuestionarios',
            intro: 'Por defecto, tus cuestionarios nuevos serán públicos y otros docentes podrán hacer una copia.',
            why: 'Te lo recomendamos: compartir lo que preparas ayuda a otros docentes, que pueden usarlo y adaptarlo a su aula, y hace crecer la biblioteca de todos. Si lo prefieres, elige otra opción:',
            visLegend: '¿Quién puede ver tus cuestionarios?',
            public: 'Público en la biblioteca', publicHint: 'Aparece en la biblioteca, en Solo y en Multijugador. Cualquiera puede jugarlo.',
            recommended: 'recomendado',
            unlisted: 'Por enlace/ID', unlistedHint: 'No aparece en la biblioteca. Solo quien tenga el enlace o el ID puede jugarlo.',
            private: 'Solo yo (privado)', privateHint: 'Solo tú puedes verlo y lanzar partidas.',
            clone: 'Permitir que otros hagan una copia', cloneHint: 'Pueden duplicarlo en su biblioteca para adaptarlo. Tu cuestionario no cambia.',
            cloneOff: 'Un cuestionario privado no se puede copiar.',
            saved: 'Se guarda en tu perfil y se aplica a los próximos cuestionarios que crees. Puedes cambiarlo cuando quieras en «Preferencias» y, en cada cuestionario, en sus datos.',
            ok: 'Guardar mi elección', cancel: 'Cancelar',
            summaryPublic: 'Públicos', summaryUnlisted: 'Por enlace/ID', summaryPrivate: 'Privados',
            summaryClone: 'con copia permitida', summaryNoClone: 'sin copia',
            notSet: 'Sin elegir (se preguntará al crear el primer cuestionario)',
            saveError: 'No se ha podido guardar la elección. Se usará solo para este cuestionario.'
        },
        en: {
            notice: 'Your new quizzes are created as: {s}.', change: 'Change', prefTitle: 'Sharing new quizzes',
            title: 'How to share your quizzes',
            intro: 'By default, your new quizzes will be public and other teachers will be able to make a copy.',
            why: 'We recommend it: sharing what you prepare helps other teachers, who can use it and adapt it to their class, and makes everyone\'s library grow. If you prefer, choose another option:',
            visLegend: 'Who can see your quizzes?',
            public: 'Public in the library', publicHint: 'It appears in the library, in Solo and in Multiplayer. Anyone can play it.',
            recommended: 'recommended',
            unlisted: 'By link/ID', unlistedHint: 'It does not appear in the library. Only people with the link or the ID can play it.',
            private: 'Only me (private)', privateHint: 'Only you can see it and start games.',
            clone: 'Allow others to make a copy', cloneHint: 'They can duplicate it in their library to adapt it. Your quiz does not change.',
            cloneOff: 'A private quiz cannot be copied.',
            saved: 'It is saved in your profile and applied to the next quizzes you create. You can change it at any time in “Settings” and, for each quiz, in its details.',
            ok: 'Save my choice', cancel: 'Cancel',
            summaryPublic: 'Public', summaryUnlisted: 'By link/ID', summaryPrivate: 'Private',
            summaryClone: 'copying allowed', summaryNoClone: 'no copying',
            notSet: 'Not chosen yet (you will be asked when you create your first quiz)',
            saveError: 'The choice could not be saved. It will only be used for this quiz.'
        },
        ca: {
            notice: 'Els teus qüestionaris nous es creen: {s}.', change: 'Canviar', prefTitle: 'Compartir els qüestionaris nous',
            title: 'Com compartir els teus qüestionaris',
            intro: 'Per defecte, els teus qüestionaris nous seran públics i altres docents en podran fer una còpia.',
            why: 'T\'ho recomanem: compartir el que prepares ajuda altres docents, que el poden fer servir i adaptar a la seva aula, i fa créixer la biblioteca de tothom. Si ho prefereixes, tria una altra opció:',
            visLegend: 'Qui pot veure els teus qüestionaris?',
            public: 'Públic a la biblioteca', publicHint: 'Apareix a la biblioteca, a Solo i a Multijugador. Qualsevol hi pot jugar.',
            recommended: 'recomanat',
            unlisted: 'Per enllaç/ID', unlistedHint: 'No apareix a la biblioteca. Només qui tingui l\'enllaç o l\'ID hi pot jugar.',
            private: 'Només jo (privat)', privateHint: 'Només tu el pots veure i llançar-hi partides.',
            clone: 'Permetre que altres en facin una còpia', cloneHint: 'El poden duplicar a la seva biblioteca per adaptar-lo. El teu qüestionari no canvia.',
            cloneOff: 'Un qüestionari privat no es pot copiar.',
            saved: 'Es desa al teu perfil i s\'aplica als propers qüestionaris que creïs. Pots canviar-ho quan vulguis a «Preferències» i, en cada qüestionari, a les seves dades.',
            ok: 'Desar la meva tria', cancel: 'Cancel·lar',
            summaryPublic: 'Públics', summaryUnlisted: 'Per enllaç/ID', summaryPrivate: 'Privats',
            summaryClone: 'amb còpia permesa', summaryNoClone: 'sense còpia',
            notSet: 'Sense triar (es preguntarà en crear el primer qüestionari)',
            saveError: 'No s\'ha pogut desar la tria. Només s\'usarà per a aquest qüestionari.'
        },
        va: {
            notice: 'Els teus qüestionaris nous es creen: {s}.', change: 'Canviar', prefTitle: 'Compartir els qüestionaris nous',
            title: 'Com compartir els teus qüestionaris',
            intro: 'Per defecte, els teus qüestionaris nous seran públics i altres docents en podran fer una còpia.',
            why: 'T\'ho recomanem: compartir el que prepares ajuda altres docents, que el poden usar i adaptar a la seua aula, i fa créixer la biblioteca de tots. Si ho preferixes, tria una altra opció:',
            visLegend: 'Qui pot vore els teus qüestionaris?',
            public: 'Públic en la biblioteca', publicHint: 'Apareix en la biblioteca, en Solo i en Multijugador. Qualsevol hi pot jugar.',
            recommended: 'recomanat',
            unlisted: 'Per enllaç/ID', unlistedHint: 'No apareix en la biblioteca. Només qui tinga l\'enllaç o l\'ID hi pot jugar.',
            private: 'Només jo (privat)', privateHint: 'Només tu el pots vore i llançar-hi partides.',
            clone: 'Permetre que altres en facen una còpia', cloneHint: 'El poden duplicar en la seua biblioteca per a adaptar-lo. El teu qüestionari no canvia.',
            cloneOff: 'Un qüestionari privat no es pot copiar.',
            saved: 'Es guarda en el teu perfil i s\'aplica als pròxims qüestionaris que crees. Pots canviar-ho quan vulgues en «Preferències» i, en cada qüestionari, en les seues dades.',
            ok: 'Guardar la meua tria', cancel: 'Cancel·lar',
            summaryPublic: 'Públics', summaryUnlisted: 'Per enllaç/ID', summaryPrivate: 'Privats',
            summaryClone: 'amb còpia permesa', summaryNoClone: 'sense còpia',
            notSet: 'Sense triar (es preguntarà en crear el primer qüestionari)',
            saveError: 'No s\'ha pogut guardar la tria. Només s\'usarà per a este qüestionari.'
        }
    };

    function langOf(){
        var l = '';
        try{ l = (root.EduhootLang && root.EduhootLang.current && root.EduhootLang.current()) || ''; }catch(e){}
        if(!l && typeof root.lang === 'string') l = root.lang;
        if(!l) l = (root.document && root.document.documentElement.lang) || 'es';
        return String(l).toLowerCase().slice(0, 2);
    }
    function t(key){
        var l = langOf();
        var chain = l === 'va' ? ['va', 'ca', 'es'] : [l, 'en', 'es'];
        for(var i = 0; i < chain.length; i++){ var d = TEXT[chain[i]]; if(d && d[key]) return d[key]; }
        return key;
    }

    function clean(choice){
        if(!choice || VISIBILITIES.indexOf(choice.visibility) === -1) return null;
        return { visibility: choice.visibility, allowClone: choice.visibility !== 'private' && !!choice.allowClone };
    }

    var cache; // undefined = sense llegir; null = sense tria guardada
    var loggedIn = null;

    function load(){
        if(cache !== undefined) return Promise.resolve(cache);
        return fetch('/api/auth/preferences', { credentials: 'include' })
            .then(function(res){
                loggedIn = res.ok;
                if(!res.ok) return null;
                return res.json().then(function(body){ return clean(body && body.newQuizSharing); });
            })
            .catch(function(){ return null; })
            .then(function(choice){ cache = choice; return choice; });
    }

    function save(choice){
        return fetch('/api/auth/preferences', {
            method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ newQuizSharing: choice })
        }).then(function(res){
            if(!res.ok) throw new Error('save');
            cache = choice;
            return choice;
        });
    }

    function summary(choice){
        var c = clean(choice);
        if(!c) return t('notSet');
        var vis = { public: t('summaryPublic'), unlisted: t('summaryUnlisted'), private: t('summaryPrivate') }[c.visibility];
        return c.visibility === 'private' ? vis : vis + ', ' + (c.allowClone ? t('summaryClone') : t('summaryNoClone'));
    }

    var open_ = null; // un sol modal alhora

    function el(tag, cls, text){
        var n = root.document.createElement(tag);
        if(cls) n.className = cls;
        if(text !== undefined) n.textContent = text;
        return n;
    }

    // Modal: { cancellable } decidix si es pot tancar sense triar (només en canviar-la des de Preferències).
    function showModal(current, options){
        if(open_) return open_;
        options = options || {};
        var start = clean(current) || DEFAULT;
        open_ = new Promise(function(resolve){
            var doc = root.document;
            var before = doc.activeElement;
            var overlay = el('div', 'eh-dialog sharing-choice');
            overlay.id = 'sharing-choice';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            overlay.setAttribute('aria-labelledby', 'sharing-choice-title');
            var backdrop = el('div', 'eh-dialog__backdrop');
            var panel = el('div', 'eh-dialog__panel sharing-choice__panel');
            var h = el('h3', 'eh-dialog__title', t('title')); h.id = 'sharing-choice-title';
            panel.appendChild(h);
            panel.appendChild(el('p', 'eh-dialog__message sharing-choice__intro', t('intro')));
            panel.appendChild(el('p', 'eh-dialog__message', t('why')));

            var fs = el('fieldset', 'sharing-choice__options');
            fs.appendChild(el('legend', 'sharing-choice__legend', t('visLegend')));
            var radios = {};
            VISIBILITIES.forEach(function(v){
                var label = el('label', 'sharing-choice__option');
                var input = el('input'); input.type = 'radio'; input.name = 'sharing-visibility'; input.value = v;
                input.id = 'sharing-vis-' + v;
                input.checked = start.visibility === v;
                radios[v] = input;
                var body = el('span', 'sharing-choice__text');
                var name = el('strong', '', t(v));
                if(v === 'public'){ var rec = el('span', 'sharing-choice__badge', t('recommended')); name.appendChild(doc.createTextNode(' ')); name.appendChild(rec); }
                body.appendChild(name);
                body.appendChild(el('span', 'sharing-choice__hint', t(v + 'Hint')));
                label.appendChild(input); label.appendChild(body);
                fs.appendChild(label);
            });
            panel.appendChild(fs);

            var cloneLabel = el('label', 'sharing-choice__option sharing-choice__clone');
            var clone = el('input'); clone.type = 'checkbox'; clone.id = 'sharing-clone'; clone.checked = start.allowClone;
            var cloneBody = el('span', 'sharing-choice__text');
            cloneBody.appendChild(el('strong', '', t('clone')));
            var cloneHint = el('span', 'sharing-choice__hint', t('cloneHint'));
            cloneBody.appendChild(cloneHint);
            cloneLabel.appendChild(clone); cloneLabel.appendChild(cloneBody);
            panel.appendChild(cloneLabel);
            function syncClone(){
                var isPrivate = radios.private.checked;
                clone.disabled = isPrivate;
                if(isPrivate) clone.checked = false;
                cloneLabel.classList.toggle('is-disabled', isPrivate);
                cloneHint.textContent = isPrivate ? t('cloneOff') : t('cloneHint');
            }
            VISIBILITIES.forEach(function(v){ radios[v].addEventListener('change', syncClone); });
            syncClone();

            panel.appendChild(el('p', 'sharing-choice__note', t('saved')));
            var status = el('p', 'sharing-choice__status'); status.setAttribute('role', 'status');
            panel.appendChild(status);

            var actions = el('div', 'eh-dialog__actions');
            var cancelBtn = null;
            if(options.cancellable){
                cancelBtn = el('button', 'btn btn-ghost', t('cancel')); cancelBtn.type = 'button'; cancelBtn.id = 'sharing-cancel';
                actions.appendChild(cancelBtn);
            }
            var ok = el('button', 'btn btn-primary', t('ok')); ok.type = 'button'; ok.id = 'sharing-ok';
            actions.appendChild(ok);
            panel.appendChild(actions);
            overlay.appendChild(backdrop); overlay.appendChild(panel);
            doc.body.appendChild(overlay);

            function finish(value){
                overlay.remove();
                doc.removeEventListener('keydown', onKey, true);
                open_ = null;
                try{ if(before && before.focus) before.focus(); }catch(e){}
                resolve(value);
            }
            function onKey(ev){
                if(ev.key === 'Escape'){ ev.preventDefault(); if(options.cancellable) finish(null); }
                if(ev.key === 'Tab'){
                    var items = Array.prototype.filter.call(panel.querySelectorAll('input, button'), function(n){ return !n.disabled; });
                    var first = items[0], last = items[items.length - 1];
                    if(ev.shiftKey && doc.activeElement === first){ ev.preventDefault(); last.focus(); }
                    else if(!ev.shiftKey && doc.activeElement === last){ ev.preventDefault(); first.focus(); }
                }
            }
            doc.addEventListener('keydown', onKey, true);
            if(cancelBtn) cancelBtn.addEventListener('click', function(){ finish(null); });
            if(options.cancellable) backdrop.addEventListener('click', function(){ finish(null); });
            ok.addEventListener('click', function(){
                var vis = VISIBILITIES.filter(function(v){ return radios[v].checked; })[0] || 'public';
                var choice = clean({ visibility: vis, allowClone: clone.checked });
                ok.disabled = true;
                save(choice).then(function(){ finish(choice); }).catch(function(){
                    // No s'ha pogut guardar: s'usa per a este qüestionari i es tornarà a preguntar la pròxima vegada.
                    status.textContent = t('saveError');
                    root.setTimeout(function(){ finish(choice); }, 1500);
                });
            });
            radios[start.visibility].focus();
        });
        return open_;
    }

    function ensure(){
        return load().then(function(choice){
            if(!loggedIn) return PRIVATE;
            if(choice) return choice;
            return showModal(DEFAULT, { cancellable: false });
        });
    }

    function open(current){
        return load().then(function(choice){ return showModal(current || choice || DEFAULT, { cancellable: true }); });
    }

    function notice(choice){ return t('notice').replace('{s}', summary(choice)); }

    root.EduhootSharing = { ensure: ensure, open: open, load: load, summary: summary, notice: notice, DEFAULT: DEFAULT, t: t,
        _reset: function(){ cache = undefined; loggedIn = null; } };
})(typeof window !== 'undefined' ? window : globalThis);
