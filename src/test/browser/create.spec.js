const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// Red de seguridad del comportamiento actual de /create/ (biblioteca,
// generador IA, importaciones y cuenta) antes de pasarlo a Vue. Complementa
// create-library.spec.js, auth-state.spec.js y chip-footer.spec.js. El
// servidor de los specs solo sirve estáticos: /api/** se mockea y
// /socket.io/socket.io.js se sustituye por un `io()` que guarda lo que emite
// la página (window.__emits) y deja lanzar eventos del servidor
// (window.__serverEmit).

const FAKE_SOCKET_IO = `
(function(){
    window.__emits = [];
    window.io = function(){
        var handlers = {};
        window.__serverEmit = function(name, data){ (handlers[name] || []).forEach(function(fn){ fn(data); }); };
        return {
            on: function(name, fn){ (handlers[name] = handlers[name] || []).push(fn); },
            emit: function(name){ window.__emits.push(name); },
            disconnect: function(){}, connect: function(){}
        };
    };
})();
`;

const TEACHER = { id: 'u1', email: 'teacher@example.invalid', role: 'editor', nickname: 'Profe' };
const ADMIN = { id: 'u9', email: 'admin@example.invalid', role: 'admin', nickname: '' };

function quiz(id, name, extra) {
    return Object.assign({
        id, name, tags: [], ownerId: 'other', ownerNickname: 'Teacher', visibility: 'public', allowClone: false,
        questionsCount: 2, playsCount: 0, playersCount: 0, ratingAvg: 0, ratingCount: 0, createdAt: '2026-01-01T00:00:00Z'
    }, extra);
}

const library = [
    quiz('q1', 'Geografia', { tags: ['socials', 'mapes'], ownerId: 'u1', questionCount: 4, playsCount: 7, playersCount: 21, createdAt: '2026-03-01T00:00:00Z', ratingAvg: 4, ratingCount: 2, allowClone: true }),
    quiz('q2', 'Àlgebra', { tags: ['mates'], ownerNickname: '', createdAt: '2026-01-01T00:00:00Z', ratingAvg: 5, ratingCount: 1 }),
    quiz('q3', 'Biologia', { tags: ['ciencies', 'socials'], visibility: 'private', createdAt: '2026-02-01T00:00:00Z', sourceQuizId: 'q1', sourceQuizName: 'Geografia', sourceOwnerNickname: 'Ana' })
];

async function mockBackend(page, options = {}) {
    const calls = { quizQueries: [], tagPatches: [], sharing: [], deleted: [], cloned: [], claimed: [], me: 0, uploads: [], kahoot: [], profile: [], admin: [], reportTtl: [] };
    const state = { user: options.user || null, quizzes: options.quizzes || library };
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({ contentType: 'application/javascript', body: FAKE_SOCKET_IO }));
    for (const target of ['**/host/**', '**/solo/?*', '**/multiplayer/?*', '**/create/quiz-creator/**', '**/api/admin/quizzes/export']) {
        await page.route(target, route => route.fulfill({ contentType: 'text/html', body: '<p>destí</p>' }));
    }
    await page.route('**/api/**', async route => {
        const request = route.request();
        const url = new URL(request.url());
        const { pathname } = url;
        const method = request.method();
        if (pathname === '/api/auth/me') {
            calls.me++;
            return state.user ? route.fulfill({ json: state.user }) : route.fulfill({ status: 401, json: { error: 'no' } });
        }
        if (pathname === '/api/auth/authentik/config') return route.fulfill({ json: { enabled: !!options.authentik } });
        if (pathname === '/api/admin/import-public-activities/config') return route.fulfill({ json: { enabled: !!options.importPublic } });
        if (pathname === '/api/admin/settings/reports') {
            if (method === 'POST') {
                const body = request.postDataJSON();
                calls.reportTtl.push(body);
                if (!(body.reportTtlHours >= 1 && body.reportTtlHours <= 168)) return route.fulfill({ status: 400, json: { error: 'Les hores han d\'estar entre 1 i 168.' } });
                return route.fulfill({ json: { ok: true, data: { reportTtlHours: body.reportTtlHours } } });
            }
            return route.fulfill({ json: { ok: true, data: { reportTtlHours: 24, min: 1, max: 168 } } });
        }
        if (pathname === '/api/tags') return route.fulfill({ json: { tags: options.tags || [] } });
        // Cómo se comparten los cuestionarios nuevos (issue #39): por defecto ya elegido (público y con copia),
        // para que el modal de la primera vez no aparezca en los tests que no lo prueban.
        if (pathname === '/api/auth/preferences' && request.method() === 'GET') {
            if (!options.user) return route.fulfill({ status: 401, json: {} });
            return route.fulfill({ json: { newQuizSharing: options.sharing === undefined ? { visibility: 'public', allowClone: true } : options.sharing } });
        }
        if (pathname === '/api/quizzes' && method === 'GET') {
            calls.quizQueries.push(url.search);
            return route.fulfill({ json: state.quizzes });
        }
        let m = pathname.match(/^\/api\/quizzes\/([^/]+)\/tags$/);
        if (m) { calls.tagPatches.push({ id: m[1], body: request.postDataJSON() }); return route.fulfill({ json: { ok: true } }); }
        m = pathname.match(/^\/api\/quizzes\/([^/]+)\/sharing$/);
        if (m) {
            calls.sharing.push({ id: m[1], body: request.postDataJSON() });
            return route.fulfill({ status: options.sharingStatus || 200, json: options.sharingResult || { ok: true } });
        }
        m = pathname.match(/^\/api\/quizzes\/([^/]+)\/clone$/);
        if (m) { calls.cloned.push(m[1]); return route.fulfill({ json: { id: 'c1' } }); }
        m = pathname.match(/^\/api\/quizzes\/([^/]+)\/claim$/);
        if (m) { calls.claimed.push({ id: m[1], token: request.headers()['x-owner-token'] }); return route.fulfill({ json: { ok: true } }); }
        m = pathname.match(/^\/api\/quizzes\/([^/]+)$/);
        if (m && method === 'GET') {
            calls.detail = (calls.detail || []).concat(m[1]);
            if (options.detailStatus) return route.fulfill({ status: options.detailStatus, json: { error: 'No autorizado para ver este quiz.' } });
            return route.fulfill({ json: { id: m[1], name: 'Geografia', ownerId: 'u1', visibility: 'public', allowClone: true, tags: ['socials'], language: 'ca', questions: [
                { question: 'Capital de França?', type: 'quiz', answers: ['Roma', 'París', '', ''], correctAnswers: [2] },
                { question: 'Són planetes?', type: 'multiple', answers: ['Mart', 'Lluna', 'Venus', ''], correctAnswers: [1, 3] },
                { question: 'Escriu un riu', type: 'short-answer', acceptedAnswers: ['Ebre', 'Xúquer'] },
                { question: 'Pi (2 decimals)', type: 'numeric', numericAnswer: 3.14, tolerance: 0.01 },
                { question: 'Relaciona', type: 'matching', pairs: [{ left: 'Madrid', right: 'Espanya' }] },
                { question: 'Ordena', type: 'order', items: ['a', 'b'] },
                { question: 'T\'agrada?', type: 'poll', answers: ['Sí', 'No', '', ''] }
            ] } });
        }
        if (m && method === 'DELETE') { calls.deleted.push(m[1]); return route.fulfill({ json: { ok: true } }); }
        if (pathname === '/api/upload-csv') {
            calls.uploads.push(request.postData() || '');
            if (options.uploadError) return route.fulfill({ status: 400, json: { error: options.uploadError } });
            return route.fulfill({ json: { id: 'n1', name: 'Nou', count: 3 } });
        }
        if (pathname === '/api/import/kahoot') {
            calls.kahoot.push(request.postDataJSON());
            if (options.kahootError) return route.fulfill({ status: 400, json: { error: options.kahootError } });
            return route.fulfill({ json: { id: 'k1', name: 'Kahoot', count: 4 } });
        }
        if (pathname === '/api/auth/profile') { calls.profile.push(request.postDataJSON()); return route.fulfill({ json: { ok: true } }); }
        if (pathname.startsWith('/api/admin/')) {
            calls.admin.push(pathname);
            return route.fulfill({ json: { imported: 3, total: 5, skipped: 2 } });
        }
        return route.fulfill({ json: {} });
    });
    return { calls, state };
}

const cards = page => page.locator('#game-list .game-card');
// Por el título exacto: «Basado en "Geografia"» de otra tarjeta no cuenta.
const card = (page, name) => cards(page).filter({ has: page.locator('.game-title').getByText(name, { exact: true }) });
const titles = page => page.locator('#game-list .game-title');
const tagButtons = page => page.locator('#tag-suggestions button.tag');

async function openCreate(page, query = '?lang=es', { help = false } = {}) {
    // Las ayudas emergentes de «Generador IA» e «Importar» se silencian, salvo en los tests que las prueban.
    if (!help) await page.addInitScript(() => ['ia-wizard', 'ia-full', 'import'].forEach(k => localStorage.setItem('eduhoot-help-off-' + k, '1')));
    await page.goto('/create/' + query);
    await expect(cards(page).first()).toBeVisible();
}

function collectDialogs(page, accept = true) {
    const dialogs = [];
    page.on('dialog', d => { dialogs.push(d.message()); return accept ? d.accept() : d.dismiss(); });
    return dialogs;
}

// ---------- Biblioteca ----------

test('biblioteca sin sesión: tarjetas, recuento, metadatos y permisos', async ({ page }) => {
    await mockBackend(page);
    await openCreate(page);

    await expect(page.locator('#game-count')).toHaveText('3 cuestionarios');
    await expect(page.locator('#filter-info')).toHaveText('Sin filtros');
    // Por defecto, más recientes primero.
    await expect(titles(page)).toHaveText(['Geografia', 'Biologia', 'Àlgebra']);

    const geo = card(page, 'Geografia');
    await expect(geo.locator('.badge')).toHaveText('ID q1');
    await expect(geo.locator('.game-meta')).toHaveText('Teacher · Público');
    await expect(geo.locator('.game-stats__item')).toHaveText(['4 preguntas', '7 partidas', '21 jugadores']);
    await expect(geo.locator('.tag-wrap .tag')).toHaveText(['socials', 'mapes']);
    await expect(card(page, 'Àlgebra').locator('.game-meta')).toHaveText('Creador desconocido · Público');
    await expect(card(page, 'Biologia').locator('.game-meta')).toHaveText('Teacher · Solo yo (privado) · Basado en "Geografia" (ID q1) · de Ana');

    // Sin sesión y sin ser propietario: no se edita, borra ni clona.
    await expect(geo.locator('button', { hasText: '✏️' })).toBeDisabled();
    await expect(geo.locator('button', { hasText: '✏️' })).toHaveAttribute('title', 'Solo el propietario puede editar este cuestionario.');
    await expect(geo.locator('button.btn-danger')).toBeDisabled();
    await expect(geo.locator('button', { hasText: '📋' })).toBeDisabled();
    await expect(geo.locator('button', { hasText: '📋' })).toHaveAttribute('title', 'No puedes clonar este cuestionario.');
    await expect(geo.locator('.share-controls select')).toBeDisabled();
    await expect(geo.locator('.share-controls select')).toHaveValue('public');
    await expect(geo.locator('.share-controls input[type="checkbox"]')).toBeDisabled();
    await expect(geo.locator('.tag-editor')).toHaveCount(0);
    await expect(geo.locator('.tag-remove')).toHaveCount(0);
    await expect(geo.locator('button[title="Guardar en mi cuenta"]')).toHaveCount(0);
    await expect(geo.locator('.game-actions > button.btn-primary')).toHaveText('▶️');
    await expect(geo.locator('.game-actions > button')).toHaveText(['▶️', '👤', '🔁', '👥', '👁️', '✏️', '📋', '🗑️']);
    // La exportación (CSV, Moodle XML, PDF, DOCX, ODT, SCORM) es un único desplegable con emoticono.
    await expect(geo.locator('.game-actions .export-icon')).toHaveCount(1);
    await expect(geo.locator('.game-actions .export-icon > span')).toHaveText('📤');

    // Privado de otro: no se puede lanzar.
    const bio = card(page, 'Biologia');
    for (const label of ['▶️', '👥', '👤', '🔁']) {
        await expect(bio.locator('.game-actions > button', { hasText: label })).toBeDisabled();
        await expect(bio.locator('.game-actions > button', { hasText: label })).toHaveAttribute('title', 'Solo el propietario puede usar un cuestionario privado.');
    }

    await expect(page.locator('#new-user-signin')).toBeHidden();
    await expect(page.locator('#open-account')).toBeHidden();
});

