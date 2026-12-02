// Pantallas solo para docentes (editor o admin): «Deures» y «Partides».
// Sin sesión se redirige al login (Authentik) y se vuelve a la pantalla; con un rol sin permiso, 403.
// Se monta solo en /create/homework y /create/partidas (para no leer la sesión en cada estático).
const ROLES = new Set(['editor', 'admin']);

module.exports = function teacherPagesGate({ authentikConfigured }) {
  return function gate(req, res, next) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.set('Cache-Control', 'private, no-store');
    if (req.user) {
      if (ROLES.has(req.user.role || 'editor')) return next();
      return res.status(403).type('text').send('Permís insuficient');
    }
    const back = req.originalUrl.startsWith('/') ? req.originalUrl : '/create/';
    if (authentikConfigured()) return res.redirect(302, '/api/auth/authentik/start?next=' + encodeURIComponent(back));
    return res.redirect(302, '/create/');
  };
};
