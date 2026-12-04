// Atajo de teclado para administración: Alt+Shift+A lleva a /admin. Solo actúa si la sesión es de admin
// (se comprueba al pulsar); para el resto de usuarios no hace nada. No se carga en las pantallas de juego.
(function () {
  function typingTarget(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || !!el.isContentEditable;
  }
  var busy = false;
  window.addEventListener('keydown', function (ev) {
    var combo = ev.code === 'KeyA' && ev.altKey && ev.shiftKey && !ev.ctrlKey && !ev.metaKey;
    if (!combo || typingTarget(ev.target) || busy) return;
    ev.preventDefault();
    busy = true;
    fetch('/api/auth/me', { credentials: 'include' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (user) {
        if (user && user.role === 'admin' && window.location.pathname.indexOf('/admin') !== 0) window.location.href = '/admin';
      })
      .catch(function () { /* sin sesión o sin red: no hace nada */ })
      .then(function () { busy = false; });
  });
})();