test('sin sesión, un quiz anónimo propio (localQuizzes) se puede editar y «Guardar en mi cuenta» pide entrar', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('localQuizzes', JSON.stringify(['q2'])));
    const { calls } = await mockBackend(page);
    await openCreate(page);
    expect(calls.quizQueries[0]).toContain('localIds=q2');
    const alg = card(page, 'Àlgebra');
    await expect(alg.locator('button', { hasText: '✏️' })).toBeEnabled();
    await expect(alg.locator('button.btn-danger')).toBeEnabled();
    await expect(alg.locator('.share-controls select')).toBeEnabled();
    await expect(alg.locator('.tag-editor input')).toHaveAttribute('placeholder', 'Añadir etiqueta (se guardará sin tildes ni símbolos)');
    await expect(alg.locator('.tag-editable .tag-text')).toHaveText(['mates']);
    // Clonar exige sesión aunque sea propio.
    await expect(alg.locator('button', { hasText: '📋' })).toBeDisabled();

    await alg.locator('.game-actions > button[title="Guardar en mi cuenta"]').click();
    // requireLogin() pone «Entra con tu cuenta…», pero sin el xip de Commons
    // (aquí no se carga) openCentralAccountMenu() lo sustituye por este aviso.
    await expect(page.locator('#auth-message')).toHaveText('No se puede conectar con la cuenta EduTicTac. Vuelve a intentarlo en un momento.');
    expect(await page.evaluate(() => localStorage.getItem('eduhoot-pending-account-save'))).toBe('q2');
    expect(calls.claimed).toEqual([]);
});

test('con sesión: marca «Sólo mis cuestionarios», pide mine=1 y reclama el quiz pendiente', async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem('anonOwnerToken', 'tok1');
        localStorage.setItem('eduhoot-pending-account-save', 'q2');
    });
    const { calls } = await mockBackend(page, { user: TEACHER, authentik: true });
    await openCreate(page);
    await expect(page.locator('#filter-mine')).toBeChecked();
    await expect.poll(() => calls.quizQueries.some(q => q.includes('mine=1'))).toBe(true);
    await expect(page.locator('#filter-info')).toHaveText('Sólo mis cuestionarios');
    await expect.poll(() => calls.claimed.length).toBe(1);
    expect(calls.claimed[0]).toEqual(expect.objectContaining({ id: 'q2', token: 'tok1' }));
    expect(calls.me).toBe(1);
    await expect(page.locator('#auth-message')).toHaveText('Cuestionario guardado en tu cuenta.');
    await expect(page).toHaveTitle("EduHoot [Profe] - Create");
    await expect(page.locator('#new-user-signin')).toBeHidden();
    await expect(page.locator('#open-account')).toBeVisible();

    // Propio (ownerId = u1): editable y clonable.
    const geo = card(page, 'Geografia');
    await expect(geo.locator('button', { hasText: '✏️' })).toBeEnabled();
    await expect(geo.locator('button', { hasText: '📋' })).toBeEnabled();
    await expect(geo.locator('button', { hasText: '📋' })).toHaveAttribute('title', 'Hacer una copia');
    // De otro, sin permitir copia: no.
    await expect(card(page, 'Àlgebra').locator('button', { hasText: '📋' })).toBeDisabled();

    await page.locator('#filter-mine').uncheck();
    await expect.poll(() => calls.quizQueries[calls.quizQueries.length - 1].includes('mine=1')).toBe(false);
});

test('sin cuestionarios: estado vacío y sin paginación', async ({ page }) => {
    await mockBackend(page, { quizzes: [] });
    await page.goto('/create/?lang=es');
    await expect(page.locator('#game-list .empty-state p')).toHaveText(['No hay cuestionarios aún.', 'Sube un archivo o crea uno nuevo para verlo aquí.']);
    await expect(page.locator('#game-count')).toHaveText('0 cuestionarios');
    await expect(page.locator('#library-pagination')).toBeHidden();
});

test('búsqueda por nombre o por etiqueta (sin tildes) y orden', async ({ page }) => {
    await mockBackend(page);
    await openCreate(page);
    await page.locator('#library-search').fill('ciències');
    await expect(titles(page)).toHaveText(['Biologia']);
    // Sin tildes ni mayúsculas, también en el nombre: «ALG» encuentra «Àlgebra».
    await page.locator('#library-search').fill('ALG');
    await expect(titles(page)).toHaveText(['Àlgebra']);
    await page.locator('#library-search').fill('àlg');
    await expect(titles(page)).toHaveText(['Àlgebra']);
    await expect(page.locator('#game-count')).toHaveText('1 cuestionario');
    await page.locator('#library-search').fill('');

    await page.locator('#library-sort').selectOption('oldest');
    await expect(titles(page)).toHaveText(['Àlgebra', 'Biologia', 'Geografia']);
    await page.locator('#library-sort').selectOption('rating');
    await expect(titles(page)).toHaveText(['Àlgebra', 'Geografia', 'Biologia']);
    // Més jugats (quart): Geografia (7 partides); a igualtat, el més recent.
    await page.locator('#library-sort').selectOption('played');
    await expect(titles(page)).toHaveText(['Geografia', 'Biologia', 'Àlgebra']);
    await page.locator('#library-sort').selectOption('alpha-asc');
    await expect(titles(page)).toHaveText(['Àlgebra', 'Biologia', 'Geografia']);
    await page.locator('#library-sort').selectOption('alpha-desc');
    await expect(titles(page)).toHaveText(['Geografia', 'Biologia', 'Àlgebra']);
});

test('carpetas: etiquetas conocidas, filtrar, modo todas/cualquiera, URL y «Todos»', async ({ page }) => {
    const { calls } = await mockBackend(page, { tags: ['socials', 'mates', 'ciencies', 'mapes'] });
    await openCreate(page);
    await expect(page.locator('#tag-suggestions .label')).toHaveText('Carpetas');
    // «Todos» y después por frecuencia en la biblioteca y alfabético.
    await expect(tagButtons(page)).toHaveText(['Todos', 'socials', 'ciencies', 'mapes', 'mates']);
    await expect(tagButtons(page).first()).toHaveClass(/\bactive\b/);
    await expect(tagButtons(page).filter({ hasText: 'socials' })).toHaveAttribute('data-weight', '1.00');
    await expect(tagButtons(page).filter({ hasText: 'mates' })).toHaveAttribute('data-weight', '0.50');
    await expect(page.locator('#tag-mode-toggle')).toHaveText('Todas las etiquetas');
    await expect(page.locator('#tag-mode-toggle')).toHaveAttribute('aria-pressed', 'true');

    await tagButtons(page).filter({ hasText: 'socials' }).click();
    await expect.poll(() => calls.quizQueries[calls.quizQueries.length - 1]).toBe('?tags=socials&tagMode=all');
    await expect(page).toHaveURL(/\/create\/\?lang=es&tags=socials&tagMode=all$/);
    await expect(page.locator('#filter-info')).toHaveText('Filtrando por: socials · Coincide con todas');
    await expect(tagButtons(page).filter({ hasText: 'socials' })).toHaveClass(/\bactive\b/);
    await expect(tagButtons(page).first()).not.toHaveClass(/\bactive\b/);

    await page.locator('#tag-mode-toggle').click();
    await expect(page.locator('#tag-mode-toggle')).toHaveText('Cualquiera de las etiquetas');
    await expect(page.locator('#tag-mode-toggle')).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => calls.quizQueries[calls.quizQueries.length - 1]).toBe('?tags=socials&tagMode=any');
    await expect(page.locator('#filter-info')).toHaveText('Filtrando por: socials · Coincide con cualquiera');

    // Clic en una etiqueta de la tarjeta también filtra.
    await card(page, 'Geografia').locator('.tag-wrap .tag', { hasText: 'mapes' }).click();
    await expect.poll(() => calls.quizQueries[calls.quizQueries.length - 1]).toBe('?tags=socials&tags=mapes&tagMode=any');

    await tagButtons(page).first().click();
    await expect.poll(() => calls.quizQueries[calls.quizQueries.length - 1]).toBe('');
    await expect(page).toHaveURL(/\/create\/\?lang=es$/);
    await expect(page.locator('#filter-info')).toHaveText('Sin filtros');
});

test('?tags=… de la URL se normaliza y «Limpiar filtros» lo quita todo', async ({ page }) => {
    const { calls } = await mockBackend(page);
    await page.goto('/create/?lang=es&tags=Física,2º ESO&tagMode=any');
    await expect(cards(page).first()).toBeVisible();
    expect(calls.quizQueries[0]).toBe('?tags=fisica&tags=2-eso&tagMode=any');
    await expect(page.locator('#tag-mode-toggle')).toHaveText('Cualquiera de las etiquetas');
    await page.locator('#library-search').fill('geo');
    await page.locator('#clear-filters').click();
    await expect(page.locator('#library-search')).toHaveValue('');
    await expect.poll(() => calls.quizQueries[calls.quizQueries.length - 1]).toBe('');
    await expect(page.locator('#tag-mode-toggle')).toHaveText('Todas las etiquetas');
});

test('«Ver más» muestra el resto de carpetas y «Ver menos» las recoge', async ({ page }) => {
    const many = Array.from({ length: 15 }, (_, i) => 'tag' + String(i).padStart(2, '0'));
    await mockBackend(page, { tags: many });
    await openCreate(page);
    await expect(tagButtons(page)).toHaveCount(1 + 12 + 1);
    await expect(tagButtons(page).last()).toHaveText('Ver más (3)');
    await expect(tagButtons(page).last()).toHaveClass(/tag-more/);
    await tagButtons(page).last().click();
    await expect(tagButtons(page)).toHaveCount(1 + 15 + 1);
    await expect(tagButtons(page).last()).toHaveText('Ver menos');
    await tagButtons(page).last().click();
    await expect(tagButtons(page)).toHaveCount(14);
});

