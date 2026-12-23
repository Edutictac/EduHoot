// Cabecera del anfitrión compartida por el lobby y las pantallas de partida (en directo y a su ritmo):
// logo, título del quiz con sus insignias, PIN, QR y URL de unión. Misma maqueta y mismos tamaños en las tres.
// Uso: app.component('host-join-header', window.hostJoinHeader) y
// <host-join-header :pin :quiz-name :ghost :time-attack :lang />.
(function(){
    function baseJoinUrl(){
        try{
            var origin = window.location.origin;
            if(origin) return origin.replace(/\/$/, '') + '/join.html';
        }catch(e){}
        return 'https://eduhoot.edutictac.es/join.html';
    }
    var copyTimer = null;
    window.hostJoinHeader = {
        props: ['pin', 'quizName', 'ghost', 'timeAttack', 'lang', 'noJoin'],
        template: '<div class="join-cta">'
            + '<img class="host-logo" src="/icons/logo.svg" alt="EduHoot">'
            + '<div class="join-text">'
            + '<div class="quiz-title-row">'
            + '<p v-if="quizName" id="quiz-name" class="quiz-name">{{ quizName }}</p>'
            + '<span v-if="ghost" id="ghost-badge" class="ghost-badge" role="img" :title="t(\'opt_ghost\')" :aria-label="t(\'opt_ghost\')">👻</span>'
            + '<span v-if="timeAttack" id="ta-badge" class="ghost-badge" role="img" :title="t(\'opt_time_attack\')" :aria-label="t(\'opt_time_attack\')">⏱️</span>'
            + '</div>'
            + '<h2 v-if="!noJoin" id="title">{{ t(\'join_title\') }}</h2>'
            + '<div v-if="!noJoin" class="pin-badge"><span class="pin-label">{{ t(\'pin_label\') }}</span><span id="gamePinText" class="pin-value">{{ pin || \'—\' }}</span></div>'
            + '</div>'
            + '<div v-if="!noJoin" class="qr-card"><p class="qr-label">{{ t(\'scan_qr\') }}</p>'
            + '<div class="qr-img"><img id="join-qr" :src="qrSrc" :aria-label="joinUrl" alt="QR eduhoot.edutictac.es" loading="lazy"></div>'
            + '<a id="join-url" class="qr-url" :href="joinUrl" target="_blank" rel="noopener">{{ joinLabel }}</a></div>'
            + '<div v-if="!noJoin" class="join-url-row"><span id="join-url-text" class="join-url-text" :title="joinUrl" @click="selectJoinUrl">{{ joinUrl }}</span>'
            + '<button id="join-url-copy" type="button" class="btn btn-primary join-copy-btn" :class="{ \'is-copied\': copyState === \'copied\', \'is-failed\': copyState === \'failed\' }" :title="copyLabel" :aria-label="copyLabel" @click="copyJoinUrl"><span class="join-copy-btn__icon" aria-hidden="true">{{ copyState === \'copied\' ? \'✅\' : (copyState === \'failed\' ? \'⚠️\' : \'🔗\') }}</span></button></div>'
            + '</div>',
        data: function(){ return { copyState: '' }; },
        computed: {
            joinUrl: function(){
                var qs = [];
                if(this.pin) qs.push('pin=' + encodeURIComponent(this.pin));
                if(this.lang) qs.push('lang=' + encodeURIComponent(this.lang));
                return qs.length ? baseJoinUrl() + '?' + qs.join('&') : baseJoinUrl();
            },
            joinLabel: function(){
                try{
                    return new URL(this.joinUrl).host + (this.pin ? (' · PIN ' + this.pin) : '');
                }catch(e){
                    return this.pin ? ('PIN ' + this.pin) : 'Unirse';
                }
            },
            qrSrc: function(){
                // QR generado en el navegador (js/libs/qrcode.js): el enlace de la partida no sale a ningún tercero.
                if(typeof qrcode !== 'function' || !this.joinUrl) return '';
                var qr = qrcode(0, 'M');
                qr.addData(this.joinUrl);
                qr.make();
                return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qr.createSvgTag({ cellSize: 8, margin: 16, scalable: true }));
            },
            copyLabel: function(){
                return this.copyState === 'copied' ? this.t('url_copied') : (this.copyState === 'failed' ? this.t('url_copy_failed') : this.t('copy_url'));
            }
        },
        methods: {
            t: function(key){
                var l = this.lang;
                if(window.getHostTranslationFor) return window.getHostTranslationFor(l, key);
                return window.getHostTranslation ? window.getHostTranslation(key) : key;
            },
            selectJoinUrl: function(){
                var el = document.getElementById('join-url-text');
                if(!el || !window.getSelection) return;
                var range = document.createRange();
                range.selectNodeContents(el);
                var sel = window.getSelection();
                sel.removeAllRanges();
                sel.addRange(range);
            },
            copyJoinUrl: function(){
                var self = this;
                var done = function(state){
                    self.copyState = state;
                    clearTimeout(copyTimer);
                    copyTimer = setTimeout(function(){ self.copyState = ''; }, 2000);
                };
                var fallback = function(){
                    var ok = false;
                    self.selectJoinUrl();
                    try{ ok = document.execCommand('copy'); }catch(e){}
                    done(ok ? 'copied' : 'failed');
                };
                if(navigator.clipboard && navigator.clipboard.writeText){
                    navigator.clipboard.writeText(this.joinUrl).then(function(){ done('copied'); }, fallback);
                }else{
                    fallback();
                }
            }
        }
    };
})();
