// Final de partida del alumnado: lluvia de emoticonos y el icono grande según el resultado.
// Con ranking, según el puesto (🥇🥈🥉 y aplausos); sin ranking, confeti y fiesta porque ha acabado el quiz.
(function(){
    var SETS = {
        1: ['🥇', '🏆', '👑', '🌟', '🎉'],
        2: ['🥈', '🌟', '👏', '✨'],
        3: ['🥉', '👏', '✨', '🎉'],
        other: ['👏', '💪', '🌟', '🙌'],
        party: ['🎉', '🎊', '🥳', '✨', '🎈']
    };
    function key(rank, hasRanking){
        if(!hasRanking) return 'party';
        return rank >= 1 && rank <= 3 ? rank : 'other';
    }
    // Icono grande de la pantalla final.
    function icon(rank, hasRanking){
        var k = key(rank, hasRanking);
        return k === 'party' ? '🎉' : (k === 'other' ? '👏' : SETS[k][0]);
    }
    function reduced(){
        try{ return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){ return false; }
    }
    function play(opts){
        opts = opts || {};
        var hasRanking = !!opts.hasRanking;
        var rank = Number(opts.rank) || 0;
        var set = SETS[key(rank, hasRanking)];
        document.querySelectorAll('.end-celebration').forEach(function(el){ el.remove(); });
        if(reduced()) return;
        var layer = document.createElement('div');
        layer.className = 'end-celebration';
        layer.setAttribute('aria-hidden', 'true');
        var top3 = hasRanking && rank >= 1 && rank <= 3;
        var count = top3 ? 46 : 34;
        for(var i = 0; i < count; i++){
            var s = document.createElement('span');
            s.className = 'end-celebration__piece';
            s.textContent = set[Math.floor(Math.random() * set.length)];
            s.style.setProperty('--x', (Math.random() * 100).toFixed(1) + 'vw');
            s.style.setProperty('--delay', (Math.random() * 2.2).toFixed(2) + 's');
            s.style.setProperty('--dur', (3.6 + Math.random() * 3).toFixed(2) + 's');
            s.style.setProperty('--size', (22 + Math.random() * 26).toFixed(0) + 'px');
            s.style.setProperty('--rot', (Math.random() * 720 - 360).toFixed(0) + 'deg');
            s.style.setProperty('--sway', (Math.random() * 60 - 30).toFixed(0) + 'px');
            layer.appendChild(s);
        }
        document.body.appendChild(layer);
        setTimeout(function(){ if(layer.parentNode) layer.parentNode.removeChild(layer); }, 9000);
    }
    window.EduEndCelebration = { play: play, icon: icon };
})();