test('paginación de 6 en 6 por defecto, abajo, con selector (6, 12, 24, 48, 96)', async ({ page }) => {
    const many = Array.from({ length: 13 }, (_, i) => quiz('p' + i, 'Quiz ' + String(i).padStart(2, '0'), { createdAt: '2026-01-' + String(i + 1).padStart(2, '0') + 'T00:00:00Z' }));
    await mockBackend(page, { quizzes: many });
    await openCreate(page);
    await expect(cards(page)).toHaveCount(6);
    // Sin paginador arriba: solo el de abajo, después de la lista.
    await expect(page.locator('#library-pagination-top')).toHaveCount(0);
    await expect(page.locator('#library-pagination')).toBeVisible();
    const firstCard = await cards(page).first().boundingBox();
    const bottomBar = await page.locator('#library-pagination').boundingBox();
    expect(bottomBar.y).toBeGreaterThan(firstCard.y);
    await expect(page.locator('#library-pagination-info option:checked')).toHaveText('Página 1 de 3');
    await expect(page.locator('#library-pagination-prev')).toBeDisabled();
    await page.locator('#library-pagination-next').click();
    await expect(cards(page)).toHaveCount(6);
    await expect(page.locator('#library-pagination-info option:checked')).toHaveText('Página 2 de 3');
    await page.locator('#library-pagination-next').click();
    await expect(cards(page)).toHaveCount(1);
    await expect(page.locator('#library-pagination-info option:checked')).toHaveText('Página 3 de 3');
    await expect(page.locator('#library-pagination-next')).toBeDisabled();
    // Cambiar el orden vuelve a la primera página.
    await page.locator('#library-sort').selectOption('oldest');
    await expect(page.locator('#library-pagination-info option:checked')).toHaveText('Página 1 de 3');
    await expect(titles(page).first()).toHaveText('Quiz 00');

    // Selector: 6, 12, 24, 48 y 96; al cambiarlo vuelve a la primera página.
    await expect(page.locator('#library-page-size option')).toHaveText(['6', '12', '24', '48', '96']);
    await expect(page.locator('#library-page-size')).toHaveValue('6');
    await page.locator('#library-page-size').selectOption('12');
    await expect(cards(page)).toHaveCount(12);
    await expect(page.locator('#library-pagination-info option:checked')).toHaveText('Página 1 de 2');
    // Sin sesión se recuerda en el navegador.
    await page.reload();
    await expect(page.locator('#library-page-size')).toHaveValue('12');
    await expect(cards(page)).toHaveCount(12);
    await page.locator('#library-page-size').selectOption('6');
    await expect(cards(page)).toHaveCount(6);
    await expect(page.locator('#library-pagination-info option:checked')).toHaveText('Página 1 de 3');
});
test('con sesión, la paginación se guarda en la cuenta y no en el navegador', async ({ page }) => {
    const mine = Array.from({ length: 13 }, (_, i) => quiz('m' + i, 'Meu ' + String(i).padStart(2, '0'), { ownerId: TEACHER.id, createdAt: '2026-01-' + String(i + 1).padStart(2, '0') + 'T00:00:00Z' }));
    await mockBackend(page, { user: TEACHER, quizzes: mine });
    const saved = { libraryPageSize: 24 };
    const patches = [];
    await page.route('**/api/auth/preferences', route => {
        if (route.request().method() === 'PATCH') {
            const body = route.request().postDataJSON();
            patches.push(body);
            saved.libraryPageSize = body.libraryPageSize;
            return route.fulfill({ json: { ok: true, libraryPageSize: body.libraryPageSize } });
        }
        return route.fulfill({ json: saved });
    });
    await openCreate(page);
    // La cuenta tiene 24 por página: los 13 quizzes caben en una página.
    await expect(cards(page)).toHaveCount(13);
    await expect(page.locator('#library-page-size')).toHaveValue('24');
    await page.locator('#library-page-size').selectOption('12');
    await expect(cards(page)).toHaveCount(12);
    expect(patches).toEqual([{ libraryPageSize: 12 }]);
    expect(await page.evaluate(() => localStorage.getItem('eduhoot-library-page-size'))).toBe('12');
});

test('editar etiquetas de un quiz propio: añadir, quitar y mínimo una', async ({ page }) => {
    const { calls } = await mockBackend(page, { user: TEACHER });
    const dialogs = collectDialogs(page);
    await openCreate(page);
    const geo = card(page, 'Geografia');
    await geo.locator('.tag-editor input').fill('Física, 3º ESO');
    await geo.locator('.tag-editor input').press('Enter');
    await expect.poll(() => calls.tagPatches).toEqual([{ id: 'q1', body: { tags: ['socials', 'mapes', 'fisica', '3-eso'] } }]);
    await expect(geo.locator('.tag-editor input')).toHaveValue('');
    await expect.poll(() => page.evaluate(() => window.__emits.includes('requestDbNames'))).toBe(true);

    await geo.locator('.tag-editor input').fill('nova');
    await geo.locator('.tag-editor button').click();
    await expect.poll(() => calls.tagPatches.length).toBe(2);
    expect(calls.tagPatches[1].body.tags).toEqual(['socials', 'mapes', 'nova']);

    await geo.locator('.tag-editable', { hasText: 'mapes' }).locator('.tag-remove').click();
    await expect.poll(() => calls.tagPatches.length).toBe(3);
    expect(calls.tagPatches[2].body.tags).toEqual(['socials']);

    expect(dialogs).toEqual([]);
});

test('una etiqueta sola no se puede quitar', async ({ page }) => {
    await mockBackend(page, { user: TEACHER, quizzes: [quiz('q1', 'Única', { tags: ['sola'], ownerId: 'u1' })] });
    const dialogs = collectDialogs(page);
    await openCreate(page);
    await card(page, 'Única').locator('.tag-remove').click();
    await expect.poll(() => dialogs).toEqual(['Debe quedar al menos una etiqueta.']);
});

test('permisos: se guardan al cambiar (visibilidad y copia) y migra el id anónimo', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('localQuizzes', JSON.stringify(['q2'])));
    const { calls } = await mockBackend(page, { sharingResult: { migrated: true, id: 'q2b' } });
    await openCreate(page);
    const alg = card(page, 'Àlgebra');
    await expect(alg.locator('.share-row strong')).toHaveText('Permisos');
    await expect(alg.locator('.share-controls button')).toHaveCount(0);
    await alg.locator('.share-controls select').selectOption('unlisted');
    await expect.poll(() => calls.sharing).toEqual([{ id: 'q2', body: { visibility: 'unlisted', allowClone: false } }]);
    await expect(alg.locator('.share-saved')).toHaveText('✓');
    await expect(alg.locator('.share-controls label')).toHaveText('Permitir copia');
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('localQuizzes')))).toEqual(['q2b']);
});

test('permisos: el check de guardado se ve 3 segundos', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('localQuizzes', JSON.stringify(['q2'])));
    await mockBackend(page, {});
    await openCreate(page);
    const saved = card(page, 'Àlgebra').locator('.share-saved');
    await card(page, 'Àlgebra').locator('.share-controls select').selectOption('unlisted');
    await expect(saved).toHaveText('✓');
    const shown = Date.now();
    await page.waitForTimeout(2500);
    await expect(saved).toHaveText('✓');
    await expect(saved).toHaveText('', { timeout: 2000 });
    expect(Date.now() - shown).toBeGreaterThanOrEqual(2900);
});

test('permisos: si falla el guardado, el control vuelve al valor anterior', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('localQuizzes', JSON.stringify(['q2'])));
    const { calls } = await mockBackend(page, { sharingResult: { error: 'Sin permiso' }, sharingStatus: 403 });
    const dialogs = collectDialogs(page);
    await openCreate(page);
    const alg = card(page, 'Àlgebra');
    // click y no check(): el control vuelve solo al valor anterior, y check() comprobaría que se queda marcado.
    await alg.locator('.share-controls input[type="checkbox"]').click();
    await expect.poll(() => dialogs).toEqual(['Sin permiso']);
    await expect(alg.locator('.share-controls input[type="checkbox"]')).not.toBeChecked();
    expect(calls.sharing).toEqual([{ id: 'q2', body: { visibility: 'public', allowClone: true } }]);
});

test('clonar con sesión y borrar con confirmación', async ({ page }) => {
    const { calls } = await mockBackend(page, { user: TEACHER });
    const dialogs = collectDialogs(page);
    await openCreate(page);
    await card(page, 'Geografia').locator('button', { hasText: '📋' }).click();
    await expect.poll(() => dialogs).toEqual(['Copia creada en tu biblioteca.']);
    expect(calls.cloned).toEqual(['q1']);

    await card(page, 'Geografia').locator('button.btn-danger').click();
    await expect.poll(() => dialogs.length).toBe(2);
    expect(dialogs[1]).toBe('¿Eliminar este cuestionario?');
    await expect.poll(() => calls.deleted).toEqual(['q1']);
});

test('rechazar el borrado no borra', async ({ page }) => {
    const { calls } = await mockBackend(page, { user: TEACHER });
    collectDialogs(page, false);
    await openCreate(page);
    await card(page, 'Geografia').locator('button.btn-danger').click();
    await page.waitForTimeout(200);
    expect(calls.deleted).toEqual([]);
});

test('botones de jugar y editar llevan a su pantalla', async ({ page }) => {
    await mockBackend(page, { user: TEACHER });
    await openCreate(page);
    for (const [label, re] of [['▶️', /\/host\/\?id=q1$/], ['👥', /\/multiplayer\/\?id=q1&from=library$/], ['👤', /\/solo\/\?id=q1&from=library$/], ['🔁', /\/solo\/\?id=q1&mode=cards&from=library$/], ['✏️', /\/create\/quiz-creator\/\?id=q1$/]]) {
        await card(page, 'Geografia').locator('.game-actions > button', { hasText: label }).click();
        await expect(page).toHaveURL(re);
        await openCreate(page);
    }
});

test('plantilla de papel: abre el diálogo, recuerda las opciones y genera con ellas', async ({ page }) => {
    await mockBackend(page);
    await openCreate(page);
    await page.evaluate(() => {
        window.__paper = [];
        window.EduhootPaper.generate = async (id, opts, lang) => { window.__paper.push([id, opts, lang]); return true; };
    });
    const select = card(page, 'Geografia').locator('select.export-icon__select');
    await select.selectOption('paper-template');
    await expect(select).toHaveValue('');
    const dialog = page.locator('#paper-modal');
    await expect(dialog).toBeVisible();
    await expect(page.locator('#paper-title')).toHaveText('Plantilla de papel');
    await expect(page.locator('#paper-marking')).toHaveValue('letter');
    await page.locator('#paper-marking').selectOption('blank');
    await expect(page.locator('#paper-option-text')).toBeDisabled();
    await page.locator('#paper-marking').selectOption('shape');
    await expect(page.locator('#paper-projection-note')).toHaveCount(0);
    await page.locator('#paper-order').selectOption('random');
    await expect(page.locator('#paper-projection-note')).toContainText('orden del cuestionario');
    await page.locator('#paper-images').uncheck();
    await page.locator('#paper-generate').click();
    await expect(dialog).toHaveCount(0);
    const [call] = await page.evaluate(() => window.__paper);
    expect(call[0]).toBe('q1');
    expect(call[1]).toMatchObject({ order: 'random', marking: 'shape', images: false, header: true });
    // Segunda vez: el diálogo vuelve con lo elegido.
    await select.selectOption('paper-template');
    await expect(page.locator('#paper-marking')).toHaveValue('shape');
    await expect(page.locator('#paper-images')).not.toBeChecked();
});

test('exportar: Moodle y el desplegable llaman a la función de cada formato', async ({ page }) => {
    await mockBackend(page);
    await openCreate(page);
    await page.evaluate(() => {
        window.__exports = [];
        window.downloadMoodleXml = id => window.__exports.push(['moodle', id]);
        window.downloadPdf = (id, o) => window.__exports.push(['pdf', id, o]);
        window.downloadDocx = (id, o) => window.__exports.push(['docx', id, o]);
        window.downloadOdt = (id, o) => window.__exports.push(['odt', id, o]);
        window.EduhootScorm.download = (q, v) => window.__exports.push(['scorm', q.id, v]);
    });
    const geo = card(page, 'Geografia');
    const select = geo.locator('select.export-icon__select');
    await expect(select).toHaveAttribute('aria-label', 'Exportar');
    await expect(select.locator('option').first()).toHaveText('Exportar...');
    await expect(select.locator('optgroup')).toHaveCount(5);
    await expect(select.locator('optgroup').first()).toHaveAttribute('label', 'CSV · Moodle');
    await expect(select.locator('optgroup').first().locator('option')).toHaveText(['Descargar CSV', 'Exportar XML (Moodle)']);
    await select.selectOption('moodle');
    await select.selectOption('pdf-random-no-answers');
    await expect(select).toHaveValue('');
    await select.selectOption('docx-no-images');
    await select.selectOption('odt-normal');
    await select.selectOption('scorm-2004');
    expect(await page.evaluate(() => window.__exports)).toEqual([
        ['moodle', 'q1'],
        ['pdf', 'q1', { includeAnswers: false, shuffleQuestions: true, shuffleAnswers: true }],
        ['docx', 'q1', { includeAnswers: true, includeImages: false }],
        ['odt', 'q1', { includeAnswers: true, includeImages: true }],
        ['scorm', 'q1', '2004']
    ]);
});

