// Regla única del nombre escrito por el alumnado. La usan el servidor (require) y el navegador (<script>).
// Letras de cualquier alfabeto, números y los símbolos . - _ ; sin espacios; de 3 a 20 caracteres.
// Al principio solo puede ir el símbolo _ (no . ni -); puede empezar por número. Opciones del anfitrión (ambas desactivadas por defecto):
//   restrictSymbols: sin . - _   ·   restrictNumbers: sin números.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.EduNameRules = api;
})(typeof self !== 'undefined' ? self : this, function () {
  var NAME_MIN = 3;
  var NAME_MAX = 20;

  function allowedRe(opts) {
    var o = opts || {};
    return new RegExp('[^\\p{L}' + (o.restrictNumbers ? '' : '0-9') + (o.restrictSymbols ? '' : '._-') + ']', 'gu');
  }

  // Filtra mientras se escribe: quita lo no permitido, el . y - iniciales y recorta a NAME_MAX.
  function cleanTypedName(value, opts) {
    return String(value == null ? '' : value).replace(allowedRe(opts), '').replace(/^[.-]+/, '').slice(0, NAME_MAX);
  }

  function isValidTypedName(name, opts) {
    if (typeof name !== 'string') return false;
    if (name.length < NAME_MIN || name.length > NAME_MAX) return false;
    return cleanTypedName(name, opts) === name;
  }

  return { NAME_MIN: NAME_MIN, NAME_MAX: NAME_MAX, cleanTypedName: cleanTypedName, isValidTypedName: isValidTypedName };
});
