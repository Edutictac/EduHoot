// Diàlegs modals amb l'estil del projecte, en lloc d'alert() i confirm() (W31).
//   EduhootDialog.alert(missatge, { title, items, okLabel })        → Promise (es resol en tancar)
//   EduhootDialog.confirm(missatge, { title, okLabel, cancelLabel }) → Promise<boolean>
//   EduhootDialog.prompt(missatge, { title, value, maxLength, okLabel, cancelLabel }) → Promise<text|null> (null si es cancel·la)
// Accessible: role="dialog", focus atrapat, Esc tanca i el focus torna on estava. Els textos dels botons els posa
// la pàgina amb EduhootDialog.setLabels({ ok, cancel }). Els diàlegs es fan en cua, d'un en un.
(function(root){
    'use strict';

    var labels = { ok: 'OK', cancel: 'Cancel' };
    var queue = [];
    var busy = false;
    var uid = 0;

    function setLabels(next){
        if(next && next.ok) labels.ok = next.ok;
        if(next && next.cancel) labels.cancel = next.cancel;
    }

    function build(spec, done){
        uid += 1;
        var doc = root.document;
        var titleId = 'eh-dialog-title-' + uid;
        var overlay = doc.createElement('div');
        overlay.className = 'eh-dialog' + (spec.tone === 'error' ? ' eh-dialog--error' : '');
        overlay.setAttribute('role', spec.type === 'alert' ? 'alertdialog' : 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        if(spec.title) overlay.setAttribute('aria-labelledby', titleId);

        var backdrop = doc.createElement('div');
        backdrop.className = 'eh-dialog__backdrop';
        var panel = doc.createElement('div');
        panel.className = 'eh-dialog__panel';

        if(spec.title){
            var h = doc.createElement('h3');
            h.id = titleId;
            h.className = 'eh-dialog__title';
            h.textContent = spec.title;
            panel.appendChild(h);
        }
        if(spec.message){
            var p = doc.createElement('p');
            p.className = 'eh-dialog__message';
            p.textContent = spec.message;
            panel.appendChild(p);
        }
        if(spec.items && spec.items.length){
            var ul = doc.createElement(spec.ordered ? 'ol' : 'ul');
            ul.className = 'eh-dialog__items';
            spec.items.forEach(function(text){
                var li = doc.createElement('li');
                li.textContent = text;
                ul.appendChild(li);
            });
            panel.appendChild(ul);
        }

        // Casilla opcional («No volver a mostrar»): en un alert(), la promesa es resol amb si estava marcada.
        var chk = null;
        if(spec.checkbox){
            var lab = doc.createElement('label');
            lab.className = 'eh-dialog__check';
            chk = doc.createElement('input');
            chk.type = 'checkbox';
            lab.appendChild(chk);
            lab.appendChild(doc.createTextNode(' ' + spec.checkbox));
            panel.appendChild(lab);
        }
        // Camp de text (prompt): Intro accepta.
        var field = null;
        if(spec.type === 'prompt'){
            field = doc.createElement('input');
            field.type = 'text';
            field.className = 'eh-dialog__input';
            field.value = spec.value || '';
            if(spec.maxLength) field.maxLength = spec.maxLength;
            field.setAttribute('aria-label', spec.message || spec.title || '');
            panel.appendChild(field);
        }
        var actions = doc.createElement('div');
        actions.className = 'eh-dialog__actions';
        var cancel = null;
        if(spec.type === 'confirm' || spec.type === 'prompt'){
            cancel = doc.createElement('button');
            cancel.type = 'button';
            cancel.className = 'btn btn-ghost eh-dialog__cancel';
            cancel.textContent = spec.cancelLabel || labels.cancel;
            actions.appendChild(cancel);
        }
        var ok = doc.createElement('button');
        ok.type = 'button';
        ok.className = 'btn btn-primary eh-dialog__ok';
        ok.textContent = spec.okLabel || labels.ok;
        actions.appendChild(ok);
        panel.appendChild(actions);
        overlay.appendChild(backdrop);
        overlay.appendChild(panel);

        var previous = doc.activeElement;
        var closed = false;
        function close(value){
            if(closed) return;
            closed = true;
            doc.removeEventListener('keydown', onKey, true);
            overlay.remove();
            if(!doc.querySelector('.eh-dialog')) doc.body.classList.remove('modal-open');
            if(previous && previous.focus){ try{ previous.focus(); }catch(e){} }
            done(spec.type === 'prompt' ? (value ? field.value : null) : value, chk ? chk.checked : false);
        }
        function onKey(ev){
            if(ev.key === 'Escape'){
                ev.preventDefault();
                ev.stopPropagation();
                close(false);
                return;
            }
            if(ev.key === 'Enter' && field && doc.activeElement === field){
                ev.preventDefault();
                close(true);
                return;
            }
            if(ev.key === 'Tab'){
                var buttons = (field ? [field] : []).concat(chk ? [chk] : [], cancel ? [cancel, ok] : [ok]);
                var index = buttons.indexOf(doc.activeElement);
                ev.preventDefault();
                var next = ev.shiftKey ? (index <= 0 ? buttons.length - 1 : index - 1) : (index + 1) % buttons.length;
                buttons[next].focus();
            }
        }
        ok.addEventListener('click', function(){ close(true); });
        if(cancel) cancel.addEventListener('click', function(){ close(false); });
        if(spec.type === 'alert') backdrop.addEventListener('click', function(){ close(true); });
        doc.addEventListener('keydown', onKey, true);
        doc.body.appendChild(overlay);
        doc.body.classList.add('modal-open');
        if(field){ field.focus(); field.select(); } else ok.focus();
    }

    function next(){
        if(busy || !queue.length) return;
        var item = queue.shift();
        // Gancho per a proves i automatismes: si algú respon de manera síncrona, no es mostra el diàleg.
        var answered = false;
        var answer;
        try{
            root.dispatchEvent(new root.CustomEvent('eduhoot:dialog', { detail: {
                type: item.spec.type, title: item.spec.title || '', message: item.spec.message || '', items: item.spec.items || [],
                respond: function(value){ answered = true; answer = value; }
            } }));
        }catch(e){}
        if(answered){
            item.resolve(item.spec.type === 'confirm' ? !!answer : (item.spec.type === 'prompt' ? (answer === undefined || answer === null || answer === false ? null : String(answer)) : undefined));
            next();
            return;
        }
        busy = true;
        build(item.spec, function(value, checked){
            busy = false;
            item.resolve(item.spec.type === 'confirm' ? !!value : (item.spec.type === 'prompt' ? value : (item.spec.checkbox ? !!checked : undefined)));
            next();
        });
    }

    function open(spec){
        return new Promise(function(resolve){
            queue.push({ spec: spec, resolve: resolve });
            next();
        });
    }

    function alertDialog(message, options){
        var o = options || {};
        return open({ type: 'alert', message: message, title: o.title, items: o.items, okLabel: o.okLabel, tone: o.tone, ordered: o.ordered, checkbox: o.checkbox });
    }

    function confirmDialog(message, options){
        var o = options || {};
        return open({ type: 'confirm', message: message, title: o.title, items: o.items, okLabel: o.okLabel, cancelLabel: o.cancelLabel });
    }

    function promptDialog(message, options){
        var o = options || {};
        return open({ type: 'prompt', message: message, title: o.title, value: o.value, maxLength: o.maxLength, okLabel: o.okLabel, cancelLabel: o.cancelLabel });
    }

    root.EduhootDialog = { alert: alertDialog, confirm: confirmDialog, prompt: promptDialog, setLabels: setLabels };
})(typeof window !== 'undefined' ? window : globalThis);