test('gameNamesData del servidor vuelve a pedir la biblioteca y las etiquetas', async ({ page }) => {
    const { calls, state } = await mockBackend(page);
    await openCreate(page);
    state.quizzes = [library[0]];
    const before = calls.quizQueries.length;
    await page.evaluate(() => window.__serverEmit('gameNamesData', []));
    await expect(cards(page)).toHaveCount(1);
    expect(calls.quizQueries.length).toBe(before + 1);
});

test('cambiar de idioma traduce las tarjetas y las carpetas', async ({ page }) => {
    await mockBackend(page, { tags: ['socials'] });
    await openCreate(page);
    await page.locator('#lang-select').selectOption('en');
    // Las tarjetas se repintan cuando el servidor responde a requestDbNames.
    expect(await page.evaluate(() => window.__emits.filter(n => n === 'requestDbNames').length)).toBeGreaterThan(0);
    await page.evaluate(() => window.__serverEmit('gameNamesData', []));
    await expect(card(page, 'Geografia').locator('.game-actions > button.btn-primary')).toHaveText('▶️');
    await expect(page.locator('#title')).toHaveText('Create and launch your EduHoot');
    await expect(page.locator('#tag-mode-toggle')).toHaveText('Match all tags');
    await expect(page.locator('#game-count')).toHaveText(/^3 /);
});

// ---------- Importación ----------

test('subir CSV: sin archivo avisa; con archivo envía nombre y token y ofrece jugar', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('anonOwnerToken', 'tok1'));
    const { calls } = await mockBackend(page);
    await openCreate(page);
    await page.locator('#csv-import summary').click();
    // El input es «required»: se envía el formulario a mano para ver el aviso.
    await page.evaluate(() => document.getElementById('csv-form').requestSubmit ? document.getElementById('csv-form').dispatchEvent(new Event('submit', { cancelable: true })) : null);
    await expect(page.locator('#csv-status')).toHaveText('Selecciona un archivo.');

    await page.locator('#csv-file').setInputFiles({ name: 'q.csv', mimeType: 'text/csv', buffer: Buffer.from('tipo;pregunta\n') });
    await page.locator('#csv-name').fill('  Nou  ');
    await page.locator('#csv-form button[type="submit"]').click();
    await expect(page.locator('#csv-status')).toHaveText('Importado: Nou (3) 👁️ Ver✏️ Editar▶️ Jugar');
    expect(calls.uploads[0]).toContain('name="name"\r\n\r\nNou');
    expect(calls.uploads[0]).toContain('name="ownerToken"\r\n\r\ntok1');
    await expect(page.locator('#csv-name')).toHaveValue('');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('localQuizzes')))).toEqual(['n1']);
    // Opciones tras importar, en este orden: ver, editar y jugar, con su emoticono y la tipografía de la página.
    await expect(page.locator('#csv-status .status-actions > *')).toHaveText(['👁️ Ver', '✏️ Editar', '▶️ Jugar']);
    await expect(page.locator('#csv-view-quiz')).toHaveAttribute('href', 'quiz/?id=n1');
    // El emoticono va separado del texto.
    await expect(page.locator('#csv-view-quiz')).toHaveCSS('column-gap', '6px');
    expect(await page.locator('#csv-status button').first().evaluate(el => getComputedStyle(el).fontFamily)).toContain('Raleway');
    await page.locator('#csv-edit-quiz').click();
    await expect(page).toHaveURL(/\/create\/quiz-creator\/\?id=n1$/);
});

test('subir CSV: el botón «Jugar» abre la partida', async ({ page }) => {
    await mockBackend(page, { user: TEACHER });
    await openCreate(page);
    await page.locator('#csv-import summary').click();
    await page.locator('#csv-file').setInputFiles({ name: 'q.csv', mimeType: 'text/csv', buffer: Buffer.from('tipo;pregunta\n') });
    await page.locator('#csv-form button[type="submit"]').click();
    await page.locator('#csv-status button', { hasText: 'Jugar' }).click();
    await expect(page).toHaveURL(/\/host\/\?id=n1$/);
});

test('subir CSV con error del servidor', async ({ page }) => {
    await mockBackend(page, { uploadError: 'CSV mal format' });
    await openCreate(page);
    await page.locator('#csv-import summary').click();
    await page.locator('#csv-file').setInputFiles({ name: 'q.csv', mimeType: 'text/csv', buffer: Buffer.from('x') });
    await page.locator('#csv-form button[type="submit"]').click();
    await expect(page.locator('#csv-status')).toHaveText('CSV mal format');
});

test('importar Kahoot: URL o ID, visibilidad y botones de jugar/editar', async ({ page }) => {
    const { calls } = await mockBackend(page);
    await openCreate(page);
    await page.locator('#csv-import summary').click();
    await page.locator('#kahoot-url').fill('https://create.kahoot.it/details/abc');
    await page.locator('#kahoot-visibility').selectOption('unlisted');
    await page.locator('#kahoot-form button[type="submit"]').click();
    await expect(page.locator('#kahoot-status')).toHaveText('Importado: Kahoot (4) 👁️ Ver✏️ Editar▶️ Jugar');
    expect(calls.kahoot[0]).toMatchObject({ url: 'https://create.kahoot.it/details/abc', visibility: 'unlisted' });
    expect(calls.kahoot[0].ownerToken).toMatch(/^[0-9a-f]{32}$/);
    await expect(page.locator('#kahoot-form button[type="submit"]')).toBeEnabled();
    expect(await page.evaluate(() => window.__emits.includes('requestDbNames'))).toBe(true);

    await page.locator('#kahoot-url').fill('abc-123');
    await page.locator('#kahoot-form button[type="submit"]').click();
    await expect.poll(() => calls.kahoot.length).toBe(2);
    expect(calls.kahoot[1]).toMatchObject({ id: 'abc-123' });
    expect(calls.kahoot[1].url).toBeUndefined();

    await expect(page.locator('#kahoot-status .status-actions > *')).toHaveText(['👁️ Ver', '✏️ Editar', '▶️ Jugar']);
    await expect(page.locator('#kahoot-view-quiz')).toHaveAttribute('href', 'quiz/?id=k1');
    await page.locator('#kahoot-edit-quiz').click();
    await expect(page).toHaveURL(/\/create\/quiz-creator\/\?id=k1$/);
});

test('importar Kahoot con error', async ({ page }) => {
    await mockBackend(page, { kahootError: 'No és públic' });
    await openCreate(page);
    await page.locator('#csv-import summary').click();
    await page.locator('#kahoot-url').fill('x');
    await page.locator('#kahoot-form button[type="submit"]').click();
    await expect(page.locator('#kahoot-status')).toHaveText('No és públic');
});

// ---------- Generador IA ----------

test('IA: el prompt recoge los campos, idioma propio, tipos y modo documentos', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('eduhoot-ia-layout', 'full'));
    await mockBackend(page);
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    await expect(page.locator('#ia-prompt')).toHaveText('El prompt aparecerá aquí...');
    await page.locator('#ia-nivel').fill('2º ESO');
    await page.locator('#ia-tema').fill('Energia');
    await expect(page.locator('#ia-idioma-custom')).toBeHidden();
    await page.locator('#ia-idioma').selectOption('otro');
    await expect(page.locator('#ia-idioma-custom')).toBeVisible();
    await page.locator('#ia-idioma-custom').fill('Euskera');
    await page.locator('#ia-num').fill('7');
    await page.locator('#ia-extra').fill('Curt');
    await page.locator('#ia-type-quiz').uncheck();
    await page.locator('#ia-type-tf').check();
    await page.locator('#ia-type-numeric').check();
    await page.locator('#ia-type-matching').check();
    await page.locator('#ia-type-order').check();
    await page.locator('#ia-type-poll').check();
    await page.locator('#ia-generate').click();
    const prompt = JSON.parse(await page.locator('#ia-prompt').textContent());
    expect(prompt).toMatchObject({
        nivel: '2º ESO', tema: 'Energia', idioma: 'Euskera', numero_preguntas: 7,
        tipos: ['true-false', 'numeric', 'matching', 'order', 'poll'], usar_documentos: false, generar_imagenes_svg: false, instrucciones: 'Curt'
    });
    expect(prompt.notas.some(n => n.includes("déjala VACÍA"))).toBe(true);
    expect(prompt.notas.some(n => n.includes('Tipo matching') && n.includes('->'))).toBe(true);
    expect(prompt.notas.some(n => n.includes('Tipo order') && n.includes('ORDEN CORRECTO'))).toBe(true);
    expect(prompt.notas.some(n => n.includes('Tipo poll'))).toBe(true);

    // Modo documentos: oculta el tema, enseña la pista y se recuerda.
    await expect(page.locator('#ia-docs-hint')).toBeHidden();
    await page.locator('#ia-use-docs').check();
    await expect(page.locator('#ia-docs-hint')).toBeVisible();
    await expect(page.locator('#ia-tema')).toBeDisabled();
    await expect(page.locator('#ia-tema')).toHaveValue('');
    await page.locator('#ia-generate').click();
    expect(JSON.parse(await page.locator('#ia-prompt').textContent())).toMatchObject({ tema: '', usar_documentos: true });
    expect(await page.evaluate(() => localStorage.getItem('eduh_ia_use_docs'))).toBe('1');

    // Volver a «Español» oculta y vacía el idioma propio.
    await page.locator('#ia-idioma').selectOption('Español');
    await expect(page.locator('#ia-idioma-custom')).toBeHidden();
    await expect(page.locator('#ia-idioma-custom')).toHaveValue('');
    // Las imágenes SVG solo se ofrecen con sesión.
    await expect(page.locator('#ia-gen-svg-wrap')).toBeHidden();
});

test('IA con sesión: opción de imágenes SVG en el prompt', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('eduhoot-ia-layout', 'full'));
    await mockBackend(page, { user: TEACHER });
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    await expect(page.locator('#ia-gen-svg-wrap')).toBeVisible();
    await page.locator('#ia-gen-svg').check();
    await page.locator('#ia-generate').click();
    const prompt = JSON.parse(await page.locator('#ia-prompt').textContent());
    expect(prompt.generar_imagenes_svg).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem('eduh_ia_gen_svg'))).toBe('1');
});

const IA_CSV = [
    'tipo;pregunta;r1;r2;r3;r4;tiempo;correcta;imagen;video;texto;numero;tolerancia',
    'quiz;Capital?;París;Roma;;;20;1;https://upload.wikimedia.org/x.png;;;;',
    'multiple;Primers?;2;4;5;;20;1,3;;;;;',
    'short-answer;Ciutat?;;;;;20;;;;Madrid|Barcelona;;',
    'numeric;Pi?;;;;;20;;;;;3,14;0,01',
    'matching;Països?;;;;;20;;;;España->Madrid|Francia->París;;',
    'order;Cicle?;;;;;20;;;;Larva|Pupa|Mariposa;;',
    'poll;Color?;Roig;Blau;;;20;;;;;;'
].join('\n');

