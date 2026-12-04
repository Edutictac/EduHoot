// Búsqueda tolerante de las bibliotecas: sin distinguir mayúsculas ni tildes, y por palabras sueltas
// (por frase o por palabras que empiezan igual, en cualquier orden). Solo compara copias: los datos guardados no se tocan.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.EduSearchText = api;
})(typeof self !== 'undefined' ? self : this, function () {
  // Minúsculas, sin tildes ni diacríticos y con los espacios colapsados.
  function foldText(value) {
    var s = String(value == null ? '' : value).toLowerCase();
    try { s = s.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) { /* sin normalize: se queda como está */ }
    return s.replace(/\s+/g, ' ').trim();
  }

  // Palabras de la consulta ya plegadas; lista vacía si no hay consulta.
  function searchTerms(query) {
    var q = foldText(query);
    return q ? q.split(' ') : [];
  }

  // true si la frase completa aparece tal cual (como siempre), o si cada palabra de la consulta
  // empieza alguna palabra de los textos, en cualquier orden («navidenas mates» encuentra «Mates navideñas»).
  // El inicio de palabra evita que «1» encuentre «01»; la frase completa conserva la búsqueda por trozos («minton»).
  function matchesSearch(fields, query) {
    var terms = Array.isArray(query) ? query : searchTerms(query);
    if (!terms.length) return true;
    var haystack = foldText([].concat(fields).map(function (f) { return Array.isArray(f) ? f.join(' ') : f; }).join(' '));
    if (haystack.indexOf(terms.join(' ')) !== -1) return true;
    var padded = ' ' + haystack;
    return terms.every(function (t) { return padded.indexOf(' ' + t) !== -1; });
  }

  return { foldText: foldText, searchTerms: searchTerms, matchesSearch: matchesSearch };
});
