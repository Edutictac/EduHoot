'use strict';
// Stage: tothom va a producció, tret de qui ha entrat per /dev com a admin (no hi ha cap clau).
// Només actua amb NODE_ENV=staging i quan l'admin l'ha activada (ajust `stageRedirectEnabled`
// de la col·lecció settings; per defecte, apagada i Stage queda obert). STAGE_REDIRECT=off la
// desactiva per a tothom i preval sobre l'ajust. L'entrada és /dev: sense sessió porta al login
// d'Authentik; un admin veu /dev (on s'activa o es desactiva la redirecció) i rep una cookie de
// 90 dies que el deixa a Stage; la resta va a producció. Tenir sessió no basta per a quedar-se. Stage tampoc s'indexa mai (X-Robots-Tag i robots.txt).
const COOKIE = 'eduhoot_stage_dev';
const COOKIE_MAX_AGE_S = 90 * 24 * 3600;
const DEFAULT_TARGET = 'https://eduhoot.edutictac.es';
// Sempre accessibles, perquè les comprovacions de salut no seguisquen redireccions.
const OPEN_PATHS = new Set(['/api/version', '/robots.txt']);
const DEV_ENTRY_PATH = '/dev';
// El login d'Authentik ha de ser accessible per a qui encara no té sessió.
const LOGIN_PREFIX = '/api/auth/authentik/';
const LOGIN_START = '/api/auth/authentik/start?next=' + DEV_ENTRY_PATH;

function hasCookie(header) {
    return String(header || '').split(';').some(part => part.trim() === COOKIE + '=1');
}

function cookieHeader(secure) {
    return `${COOKIE}=1; Path=/; Max-Age=${COOKIE_MAX_AGE_S}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}

function isSecure(req) {
    return Boolean(req.secure || (req.headers && req.headers['x-forwarded-proto'] === 'https'));
}

function isStage(env) {
    return env.NODE_ENV === 'staging';
}

// X-Robots-Tag en totes les respostes i robots.txt que ho prohibix tot.
function stageNoIndex(env = process.env) {
    return (req, res, next) => {
        if (!isStage(env)) return next();
        res.set('X-Robots-Tag', 'noindex, nofollow');
        if (req.path === '/robots.txt') return res.type('text/plain').send('User-agent: *\nDisallow: /\n');
        next();
    };
}

// `setting` = { enabled } guardat a la BD (pot ser buit). Sense ajust, la redirecció està apagada.
// `forcedOff` = STAGE_REDIRECT=off.
function redirectState(env, setting) {
    const forcedOff = String(env.STAGE_REDIRECT || '').toLowerCase() === 'off';
    const enabled = Boolean(setting && setting.enabled === true);
    return { stage: isStage(env), forcedOff, enabled, active: isStage(env) && !forcedOff && enabled };
}

// readSetting() torna (promesa de) { enabled }; es llig com a molt cada SETTING_TTL_MS.
// resolveUser(req) torna (promesa de) l'usuari de la sessió o null.
const SETTING_TTL_MS = 3000;

function stageGate(env = process.env, readSetting = async () => ({}), resolveUser = async () => null) {
    if (!isStage(env)) return (req, res, next) => next();
    const target = String(env.STAGE_REDIRECT_URL || DEFAULT_TARGET).replace(/\/+$/, '');
    let cached = {};
    let readAt = 0;

    async function current() {
        if (Date.now() - readAt > SETTING_TTL_MS) {
            readAt = Date.now();
            try { cached = (await readSetting()) || {}; } catch (err) { /* sense BD, es manté l'últim valor */ }
        }
        return cached;
    }

    async function userOf(req) {
        try { return await resolveUser(req); } catch (err) { return null; }
    }

    return async (req, res, next) => {
        if (OPEN_PATHS.has(req.path)) return next();
        const state = redirectState(env, await current());
        const canRedirect = req.method === 'GET' || req.method === 'HEAD';
        // /dev y /dev/ son la misma entrada: se decide por el rol de admin, no por tener ya la cookie.
        const isDevPage = canRedirect && (req.path === DEV_ENTRY_PATH || req.path === DEV_ENTRY_PATH + '/');
        const isDevEntry = isDevPage;
        if (!state.active) {
            // Aunque la redirección esté apagada, el admin que entra por /dev recibe la marca: así, al activarla
            // después, su sesión no se queda fuera (el POST del interruptor recibiría un 403).
            if (isDevPage) {
                const user = await userOf(req);
                if (user && user.role === 'admin') res.set('Set-Cookie', cookieHeader(isSecure(req)));
            }
            return next();
        }
        res.set('Cache-Control', 'no-store');
        if (isDevEntry) {
            const user = await userOf(req);
            if (!user) return res.redirect(302, LOGIN_START);
            if (user.role !== 'admin') return res.redirect(302, target + '/');
            res.set('Set-Cookie', cookieHeader(isSecure(req)));
            return next();
        }
        if (hasCookie(req.headers.cookie)) return next();
        if (req.path.startsWith(LOGIN_PREFIX)) return next();
        if (!canRedirect) return res.status(403).json({ error: 'Stage' });
        // 302 i no 301: un 301 quedaria en la caché del navegador i impediria entrar després.
        return res.redirect(302, target + req.originalUrl);
    };
}

module.exports = { stageGate, stageNoIndex, redirectState, COOKIE };