test('IA: vista previa conserva las imágenes con URL (avisa) y marca las correctas', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('eduhoot-ia-layout', 'full'));
    await mockBackend(page);
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    await page.locator('#ia-preview').click();
    await expect(page.locator('#ia-preview-box')).toBeVisible();
    await expect(page.locator('#ia-preview-content')).toHaveText('Pega primero el CSV.');

    await page.locator('#ia-csv').fill(IA_CSV);
    await page.locator('#ia-preview').click();
    await expect(page.locator('#ia-keep-urls')).toBeChecked();
    await expect(page.locator('#ia-csv')).toHaveValue(/upload\.wikimedia\.org\/x\.png/);
    await expect(page.locator('#ia-image-notice')).toHaveText(/Imágenes con URL externa conservadas: 1\./);
    const qs = page.locator('#ia-preview-content .ia-preview__q');
    await expect(qs.locator('.ia-preview__qtitle')).toHaveText(['1. Capital?', '2. Primers?', '3. Ciutat?', '4. Pi?', '5. Països?', '6. Cicle?', '7. Color?']);
    await expect(qs.nth(0).locator('.ia-preview__answer')).toHaveText(['✓París', '•Roma']);
    await expect(qs.nth(0).locator('.ia-preview__answer.is-correct')).toHaveText(['✓París']);
    await expect(qs.nth(1).locator('.ia-preview__answer.is-correct')).toHaveText(['✓2', '✓5']);
    await expect(qs.nth(2).locator('.ia-preview__answer')).toHaveText(['✓Madrid', '✓Barcelona']);
    await expect(qs.nth(3).locator('.ia-preview__answer')).toHaveText(['✓3,14 ± 0,01']);
    await expect(qs.nth(4).locator('.ia-preview__answer')).toHaveText(['✓España → Madrid', '✓Francia → París']);
    await expect(qs.nth(5).locator('.ia-preview__answer')).toHaveText(['✓1. Larva', '✓2. Pupa', '✓3. Mariposa']);
    await expect(qs.nth(6).locator('.ia-preview__answer')).toHaveText(['•Roig', '•Blau']);
});

test('IA: descargar CSV añade la cabecera; vacío avisa', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('eduhoot-ia-layout', 'full'));
    await mockBackend(page);
    const dialogs = collectDialogs(page);
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    await page.locator('#ia-download').click();
    await expect.poll(() => dialogs).toEqual(['No hay nada que guardar.']);
    await page.locator('#ia-csv').fill('quiz;Capital?;París;Roma;;;20;1;;;;;');
    const download = page.waitForEvent('download');
    await page.locator('#ia-download').click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('quiz.csv');
    const text = require('fs').readFileSync(await file.path(), 'utf8');
    expect(text).toBe('﻿Tipo;Pregunta;R1;R2;R3;R4;Tiempo;Correcta;URL Imagen;Video;Texto;Numero;Tolerancia\nquiz;Capital?;París;Roma;;;20;1;;;;;');
});

test('IA: abrir un CSV lo carga en el cuadro', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('eduhoot-ia-layout', 'full'));
    await mockBackend(page);
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    await page.locator('#ia-csv-file').setInputFiles({ name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from('quiz;Hola?;a;b;;;20;1;;;;;') });
    await expect(page.locator('#ia-csv')).toHaveValue('quiz;Hola?;a;b;;;20;1;;;;;');
});

test('IA: importar el CSV con etiquetas de nivel, tema e idioma, y editar en el creador', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('eduhoot-ia-layout', 'full'));
    const { calls } = await mockBackend(page);
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    await page.locator('#ia-upload').click();
    await expect(page.locator('#ia-status')).toHaveText('Selecciona un archivo CSV.');
    await expect(page.locator('#ia-edit')).toBeDisabled();

    await page.locator('#ia-name').fill('Energia IA');
    await page.locator('#ia-nivel').fill('2º ESO, 3º ESO');
    await page.locator('#ia-tema').fill('Energia; Calor');
    await page.locator('#ia-csv').fill(IA_CSV);
    await page.locator('#ia-upload').click();
    await expect(page.locator('#ia-status .status-actions > *')).toHaveText(['👁️ Ver', '✏️ Editar', '▶️ Jugar', 'Ir a la biblioteca']);
    await expect(page.locator('#ia-view-quiz')).toHaveAttribute('href', /^quiz\/\?id=/);
    await expect(page.locator('#ia-go-library')).toBeVisible();
    const body = calls.uploads[0];
    expect(body).toContain('name="name"\r\n\r\nEnergia IA');
    // El fichero lleva el nombre del quiz, no «ia.csv».
    expect(body).toContain('filename="energia-ia.csv"');
    const tags = [...body.matchAll(/name="tags"\r\n\r\n([^\r]*)/g)].map(m => m[1]);
    expect(tags).toEqual(['2-eso', 'energia', 'calor', 'espanol']);
    // Por defecto se conservan las imágenes con URL.
    expect(body).toContain('https://upload.wikimedia.org/x.png');
    await expect(page.locator('#ia-edit')).toBeEnabled();
    await page.locator('#ia-edit').click();
    await expect(page).toHaveURL(/\/create\/quiz-creator\/\?id=n1$/);
});

test('IA: sin «Conservar imágenes con URL» se quitan al subir, con aviso, y el cuadro conserva las URL', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('eduhoot-ia-layout', 'full'));
    const { calls } = await mockBackend(page);
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    await page.locator('#ia-name').fill('Sin imágenes');
    await page.locator('#ia-tema').fill('Energia');
    await page.locator('#ia-csv').fill(IA_CSV);
    await page.locator('#ia-keep-urls').uncheck();
    await page.locator('#ia-upload').click();
    await expect(page.locator('#ia-status')).toContainText('Importado');
    await expect(page.locator('#ia-image-notice')).toHaveText(/Imágenes con URL externa quitadas: 1\./);
    expect(calls.uploads[0]).not.toContain('wikimedia');
    // El cuadro no se reescribe: al volver a marcar la casilla, las URL siguen ahí.
    await expect(page.locator('#ia-csv')).toHaveValue(/upload\.wikimedia\.org\/x\.png/);
    await page.locator('#ia-keep-urls').check();
    await expect(page.locator('#ia-image-notice')).toHaveCount(0);
    await page.locator('#ia-upload').click();
    await expect(page.locator('#ia-image-notice')).toHaveText(/conservadas: 1\./);
    expect(calls.uploads[1]).toContain('https://upload.wikimedia.org/x.png');
});

test('IA: la casilla de conservar imágenes con URL se recuerda', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('eduhoot-ia-layout', 'full'));
    await mockBackend(page);
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    await page.locator('#ia-keep-urls').uncheck();
    await page.reload();
    await page.locator('#ia-box > summary').click();
    await expect(page.locator('#ia-keep-urls')).not.toBeChecked();
});

test('IA: una URL con «;» sin comillas no desplaza las columnas ni se pierde', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('eduhoot-ia-layout', 'full'));
    const { calls } = await mockBackend(page);
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    await page.locator('#ia-name').fill('Con punto y coma');
    await page.locator('#ia-tema').fill('Mapas');
    await page.locator('#ia-csv').fill('quiz;Capital?;París;Roma;;;20;1;https://example.org/i.php?id=3;x=1;;;;');
    await page.locator('#ia-upload').click();
    await expect(page.locator('#ia-status')).toContainText('Importado');
    expect(calls.uploads[0]).toContain('https://example.org/i.php?id=3;x=1');
    await page.locator('#ia-keep-urls').uncheck();
    await page.locator('#ia-upload').click();
    await expect(page.locator('#ia-image-notice')).toHaveText(/quitadas: 1\./);
    // La URL entera sale de la columna: no queda el trozo tras el «;».
    expect(calls.uploads[1]).not.toContain('x=1');
});

test('IA: sin nombre o sin etiquetas no se sube y avisa', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('eduhoot-ia-layout', 'full'));
    const { calls } = await mockBackend(page);
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    await page.locator('#ia-csv').fill(IA_CSV);
    const aviso = 'Pon un nombre al cuestionario y al menos una etiqueta (nivel o tema).';

    // Ni nombre ni etiquetas (el idioma por defecto no cuenta como etiqueta).
    await page.locator('#ia-upload').click();
    await expect(page.locator('#ia-status')).toHaveText(aviso);

    // Con nombre pero sin nivel ni tema.
    await page.locator('#ia-name').fill('Solo nombre');
    await page.locator('#ia-upload').click();
    await expect(page.locator('#ia-status')).toHaveText(aviso);

    // Con tema pero sin nombre.
    await page.locator('#ia-name').fill('   ');
    await page.locator('#ia-tema').fill('Energia');
    await page.locator('#ia-upload').click();
    await expect(page.locator('#ia-status')).toHaveText(aviso);
    expect(calls.uploads).toHaveLength(0);

    // Con nombre y un nivel basta.
    await page.locator('#ia-name').fill('Con nivel');
    await page.locator('#ia-tema').fill('');
    await page.locator('#ia-nivel').fill('1º ESO');
    await page.locator('#ia-upload').click();
    await expect(page.locator('#ia-status')).toContainText('Importado');
    expect(calls.uploads).toHaveLength(1);
});

test('quiz nuevo desde CSV: con sesión sale público y con copia; sin sesión, privado (issue #39)', async ({ page }) => {
    const { calls } = await mockBackend(page, { user: TEACHER });
    await openCreate(page);
    await page.locator('#csv-import summary').click();
    await expect(page.locator('#csv-public-notice')).toContainText('Públicos, con copia permitida');
    await page.locator('#csv-file').setInputFiles({ name: 'q.csv', mimeType: 'text/csv', buffer: Buffer.from('tipo;pregunta\n') });
    await page.locator('#csv-form button[type="submit"]').click();
    await expect(page.locator('#csv-status')).toContainText('Importado');
    expect(calls.uploads[0]).toContain('name="visibility"\r\n\r\npublic');
    expect(calls.uploads[0]).toContain('name="allowClone"\r\n\r\ntrue');
});

test('quiz nuevo desde CSV sin sesión: privado, sin copia y sin el aviso de público', async ({ page }) => {
    const { calls } = await mockBackend(page);
    await openCreate(page);
    await page.locator('#csv-import summary').click();
    await expect(page.locator('#csv-public-notice')).toHaveCount(0);
    await page.locator('#csv-file').setInputFiles({ name: 'q.csv', mimeType: 'text/csv', buffer: Buffer.from('tipo;pregunta\n') });
    await page.locator('#csv-form button[type="submit"]').click();
    await expect(page.locator('#csv-status')).toContainText('Importado');
    expect(calls.uploads[0]).toContain('name="visibility"\r\n\r\nprivate');
    expect(calls.uploads[0]).toContain('name="allowClone"\r\n\r\nfalse');
});

// ---------- Cuenta y administración ----------

test('cuenta: modal de preferencias, estado, nombre visible y cerrar', async ({ page }) => {
    const { calls } = await mockBackend(page, { user: TEACHER });
    await openCreate(page);
    await page.locator('#open-account').click();
    await expect(page.locator('#auth-modal')).toBeVisible();
    await expect(page.locator('body')).toHaveClass(/modal-open/);
    await expect(page.locator('#auth-status')).toHaveText('teacher@example.invalid · Profe (editor)');
    await expect(page.locator('#auth-status')).not.toHaveClass(/pill-muted/);
    await expect(page.locator('#auth-nick')).toBeFocused();
    await expect(page.locator('#user-admin')).toBeHidden();

    await page.locator('#auth-nick').fill('  Nou nom ');
    await page.locator('#auth-save-nick').click();
    await expect(page.locator('#account-message')).toHaveText('Nombre visible actualizado.');
    expect(calls.profile).toEqual([{ nickname: 'Nou nom' }]);

    await page.keyboard.press('Escape');
    await expect(page.locator('#auth-modal')).toBeHidden();
    await expect(page.locator('body')).not.toHaveClass(/modal-open/);
    await page.locator('#open-account').click();
    await page.locator('#auth-modal-close').click();
    await expect(page.locator('#auth-modal')).toBeHidden();
});

