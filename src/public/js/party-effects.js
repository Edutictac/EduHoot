// Fin de fiesta: fanfarria corta (Web Audio, sin archivos) y confeti en un canvas a pantalla completa.
// Se usa al acabar una proyección (host/game). Con «reducir movimiento» el confeti no se anima: se dibuja quieto y se desvanece. Se limpia solo.
(function(root){
    'use strict';

    var COLORS = ['#15803d', '#c2410c', '#2563eb', '#e11d48', '#f5b800', '#7c3aed'];

    function fanfare(){
        var Ctx = root.AudioContext || root.webkitAudioContext;
        if(!Ctx) return false;
        try{
            var ctx = new Ctx();
            if(ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(function(){});
            // Arpegio ascendente y acorde final (Do–Mi–Sol–Do).
            var notes = [[523.25, 0, 0.16], [659.25, 0.16, 0.16], [783.99, 0.32, 0.16], [1046.5, 0.48, 0.3],
                [523.25, 0.9, 1.1], [659.25, 0.9, 1.1], [783.99, 0.9, 1.1], [1046.5, 0.9, 1.1]];
            var now = ctx.currentTime + 0.05;
            notes.forEach(function(n){
                var osc = ctx.createOscillator();
                var gain = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.value = n[0];
                gain.gain.setValueAtTime(0.0001, now + n[1]);
                gain.gain.exponentialRampToValueAtTime(0.16, now + n[1] + 0.03);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + n[1] + n[2]);
                osc.connect(gain); gain.connect(ctx.destination);
                osc.start(now + n[1]);
                osc.stop(now + n[1] + n[2] + 0.05);
            });
            setTimeout(function(){ try{ ctx.close(); }catch(e){} }, 3000);
            return true;
        }catch(e){
            return false;
        }
    }

    function confetti(durationMs){
        var doc = root.document;
        if(!doc || !doc.body) return false;
        var still = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
        var canvas = doc.createElement('canvas');
        canvas.id = 'party-confetti';
        canvas.setAttribute('aria-hidden', 'true');
        canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9998';
        doc.body.appendChild(canvas);
        var ctx = canvas.getContext && canvas.getContext('2d');
        if(!ctx){ canvas.remove(); return false; }
        function resize(){ canvas.width = root.innerWidth; canvas.height = root.innerHeight; }
        resize();
        var count = Math.max(80, Math.min(220, Math.round(canvas.width / 8)));
        var pieces = [];
        for(var i = 0; i < count; i++){
            pieces.push({
                x: Math.random() * canvas.width,
                y: -20 - Math.random() * canvas.height * 0.6,
                w: 6 + Math.random() * 8,
                h: 4 + Math.random() * 6,
                vx: -1.5 + Math.random() * 3,
                vy: 2 + Math.random() * 3.5,
                rot: Math.random() * Math.PI,
                vr: -0.2 + Math.random() * 0.4,
                color: COLORS[i % COLORS.length]
            });
        }
        if(still){
            // Sin movimiento: una sola imagen del confeti repartido por la pantalla, que se desvanece.
            pieces.forEach(function(p){
                ctx.save();
                ctx.translate(Math.random() * canvas.width, Math.random() * canvas.height);
                ctx.rotate(p.rot);
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
                ctx.restore();
            });
            canvas.style.transition = 'opacity 1s ease';
            setTimeout(function(){ canvas.style.opacity = '0'; }, 3000);
            setTimeout(function(){ canvas.remove(); }, 4200);
            return true;
        }
        var end = Date.now() + (durationMs || 6000);
        (function frame(){
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            var alive = false;
            pieces.forEach(function(p){
                p.x += p.vx; p.y += p.vy; p.rot += p.vr;
                if(p.y < canvas.height + 20){
                    // Pasado el tiempo ya no reaparece arriba: cae y se va.
                    alive = true;
                } else if(Date.now() < end){
                    p.y = -20; p.x = Math.random() * canvas.width; alive = true;
                }
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
                ctx.restore();
            });
            if(alive){ root.requestAnimationFrame(frame); } else { canvas.remove(); }
        })();
        return true;
    }

    function celebrate(){
        return { sound: fanfare(), confetti: confetti() };
    }

    root.EduhootParty = { celebrate: celebrate, fanfare: fanfare, confetti: confetti };
})(window);
