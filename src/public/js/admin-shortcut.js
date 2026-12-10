// Atajo de teclado para administración: F8 lleva a /admin. Solo actúan si la sesión es de admin (se comprueba al pulsar); para el resto de usuarios
// no pasa nada. No se carga en las pantallas de juego.
(function () {
  function typingTarget(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || !!el.isContentEditable;
  }
  var busy = false;
  window.addEventListener('keydown', function (ev) {
    var noMods = !ev.ctrlKey && !ev.altKey && !ev.metaKey && !ev.shiftKey;
    var isF8 = ev.key === 'F8' && noMods && !ev.repeat;
    if (!isF8 || busy) return;
    // F8 no escribe nada: sirve también dentro de un campo.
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