test('preferencias de admin: horas que se conserva el informe de partida (24 por defecto, validadas)', async ({ page }) => {
    const { calls } = await mockBackend(page, { user: ADMIN });
    await openCreate(page);
    await page.locator('#open-account').click();
    await expect(page.locator('#admin-report-ttl')).toHaveValue('24');
    await page.locator('#admin-report-ttl').fill('48');
    await page.locator('#admin-report-ttl-save').click();
    await expect(page.locator('#admin-report-ttl-status')).toHaveText('Guardado.');
    expect(calls.reportTtl).toEqual([{ reportTtlHours: 48 }]);
    await page.locator('#admin-report-ttl').fill('500');
    await page.locator('#admin-report-ttl-save').click();
    await expect(page.locator('#admin-report-ttl-status')).toContainText('entre 1 i 168');
});

test('preferencias: quien no es admin no ve ni pide el ajuste de informes', async ({ page }) => {
    const { calls } = await mockBackend(page, { user: TEACHER });
    await openCreate(page);
    await page.locator('#open-account').click();
    await expect(page.locator('#admin-report-ttl')).toBeHidden();
    expect(calls.reportTtl).toEqual([]);
});

test('cuenta: el modal de preferencias es legible, accesible y no se solapa con el distintivo', async ({ page }) => {
    await mockBackend(page, { user: ADMIN });
    await openCreate(page);
    await page.locator('#open-account').click();
    const modal = page.locator('#auth-modal');
    await expect(modal).toBeVisible();
    // Accesible: el cuadro se nombra con su título.
    await expect(modal).toHaveAttribute('aria-labelledby', 'auth-modal-title');
    await expect(page.locator('#auth-modal-title')).toHaveText('Preferencias');
    // Fondo opaco (no se ve la página a través del cuadro).
    const bg = await page.locator('#auth-panel').evaluate(el => getComputedStyle(el).backgroundColor);
    expect(bg).toMatch(/^rgb\(/);
    // La casilla conserva su tamaño y va pegada a su texto; los botones llevan el texto centrado.
    const box = await page.locator('#admin-import-quizzes-replace').boundingBox();
    expect(box.width).toBeLessThanOrEqual(24);
    const labelText = await page.locator('#admin-import-quizzes-replace + span').boundingBox();
    expect(labelText.x - (box.x + box.width)).toBeLessThanOrEqual(16);
    await expect(page.locator('#admin-export-quizzes')).toHaveCSS('justify-content', 'center');
    // «Cerrar» va a sota del panell, centrat, i tot cap dins de la finestra.
    const close = await page.locator('#auth-modal-close').boundingBox();
    const panel = await page.locator('#auth-panel').boundingBox();
    expect(close.y).toBeGreaterThanOrEqual(panel.y + panel.height - 1);
    expect(Math.abs((close.x + close.width / 2) - (panel.x + panel.width / 2))).toBeLessThanOrEqual(2);
    const content = await page.locator('#auth-modal .modal__content').boundingBox();
    expect(content.y).toBeGreaterThanOrEqual(0);
    expect(content.y + content.height).toBeLessThanOrEqual(page.viewportSize().height);
    // Al cerrar, el foco vuelve al botón «Preferencias».
    await page.keyboard.press('Escape');
    await expect(page.locator('#open-account')).toBeFocused();
});

test('«Sólo mis cuestionarios» se recuerda durante la sesión del navegador', async ({ page }) => {
    const { calls } = await mockBackend(page, { user: TEACHER });
    await openCreate(page);
    // Por defecto, al entrar con sesión está marcado.
    await expect(page.locator('#filter-mine')).toBeChecked();
    await page.locator('#filter-mine').uncheck();
    await expect.poll(() => calls.quizQueries[calls.quizQueries.length - 1].includes('mine=1')).toBe(false);

    // Al volver a la biblioteca en la misma sesión sigue sin marcar y no pide mine=1.
    calls.quizQueries.length = 0;
    await page.reload();
    await expect(page.locator('#filter-info')).toBeVisible();
    await expect(page.locator('#filter-mine')).not.toBeChecked();
    await expect.poll(() => calls.quizQueries.length).toBeGreaterThan(0);
    expect(calls.quizQueries.some(q => q.includes('mine=1'))).toBe(false);

    // Y si se marca, también se recuerda.
    await page.locator('#filter-mine').check();
    await page.reload();
    await expect(page.locator('#filter-mine')).toBeChecked();
});

test('admin: panel visible, importar sin archivo, migrar imágenes, importar públicas y exportar', async ({ page }) => {
    const { calls } = await mockBackend(page, { user: ADMIN, importPublic: true });
    await openCreate(page);
    await page.locator('#open-account').click();
    await expect(page.locator('#user-admin')).toBeVisible();
    await expect(page.locator('#auth-status')).toHaveText('admin@example.invalid (admin)');

    await page.locator('#admin-import-quizzes').click();
    await expect(page.locator('#admin-import-quizzes-status')).toHaveText('Selecciona un archivo JSON.');

    await page.locator('#admin-mirror-kahoot-images').click();
    await expect(page.locator('#admin-mirror-kahoot-status')).toHaveText('Migración iniciada. Revisa los logs del servidor.');
    await expect(page.locator('#admin-mirror-kahoot-images')).toBeEnabled();

    await expect(page.locator('#admin-import-public-wrap')).toBeVisible();
    await page.locator('#admin-import-public-btn').click();
    await expect(page.locator('#admin-import-public-status')).toHaveText('Importación completada: 3 / 5 (2 ya existían)');
    expect(calls.admin).toEqual(['/api/admin/mirror-kahoot-images', '/api/admin/import-public-activities']);

    await page.locator('#admin-export-quizzes').click();
    await expect(page).toHaveURL(/\/api\/admin\/quizzes\/export$/);
});

test('sin sesión y con Authentik: aviso «Nuevo en EduHoot» y error de login por URL', async ({ page }) => {
    await mockBackend(page, { authentik: true });
    await page.goto('/create/?lang=es&authentik=error');
    await expect(page.locator('#new-user-signin')).toBeVisible();
    await expect(page.locator('#auth-message')).toHaveText('Error al iniciar sesión.');
    await expect(page).toHaveURL(/\/create\/\?lang=es$/);
    await expect(page.locator('#auth-status')).toHaveText('No has iniciado sesión');
});

test('el logo de EduHoot va delante del título «Crea y lanza tu EduHoot»', async ({ page }) => {
    await mockBackend(page);
    await openCreate(page);
    const logo = page.locator('#title .title-logo');
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute('src', '/icons/logo.svg');
    const t = await page.evaluate(() => {
        const l = document.querySelector('#title .title-logo').getBoundingClientRect();
        const s = document.querySelector('#title span').getBoundingClientRect();
        return { logoRight: l.right, textLeft: s.left, logoMid: l.top + l.height / 2, textMid: s.top + s.height / 2 };
    });
    expect(t.logoRight).toBeLessThanOrEqual(t.textLeft + 1);
    expect(Math.abs(t.logoMid - t.textMid)).toBeLessThanOrEqual(6);
});

test('paginador de la biblioteca: barra flotante abajo cuando el paginador de abajo no se ve', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 700 });
    const many = Array.from({ length: 13 }, (_, i) => quiz('f' + i, 'Quiz ' + String(i).padStart(2, '0'), { ownerId: TEACHER.id, createdAt: '2026-01-' + String(i + 1).padStart(2, '0') + 'T00:00:00Z' }));
    await mockBackend(page, { user: TEACHER, quizzes: many });
    await openCreate(page);
    const fixed = page.locator('#library-pagination-fixed');
    // Con el paginador de abajo a la vista, la barra flotante no aparece.
    await page.locator('#library-pagination').scrollIntoViewIfNeeded();
    await expect(fixed).not.toHaveClass(/is-visible/);
    // Arriba del todo, el paginador de abajo no se ve: aparece la barra flotante.
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(fixed).toHaveClass(/is-visible/);
    await fixed.locator('#library-pagination-fixed-next').click();
    await expect(page.locator('#library-pagination-info option:checked')).toHaveText('Página 2 de 3');
    // El selector «Por página» también se puede usar desde la barra flotante.
    await fixed.locator('#library-page-size-fixed').selectOption('12');
    await expect(cards(page)).toHaveCount(12);
    await expect(page.locator('#library-page-size')).toHaveValue('12');
    // Al bajar al paginador de abajo, la barra flotante se oculta.
    await page.locator('#library-pagination').scrollIntoViewIfNeeded();
    await expect(fixed).not.toHaveClass(/is-visible/);
});
test('la página se elige en el desplegable «Página X de Y», abajo', async ({ page }) => {
    const many = Array.from({ length: 13 }, (_, i) => quiz('d' + i, 'Quiz ' + String(i).padStart(2, '0'), { createdAt: '2026-01-' + String(i + 1).padStart(2, '0') + 'T00:00:00Z' }));
    await mockBackend(page, { quizzes: many });
    await openCreate(page);
    await page.locator('#library-pagination-info').selectOption('3');
    await expect(cards(page)).toHaveCount(1);
    await expect(page.locator('#library-pagination-info option:checked')).toHaveText('Página 3 de 3');
    await page.locator('#library-pagination-info').selectOption('1');
    await expect(cards(page)).toHaveCount(6);
    await expect(page.locator('#library-pagination-info option:checked')).toHaveText('Página 1 de 3');
});

// ---------- Generador IA: vistas y ayudas (NT26) ----------

test('IA: por defecto es el asistente; exige nombre y nivel y recorre los tres pasos', async ({ page }) => {
    await mockBackend(page);
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    await expect(page.locator('#ia-layout-wizard')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#ia-name')).toBeVisible();
    // «Siguiente» está en la barra inferior del asistente; «Más opciones» se despliega con las casillas en vertical.
    await expect(page.locator('.ia-nav #ia-generate')).toHaveText('Siguiente →');
    await page.locator('.ia-more > summary').click();
    const docs = await page.locator('#ia-use-docs').boundingBox();
    const keep = await page.locator('.ia-more .checkbox-inline').nth(1).boundingBox().catch(() => null);
    if (keep) expect(keep.y).toBeGreaterThan(docs.y + docs.height - 1);
    await page.locator('.ia-more > summary').click();
    await expect(page.locator('#ia-csv')).toBeHidden();
    // Sin nombre no avanza y el foco va al nombre.
    await page.locator('#ia-generate').click();
    await expect(page.locator('#ia-step-error')).toHaveText('Escribe el nombre del cuestionario.');
    await expect(page.locator('#ia-name')).toBeFocused();
    await page.locator('#ia-name').fill('Capitales');
    await page.locator('#ia-generate').click();
    await expect(page.locator('#ia-step-error')).toHaveText('Escribe al menos el nivel o el tema.');
    await expect(page.locator('#ia-nivel')).toBeFocused();
    await page.locator('#ia-nivel').fill('1º ESO');
    await page.locator('#ia-generate').click();
    // Paso 2: prompt
    await expect(page.locator('#ia-prompt')).toContainText('"nivel": "1º ESO"');
    await expect(page.locator('#ia-name')).toBeHidden();
    await expect(page.locator('#ia-copy')).toBeVisible();
    await page.locator('#ia-next').click();
    // Paso 3: CSV y subida
    await expect(page.locator('#ia-csv')).toBeVisible();
    await expect(page.locator('#ia-upload')).toBeVisible();
    await expect(page.locator('#ia-prompt')).toBeHidden();
    await page.locator('#ia-back').click();
    await expect(page.locator('#ia-prompt')).toBeVisible();
    await page.locator('#ia-back').click();
    await expect(page.locator('#ia-name')).toHaveValue('Capitales');
});

test('IA: la vista elegida se recuerda en el navegador; con sesión, también en la cuenta', async ({ page }) => {
    await mockBackend(page, { user: TEACHER });
    const saved = { iaLayout: 'full' };
    const patches = [];
    await page.route('**/api/auth/preferences', route => {
        if (route.request().method() === 'PATCH') {
            const body = route.request().postDataJSON();
            patches.push(body);
            saved.iaLayout = body.iaLayout;
            return route.fulfill({ json: { ok: true, iaLayout: body.iaLayout } });
        }
        return route.fulfill({ json: saved });
    });
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    // La cuenta manda sobre el valor por defecto.
    await expect(page.locator('#ia-layout-full')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#ia-csv')).toBeVisible();
    await page.locator('#ia-layout-wizard').click();
    await expect(page.locator('#ia-layout-wizard')).toHaveAttribute('aria-pressed', 'true');
    expect(patches).toEqual([{ iaLayout: 'wizard' }]);
    expect(await page.evaluate(() => localStorage.getItem('eduhoot-ia-layout'))).toBe('wizard');
    await page.reload();
    await page.locator('#ia-box > summary').click();
    await expect(page.locator('#ia-layout-wizard')).toHaveAttribute('aria-pressed', 'true');
});

test('IA: cada vista seleccionada tiene su color', async ({ page }) => {
    await mockBackend(page);
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    const bg = (id, color) => expect(page.locator(id)).toHaveCSS('background-color', color);
    await bg('#ia-layout-wizard', 'rgb(253, 188, 75)');
    await page.locator('#ia-layout-full').click();
    await bg('#ia-layout-full', 'rgb(74, 222, 128)');
    // Sin seleccionar, el asistente vuelve al aspecto neutro.
    await bg('#ia-layout-wizard', 'rgba(255, 255, 255, 0.06)');
});

test('IA: todos los controles tienen ayuda emergente (title) en las dos vistas', async ({ page }) => {
    await mockBackend(page, { user: TEACHER });
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    for (const layout of ['wizard', 'full']) {
        await page.locator(`#ia-layout-${layout}`).click();
        // Con todo visible (completa), cada control con id ia-* lleva ayuda, directa o en su etiqueta.
        if (layout !== 'full') continue;
        const missing = await page.evaluate(() => {
            const ids = ['ia-name', 'ia-nivel', 'ia-tema', 'ia-idioma', 'ia-num', 'ia-extra', 'ia-use-docs', 'ia-gen-svg', 'ia-keep-urls', 'ia-generate', 'ia-copy', 'ia-csv', 'ia-open', 'ia-download', 'ia-preview', 'ia-upload', 'ia-edit', 'ia-prompt', 'ia-layout-wizard', 'ia-layout-full']
                .concat(['quiz', 'multiple', 'tf', 'short', 'numeric', 'matching', 'order', 'poll'].map(k => 'ia-type-' + k));
            return ids.filter((id) => {
                const el = document.getElementById(id);
                if (!el) return true;
                const holder = el.title ? el : el.closest('[title]');
                return !holder || !holder.getAttribute('title').trim();
            });
        });
        expect(missing).toEqual([]);
    }
});

// ---------- Importación: ayudas (NT36) ----------

test('Importar: todos los controles tienen ayuda emergente (title)', async ({ page }) => {
    await mockBackend(page, { user: TEACHER });
    await openCreate(page);
    await page.locator('#csv-import summary').click();
    const missing = await page.evaluate(() => {
        const ids = ['csv-file', 'csv-name', 'kahoot-url', 'kahoot-visibility']
            .concat(['#csv-form button[type="submit"]', '#kahoot-form button[type="submit"]']);
        return ids.filter((id) => {
            const el = id.startsWith('#') ? document.querySelector(id) : document.getElementById(id);
            if (!el) return true;
            const holder = el.title ? el : el.closest('[title]');
            return !holder || !holder.getAttribute('title').trim();
        });
    });
    expect(missing).toEqual([]);
});

test('el nombre del quiz ocupa todo el ancho disponible', async ({ page }) => {
    await mockBackend(page);
    await page.setViewportSize({ width: 1400, height: 900 });
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    await page.locator('#csv-import summary').click();
    const wide = (sel, parent) => page.evaluate(([s, p]) => {
        const el = document.querySelector(s).getBoundingClientRect();
        const box = document.querySelector(p).getBoundingClientRect();
        return el.width / box.width;
    }, [sel, parent]);
    for (const layout of ['wizard', 'full']) {
        await page.locator(`#ia-layout-${layout}`).click();
        // Generador: el campo ocupa casi toda la fila.
        expect(await wide('#ia-name', '#ia-box')).toBeGreaterThan(0.85);
        // Importación: el nombre crece hasta llenar la fila junto al archivo y el botón.
        const nameW = await page.locator('#csv-name').evaluate((el) => el.getBoundingClientRect().width);
        expect(nameW).toBeGreaterThan(190);
    }
});

test('«Instrucciones adicionales»: llena el espacio a la derecha (asistente y completa) ', async ({ page }) => {
    await mockBackend(page);
    await page.setViewportSize({ width: 1300, height: 900 });
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    const geo = () => page.evaluate(() => {
        const ta = document.getElementById('ia-extra').getBoundingClientRect();
        const grid = document.querySelector('#ia-box .ia-grid').getBoundingClientRect();
        return { right: Math.abs(ta.right - grid.right) < 30, rows: document.getElementById('ia-extra').rows, w: ta.width / grid.width };
    });
    for (const layout of ['wizard', 'full']) {
        await page.locator(`#ia-layout-${layout}`).click();
        const g = await geo();
        expect(g.right).toBe(true);
        expect(g.w).toBeGreaterThan(0.5);
        expect(g.rows).toBe(3);
    }
});


// ---------- Ayudas emergentes de Generador IA e Importar ----------

test('ayuda emergente: sale la primera vez, por vista en el generador, y «No volver a mostrar» la silencia', async ({ page }) => {
    await mockBackend(page);
    await openCreate(page, '?lang=es', { help: true });
    const dlg = page.locator('.eh-dialog');
    await page.locator('#ia-box > summary').click();
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText('Cómo funciona el generador IA');
    await expect(dlg).toContainText('Asistente');
    await expect(dlg.locator('li')).toHaveCount(3);
    await dlg.locator('button', { hasText: 'Entendido' }).click();
    await expect(dlg).toHaveCount(0);
    // Otra vista: otra ayuda; esta vez se marca «No volver a mostrar».
    await page.locator('#ia-layout-full').click();
    await expect(dlg).toContainText('Avanzado');
    await dlg.getByLabel('No volver a mostrar').check();
    await dlg.locator('button', { hasText: 'Entendido' }).click();
    await page.locator('#ia-layout-wizard').click();   // el asistente ya se vio y no se silenció: vuelve a salir
    await expect(dlg).toContainText('Asistente');
    await page.keyboard.press('Escape');
    await page.locator('#ia-layout-full').click();  // silenciada
    await expect(dlg).toHaveCount(0);
    // El icono «?» la recupera siempre.
    await page.locator('#ia-help').click();
    await expect(dlg).toContainText('Avanzado');
    await page.keyboard.press('Escape');
    // Recordada tras recargar.
    await page.reload();
    await page.locator('#ia-box > summary').click();
    await expect(dlg).toHaveCount(0);
});

test('ayuda emergente de Importar: primera vez, icono «?» y no volver a mostrar', async ({ page }) => {
    await mockBackend(page);
    await openCreate(page, '?lang=es', { help: true });
    const dlg = page.locator('.eh-dialog');
    await page.locator('#csv-import summary').click();
    await expect(dlg).toContainText('Cómo funciona la importación');
    await dlg.getByLabel('No volver a mostrar').check();
    await dlg.locator('button', { hasText: 'Entendido' }).click();
    await page.locator('#csv-import summary').click();
    await page.locator('#csv-import summary').click();
    await expect(dlg).toHaveCount(0);
    await page.locator('#imp-help').click();
    await expect(dlg).toContainText('Cómo funciona la importación');
});


// ---------- W14: pantalla de un quiz (preguntas y respuestas) ----------

test('biblioteca: el botón de ver preguntas abre la pantalla del quiz', async ({ page }) => {
    await mockBackend(page);
    await openCreate(page);
    await card(page, 'Geografia').locator('button[aria-label="Ver las preguntas y las respuestas"]').click();
    await expect(page).toHaveURL(/\/create\/quiz\/\?id=q1$/);
});

test('pantalla del quiz: preguntas con su tipo y las correctas marcadas, y enlaces para volver y editar', async ({ page }) => {
    await mockBackend(page, { user: TEACHER });
    // Por defecto son 6 preguntas por página; con 12 caben las 7 del quiz.
    await page.addInitScript(() => { localStorage.setItem('eduhoot-quiz-view-page-size', '12'); });
    await page.goto('/create/quiz/?id=q1&lang=es');
    await expect(page.locator('#view-name')).toContainText('Geografia');
    // El número del quiz, junto a su nombre.
    await expect(page.locator('#view-number')).toHaveText('#q1');
    await expect(page.locator('#view-number')).toHaveAttribute('title', 'Cuestionario');
    const qs = page.locator('#view-questions .ia-preview__q');
    await expect(qs).toHaveCount(7);
    // Por defecto no se muestran las respuestas; la elección se recuerda en la sesión.
    await expect(page.locator('#viewShowAnswers')).not.toBeChecked();
    await expect(qs.nth(0).locator('.ia-preview__answer')).toHaveCount(0);
    await page.locator('#viewShowAnswers').check();
    await page.reload();
    await expect(page.locator('#viewShowAnswers')).toBeChecked();
    await expect(qs.nth(0).locator('.quiz-view__type')).toHaveText('Respuesta única (1 correcta)');
    await expect(qs.nth(0).locator('.ia-preview__answer.is-correct')).toHaveText(/París/);
    await expect(qs.nth(1).locator('.quiz-view__type')).toHaveText('Respuesta Múltiple');
    await expect(qs.nth(1).locator('.is-correct')).toHaveCount(2);
    await expect(qs.nth(2)).toContainText('Xúquer');
    await expect(qs.nth(3)).toContainText('3.14 ± 0.01');
    await expect(qs.nth(4)).toContainText('Madrid → Espanya');
    await expect(qs.nth(5)).toContainText('2. b');
    await expect(qs.nth(6).locator('.is-correct')).toHaveCount(0);
    await expect(page.locator('#view-back')).toHaveCount(0);
    await expect(page.locator('#view-edit')).toHaveAttribute('href', '/create/quiz-creator/?id=q1');
    await expect(page.locator('#view-play')).toHaveAttribute('href', '/host/?id=q1');
    // Todos los botones de la barra son solo icono, con su ayuda emergente.
    const icons = { 'view-play': '▶️', 'view-solo': '👤', 'view-cards': '🔁', 'view-multi': '👥', 'view-homework': '📑', 'view-edit': '✏️', 'view-clone': '📋', 'view-export': '📤' };
    for (const [id, icon] of Object.entries(icons)) {
        const btn = page.locator('#' + id);
        if (await btn.count() === 0) continue;
        // «Exportar» lleva dentro su desplegable (invisible); el resto es solo el icono.
        if (id === 'view-export') await expect(btn.locator('> span')).toHaveText(icon);
        else await expect(btn).toHaveText(icon);
        await expect(btn).toHaveAttribute('title', /.+/);
    }
    await expect(page.locator('#view-homework')).toHaveAttribute('title', /Crear deber/);
    // Enlaces a las partidas y a los deberes de este quiz (listas filtradas).
    await expect(page.locator('#view-games')).toHaveAttribute('href', /^\/create\/partidas\/\?quizId=q1&quizName=Geografia/);
    await expect(page.locator('#view-homeworks')).toHaveAttribute('href', /^\/create\/homework\/\?quizId=q1&quizName=Geografia/);
    // Solo icono (sin texto), con ayuda emergente, a la derecha de la barra de botones.
    await expect(page.locator('#view-games')).toHaveText('🕹️');
    await expect(page.locator('#view-games')).toHaveAttribute('title', 'Ver las partidas de este cuestionario');
    await expect(page.locator('#view-homeworks')).toHaveAttribute('title', 'Ver los deberes de este cuestionario');
    // Mismos colores de fondo que los botones del menú superior: partidas en verde y deberes en azul.
    await expect(page.locator('#view-games')).toHaveCSS('background-color', 'rgb(27, 95, 62)');
    await expect(page.locator('#view-homeworks')).toHaveCSS('background-color', 'rgb(41, 128, 185)');
    const exportBox = await page.locator('#view-export').boundingBox();
    const gamesBox = await page.locator('#view-games').boundingBox();
    expect(gamesBox.x).toBeGreaterThan(exportBox.x);
});

test('pantalla del quiz: sin permiso no hay «Editar» y un error se muestra con enlace para volver', async ({ page }) => {
    await mockBackend(page, { user: { id: 'u2', email: 'x@example.invalid', role: 'editor' } });
    await page.goto('/create/quiz/?id=q1&lang=es');
    await expect(page.locator('#view-name')).toBeVisible();
    await expect(page.locator('#view-edit')).toHaveCount(0);
    const other = await page.context().newPage();
    await mockBackend(other, { detailStatus: 403 });
    await other.goto('/create/quiz/?id=q1&lang=es');
    await expect(other.locator('#view-error')).toHaveText('No autorizado para ver este quiz.');
    await expect(other.locator('#view-back')).toHaveAttribute('href', '/create/');
});

test('IA: el idioma por defecto es el de la interfaz, ofrece los 10 idiomas y el prompt los tiene en cuenta', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('eduhoot-ia-layout', 'full'));
    await mockBackend(page);
    await openCreate(page, '?lang=de');
    await page.locator('#ia-box > summary').click();
    const sel = page.locator('#ia-idioma');
    await expect(sel).toHaveValue('Alemán');
    const labels = await sel.locator('option').allTextContents();
    expect(labels).toEqual(['CA', 'VA', 'ES', 'EN', 'FR', 'DE', 'IT', 'PT', 'BG', 'AR', expect.any(String)]);
    // Mientras no se elija a mano, sigue a la interfaz.
    await page.locator('#lang-select').selectOption('fr');
    await expect(sel).toHaveValue('Francés');
    // Elegido a mano, ya no cambia, y el prompt lo recoge (con la nota del árabe marroquí).
    await sel.selectOption('Árabe (darija marroquí)');
    await page.locator('#lang-select').selectOption('es');
    await expect(sel).toHaveValue('Árabe (darija marroquí)');
    await page.locator('#ia-name').fill('Prova');
    await page.locator('#ia-nivel').fill('2º ESO');
    await page.locator('#ia-tema').fill('Energia');
    await page.locator('#ia-generate').click();
    const prompt = JSON.parse(await page.locator('#ia-prompt').textContent());
    expect(prompt.idioma).toBe('Árabe (darija marroquí)');
    expect(prompt.notas.join(' ')).toContain('darija');
});

test('IA: «Indicar cantidad según tipo» reparte el total, bloquea «Preguntas» con la suma y lo pasa al prompt', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('eduhoot-ia-layout', 'full'));
    await mockBackend(page);
    await openCreate(page);
    await page.locator('#ia-box > summary').click();
    const perType = page.locator('#ia-per-type');
    await expect(perType).not.toBeChecked();
    await expect(page.locator('.ia-type-count')).toHaveCount(0);
    await page.locator('#ia-num').fill('10');
    await page.locator('#ia-type-tf').check();
    await page.locator('#ia-type-poll').check();
    // Al marcarla, reparte 10 entre los 3 tipos (4+3+3) y bloquea el total.
    await perType.check();
    await expect(page.locator('#ia-count-quiz')).toHaveValue('4');
    await expect(page.locator('#ia-count-tf')).toHaveValue('3');
    await expect(page.locator('#ia-count-poll')).toHaveValue('3');
    await expect(page.locator('#ia-count-multiple')).toHaveCount(0);
    await expect(page.locator('#ia-num')).toBeDisabled();
    await expect(page.locator('#ia-num')).toHaveValue('10');
    // Cambiar una cantidad actualiza la suma.
    await page.locator('#ia-count-quiz').fill('6');
    await expect(page.locator('#ia-num')).toHaveValue('12');
    await page.locator('#ia-name').fill('Prova');
    await page.locator('#ia-nivel').fill('2º ESO');
    await page.locator('#ia-tema').fill('Energia');
    await page.locator('#ia-generate').click();
    const prompt = JSON.parse(await page.locator('#ia-prompt').textContent());
    expect(prompt.preguntas_por_tipo).toEqual({ quiz: 6, 'true-false': 3, poll: 3 });
    expect(prompt.numero_preguntas).toBe(12);
    expect(prompt.tipos).toEqual(['quiz', 'true-false', 'poll']);
    // Sin la opción, vuelve el comportamiento normal.
    await perType.uncheck();
    await expect(page.locator('#ia-num')).toBeEnabled();
    await expect(page.locator('.ia-type-count')).toHaveCount(0);
});


// ---------- Issue #39 (prova de concepte): com es compartixen els qüestionaris nous ----------

// Preferències amb estat: GET torna la tria guardada (null la primera vegada) i PATCH la guarda.
async function sharingPrefs(page, initial = null) {
    const state = { choice: initial, patches: [] };
    await page.route('**/api/auth/preferences', route => {
        const request = route.request();
        if (request.method() === 'PATCH') {
            const body = request.postDataJSON();
            state.patches.push(body);
            if (body.newQuizSharing) state.choice = body.newQuizSharing;
            return route.fulfill({ json: { ok: true, ...body } });
        }
        return route.fulfill({ json: { newQuizSharing: state.choice } });
    });
    return state;
}

test('#39: la primera vegada que es crea un qüestionari, un modal explica la tria recomanada i la guarda en el perfil', async ({ page }) => {
    const { calls } = await mockBackend(page, { user: TEACHER });
    const prefs = await sharingPrefs(page, null);
    await openCreate(page);
    await page.locator('#csv-import summary').click();
    // Sense tria guardada, l'avís mostra la recomanada, en verd.
    await expect(page.locator('#csv-public-notice')).toContainText('Públicos, con copia permitida');
    await expect(page.locator('#csv-public-notice .sharing-notice')).toHaveCSS('color', 'rgb(134, 239, 172)');
    await page.locator('#csv-file').setInputFiles({ name: 'q.csv', mimeType: 'text/csv', buffer: Buffer.from('tipo;pregunta\n') });
    await page.locator('#csv-form button[type="submit"]').click();
    const modal = page.locator('#sharing-choice');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('Cómo compartir tus cuestionarios');
    await expect(modal).toContainText('compartir lo que preparas ayuda a otros docentes');
    // Per defecte, públic (recomanat) i amb còpia; les altres opcions, explicades.
    await expect(page.locator('#sharing-vis-public')).toBeChecked();
    await expect(modal.locator('.sharing-choice__badge')).toHaveText('recomendado');
    await expect(page.locator('#sharing-clone')).toBeChecked();
    await expect(modal).toContainText('No aparece en la biblioteca');
    await expect(modal).toContainText('Solo tú puedes verlo');
    await expect(modal).toContainText('Puedes cambiarlo cuando quieras en «Preferencias»');
    // Privat: la còpia es desactiva.
    await page.locator('#sharing-vis-private').check();
    await expect(page.locator('#sharing-clone')).toBeDisabled();
    await expect(page.locator('#sharing-clone')).not.toBeChecked();
    // Tria: per enllaç i sense còpia.
    await page.locator('#sharing-vis-unlisted').check();
    await expect(page.locator('#sharing-clone')).toBeEnabled();
    await page.locator('#sharing-ok').click();
    await expect(modal).toHaveCount(0);
    expect(prefs.patches).toEqual([{ newQuizSharing: { visibility: 'unlisted', allowClone: false } }]);
    await expect(page.locator('#csv-status')).toContainText('Importado');
    expect(calls.uploads[0]).toContain('name="visibility"\r\n\r\nunlisted');
    expect(calls.uploads[0]).toContain('name="allowClone"\r\n\r\nfalse');
    await expect(page.locator('#csv-public-notice')).toContainText('Por enlace/ID, sin copia');
    // Per enllaç: en taronja.
    await expect(page.locator('#csv-public-notice .sharing-notice')).toHaveCSS('color', 'rgb(253, 186, 116)');
    // La segona vegada ja no es pregunta.
    await page.locator('#csv-file').setInputFiles({ name: 'q2.csv', mimeType: 'text/csv', buffer: Buffer.from('tipo;pregunta\n') });
    await page.locator('#csv-form button[type="submit"]').click();
    await expect.poll(() => calls.uploads.length).toBe(2);
    await expect(modal).toHaveCount(0);
    expect(calls.uploads[1]).toContain('name="visibility"\r\n\r\nunlisted');
});

test('#39: en Preferències es veu la tria i es pot canviar (es pot cancel·lar)', async ({ page }) => {
    await mockBackend(page, { user: TEACHER });
    const prefs = await sharingPrefs(page, { visibility: 'public', allowClone: true });
    await openCreate(page);
    await page.locator('#open-account').click();
    await expect(page.locator('#sharing-pref-summary')).toHaveText('Públicos, con copia permitida');
    await page.locator('#sharing-pref-change').click();
    await expect(page.locator('#sharing-choice')).toBeVisible();
    await page.locator('#sharing-cancel').click();
    await expect(page.locator('#sharing-choice')).toHaveCount(0);
    expect(prefs.patches).toEqual([]);
    await page.locator('#sharing-pref-change').click();
    await page.locator('#sharing-vis-private').check();
    await page.locator('#sharing-ok').click();
    await expect(page.locator('#sharing-pref-summary')).toHaveText('Privados');
    // Privat: en roig, també en l'avís de la importació.
    await expect(page.locator('#sharing-pref-summary')).toHaveCSS('color', 'rgb(252, 165, 165)');
    await page.locator('#auth-modal-close').click();
    await page.locator('#csv-import summary').click();
    await expect(page.locator('#csv-public-notice .sharing-notice')).toHaveCSS('color', 'rgb(252, 165, 165)');
    expect(prefs.patches).toEqual([{ newQuizSharing: { visibility: 'private', allowClone: false } }]);
});

test('#39: sense sessió no es pregunta res i el qüestionari es queda privat', async ({ page }) => {
    const { calls } = await mockBackend(page);
    await openCreate(page);
    await page.locator('#csv-import summary').click();
    await page.locator('#csv-file').setInputFiles({ name: 'q.csv', mimeType: 'text/csv', buffer: Buffer.from('tipo;pregunta\n') });
    await page.locator('#csv-form button[type="submit"]').click();
    await expect(page.locator('#csv-status')).toContainText('Importado');
    await expect(page.locator('#sharing-choice')).toHaveCount(0);
    expect(calls.uploads[0]).toContain('name="visibility"\r\n\r\nprivate');
});
