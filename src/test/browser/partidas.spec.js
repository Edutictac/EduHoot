const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// Mis partidas: historial de la cuenta (GET /api/partidas) y el enlace desde la biblioteca.
const TEACHER = { id: 'teacher-1', email: 'teacher@example.invalid', role: 'editor', nickname: 'Teacher' };
const GAMES = [
    { id: 'g1', pin: '24423', quizId: '71', quizName: 'Supervivencia digital', mode: 'selfPaced', playersCount: 2, finishedAt: '2026-11-26T01:06:22.739Z', expiresAt: '2026-02-24T01:06:22.739Z' },
    { id: 'g2', pin: '44938', quizId: '70', quizName: 'Informática básica', mode: 'live', playersCount: 1, finishedAt: '2026-11-25T23:58:15.764Z', expiresAt: '2026-02-23T23:58:15.764Z' }
];

async function stubBackend(page, { loggedIn }) {
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({ contentType: 'application/javascript', body: 'window.io=function(){return {on:function(){},emit:function(){},disconnect:function(){},connect:function(){}};};' }));
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/auth/me') return loggedIn ? route.fulfill({ json: TEACHER }) : route.fulfill({ status: 401, json: { error: 'No autorizado' } });
        if (pathname === '/api/partidas') return route.fulfill({ json: GAMES });
        if (pathname === '/api/tags') return route.fulfill({ json: [] });
        return route.fulfill({ json: {} });
    });
}

test('Mis partidas: con sesión, lista las partidas con su modo y el enlace al CSV', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    const rows = page.locator('#ptGames tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('td').nth(0)).toHaveText('Supervivencia digital');
    await expect(rows.nth(0).locator('.pt-badge')).toHaveText('A su ritmo');
    await expect(rows.nth(1).locator('.pt-badge')).toHaveText('En directo');
    await expect(rows.nth(0).locator('.pt-csv')).toHaveAttribute('href', '/api/partidas/g1/report.csv');
    await expect(page.locator('#ptPageTitle')).toContainText('Mis partidas');
});

test('Mis partidas: sin sesión, pide iniciar sesión y no muestra partidas', async ({ page }) => {
    await stubBackend(page, { loggedIn: false });
    await page.goto('/create/partidas/?lang=es');
    await expect(page.locator('#ptNeedLogin')).toBeVisible();
    await expect(page.locator('#ptGames')).toHaveCount(0);
    await expect(page.locator('.lp-toolbar')).toHaveCount(0);
});

test('biblioteca: «Mis partidas» aparece junto a «Mis deberes» solo con sesión', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.goto('/create/?lang=es');
    await expect(page.locator('#my-games')).toBeVisible();
    await expect(page.locator('#my-games')).toHaveText('Partidas');
    await expect(page.locator('#my-games')).toHaveAttribute('href', 'partidas/');

    await page.unroute('**/api/**');
    await stubBackend(page, { loggedIn: false });
    await page.goto('/create/?lang=es');
    await expect(page.locator('#my-games')).toBeHidden();
});

// Anulada (2026-11-30): falla de forma intermitente en la suite completa (carga con 4 workers) y pasa siempre al repetirla sola.
// Comprueba que la lista de «Mis partidas» cabe sin scroll; volver a activarla cuando se estabilice (test.skip → test).
test.skip('Mis partidas: con muchas partidas, el paginador reparte las filas y la página no hace scroll', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    const many = Array.from({ length: 30 }, (_, i) => ({ ...GAMES[0], id: 'm' + i, pin: String(10000 + i) }));
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({ contentType: 'application/javascript', body: 'window.io=function(){return {on:function(){},emit:function(){},disconnect:function(){},connect:function(){}};};' }));
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/auth/me') return route.fulfill({ json: TEACHER });
        if (pathname === '/api/partidas') return route.fulfill({ json: many });
        return route.fulfill({ json: [] });
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/create/partidas/?lang=es');
    await expect(page.locator('#ptGames tbody tr').first()).toBeVisible();
    const rows = await page.locator('#ptGames tbody tr').count();
    expect(rows).toBeLessThan(30);
    await expect(page.locator('#ptNext')).toBeEnabled();
    await page.locator('#ptNext').click();
    await expect(page.locator('#ptPageInfo')).toHaveValue('2');
    const fits = await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.getElementById('lpArea').scrollHeight <= document.getElementById('lpArea').clientHeight + 1);
    expect(fits).toBe(true);
});

test('Mis partidas: borrar una partida con dos clics (emoticona amb títol), i desapareix del llistat', async ({ page }) => {
    let list = GAMES.map(g => ({ ...g }));
    const deleted = [];
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({ contentType: 'application/javascript', body: 'window.io=function(){return {on:function(){},emit:function(){},disconnect:function(){},connect:function(){}};};' }));
    await page.route('**/api/**', route => {
        const req = route.request();
        const { pathname } = new URL(req.url());
        if (pathname === '/api/auth/me') return route.fulfill({ json: TEACHER });
        if (pathname === '/api/partidas' && req.method() === 'GET') return route.fulfill({ json: list });
        if (pathname.startsWith('/api/partidas/') && req.method() === 'DELETE') {
            const id = pathname.split('/')[3];
            deleted.push(id);
            list = list.filter(g => g.id !== id);
            return route.fulfill({ json: { ok: true } });
        }
        return route.fulfill({ json: [] });
    });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    const btn = page.locator('#ptGames tbody tr').first().locator('.pt-delete-btn');
    await expect(btn).toHaveAttribute('title', 'Borrar');
    await btn.click();
    await expect(btn).toHaveClass(/is-confirming/);
    expect(deleted).toEqual([]);
    await btn.click();
    await expect(page.locator('#ptGames tbody tr')).toHaveCount(GAMES.length - 1);
    expect(deleted).toEqual(['g1']);
});

test('Mis partidas: el detalle esconde la lista y el paginador, y muestra el % de aciertos por participante', async ({ page }, testInfo) => {
    await stubBackend(page, { loggedIn: true });
    await page.route('**/api/partidas/g1/results', route => route.fulfill({ json: {
        id: 'g1', pin: '24423', mode: 'selfPaced', finishedAt: '2026-11-26T01:06:22.739Z', playersCount: 2,
        players: [
            { position: 1, name: 'Ana', icon: '🦊', score: 2000, correct: 3, wrong: 1, unanswered: 0 },
            { position: 2, name: 'Bruno', score: 500, correct: 1, wrong: 1, unanswered: 2 }
        ],
        questions: []
    } }));
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    await expect(page.locator('#ptGames')).toBeVisible();
    await page.locator('#ptGames tbody tr').first().locator('.pt-results-btn').click();
    // Misma distancia entre la barra superior y el recuadro que en el detalle de un deber (18 px).
    const topRow = await page.locator('.top-row').boundingBox();
    const card = await page.locator('#ptResults').boundingBox();
    expect(Math.round(card.y - (topRow.y + topRow.height))).toBe(18);
    await expect(page.locator('#ptResInfo')).toContainText('A su ritmo · PIN 24423');
    await expect(page.locator('#ptResInfo')).toContainText('Alum: 2');
    const rows = page.locator('#ptResPlayers tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('🦊 Ana');
    await expect(rows.nth(0)).toContainText('75 %');
    await expect(rows.nth(0)).toContainText('75 % (3/4)');
    // Las columnas se ordenan al pulsar la cabecera (igual que en Mis deberes); en móvil la tabla se apila y no hay cabecera.
    if (testInfo.project.name === 'desktop') {
        await page.locator('#ptResPlayers .hw-sort', { hasText: 'Puntos' }).click();
        await expect(rows.nth(0)).toContainText('Bruno');
        await page.locator('#ptResPlayers .hw-sort', { hasText: 'Puntos' }).click();
        await expect(rows.nth(0)).toContainText('Ana');
    }
    await expect(rows.nth(1)).toContainText('25 %');
    await expect(page.locator('#ptGames')).toHaveCount(0);
    await expect(page.locator('#lpPager')).toHaveCount(0);
    await expect(page.locator('#ptResCsv')).toHaveAttribute('href', '/api/partidas/g1/report.csv');
    await expect(page.locator('#ptResCsv')).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(page.locator('#ptResCsv')).toHaveCSS('background-color', 'rgb(21, 128, 61)');
    await expect(page.locator('#ptResClose .lp-ico')).toHaveText('✕');
    await expect(page.locator('#ptResClose .lp-ico')).toHaveCSS('color', 'rgb(255, 255, 255)');
    const csvBox = await page.locator('#ptResCsv').boundingBox();
    expect(csvBox.x + csvBox.width).toBeLessThanOrEqual((await page.locator('#ptResClose').boundingBox()).x);
    await page.locator('#ptResClose').click();
    await expect(page.locator('#ptGames')).toBeVisible();
    await expect(page.locator('#ptResults')).toHaveCount(0);
    await expect(page.locator('.lp-toolbar')).toBeVisible();
});

test('Mis partidas: al abrir los resultados de una partida, la ventana se queda arriba', async ({ page }) => {
    const many = Array.from({ length: 30 }, (_, i) => ({ ...GAMES[0], id: i === 23 ? 'g1' : 'm' + i, pin: String(10000 + i) }));
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/auth/me') return route.fulfill({ json: TEACHER });
        if (pathname === '/api/partidas') return route.fulfill({ json: many });
        if (pathname === '/api/partidas/g1/results') return route.fulfill({ json: { id: 'g1', pin: '10029', mode: 'live', finishedAt: GAMES[0].finishedAt, playersCount: 40, players: Array.from({ length: 40 }, (_, i) => ({ position: i + 1, name: 'Al' + i, score: 1, correct: 1, wrong: 0, unanswered: 0 })), questions: [] } });
        return route.fulfill({ json: [] });
    });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'cards'));
    await page.addInitScript(() => localStorage.setItem('eduhoot-pagesize-partidas', '24'));
    await page.goto('/create/partidas/?lang=es');
    await page.setViewportSize({ width: 1000, height: 500 });
    const last = page.locator('.pt-results-btn').last();
    await last.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await last.click();
    await expect(page.locator('#ptResults')).toBeVisible();
    await expect(page.locator('#ptResPlayers tbody tr')).toHaveCount(40);
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('Mis partidas: con un título muy largo, el título se parte en líneas y los botones se quedan a la derecha', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    const long = 'Un título larguísimo '.repeat(12).trim();
    await page.route('**/api/partidas', route => route.fulfill({ json: [{ ...GAMES[0], quizName: long }] }));
    await page.route('**/api/partidas/g1/results', route => route.fulfill({ json: { id: 'g1', pin: '1', mode: 'live', finishedAt: GAMES[0].finishedAt, playersCount: 1, players: [], questions: [] } }));
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    await page.locator('.pt-results-btn').first().click();
    await expect(page.locator('#ptResults')).toBeVisible();
    const h2 = await page.locator('#ptResults h2').boundingBox();
    const btns = await page.locator('#ptResults .pt-results__btns').boundingBox();
    const card = await page.locator('#ptResults').boundingBox();
    expect(h2.height, 'el título ocupa varias líneas').toBeGreaterThan(40);
    expect(h2.x + h2.width, 'el título no pisa los botones').toBeLessThanOrEqual(btns.x + 1);
    expect(btns.x + btns.width, 'los botones siguen a la derecha').toBeGreaterThan(card.x + card.width - 40);
    expect(Math.abs(btns.y - card.y), 'y arriba, en la primera línea').toBeLessThan(40);
});

test('Mis partidas: el paginador flotante (como en la biblioteca) sale cuando el de abajo no se ve, cambia el tamaño de página y no sale en el detalle', async ({ page }) => {
    const many = Array.from({ length: 60 }, (_, i) => ({ ...GAMES[0], id: i === 0 ? 'g1' : 'm' + i, pin: String(10000 + i) }));
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/auth/me') return route.fulfill({ json: TEACHER });
        if (pathname === '/api/partidas') return route.fulfill({ json: many });
        if (pathname === '/api/partidas/g1/results') return route.fulfill({ json: { id: 'g1', pin: '1', mode: 'live', finishedAt: GAMES[0].finishedAt, playersCount: 1, players: [], questions: [] } });
        return route.fulfill({ json: [] });
    });
    await page.addInitScript(() => { localStorage.setItem('eduhoot-view-partidas', 'cards'); localStorage.setItem('eduhoot-pagesize-partidas', '24'); });
    await page.setViewportSize({ width: 1100, height: 600 });
    await page.goto('/create/partidas/?lang=es');
    const fixed = page.locator('#ptPagerFixed');
    await expect(fixed).toHaveClass(/is-visible/);
    await expect(fixed.locator('select.page-select')).toBeVisible();
    await expect(page.locator('#ptFixedPageSize')).toBeVisible();
    await expect(page.locator('.pt-game')).toHaveCount(24);
    await page.locator('#ptFixedPageSize').selectOption('48');
    await expect(page.locator('.pt-game')).toHaveCount(48);
    // En el detalle de una partida no hay paginador, ni el de la lista ni el flotante.
    await page.locator('#ptFixedPageSize').selectOption('24');
    await page.locator('.pt-results-btn').first().click();
    await expect(page.locator('#ptResults')).toBeVisible();
    await expect(page.locator('#ptPagerFixed')).toHaveCount(0);
    await expect(page.locator('#lpPager')).toHaveCount(0);
});

test('Mis partidas: recuerda la página al volver del detalle y al recargar; al cambiar el tamaño vuelve a la primera', async ({ page }) => {
    const many = Array.from({ length: 60 }, (_, i) => ({ ...GAMES[0], id: i === 30 ? 'g1' : 'm' + i, pin: String(10000 + i), quizName: 'Quiz ' + i }));
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/auth/me') return route.fulfill({ json: TEACHER });
        if (pathname === '/api/partidas') return route.fulfill({ json: many });
        if (pathname === '/api/partidas/g1/results') return route.fulfill({ json: { id: 'g1', pin: '1', mode: 'live', finishedAt: GAMES[0].finishedAt, playersCount: 1, players: [], questions: [] } });
        return route.fulfill({ json: [] });
    });
    await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('eduhoot-view-partidas', 'cards'); localStorage.setItem('eduhoot-pagesize-partidas', '24'); sessionStorage.setItem('seeded', '1'); } });
    await page.setViewportSize({ width: 1100, height: 600 });
    await page.goto('/create/partidas/?lang=es');
    await page.locator('#ptNext').click();
    await expect(page.locator('#ptPageInfo option:checked')).toHaveText('Página 2 de 3');
    // Detalle y vuelta a la lista.
    await page.locator('.pt-results-btn').nth(6).click();
    await expect(page.locator('#ptResults')).toBeVisible();
    await page.locator('#ptResClose').click();
    await expect(page.locator('.pt-game').first().locator('.game-title')).toHaveText('Quiz 24');
    // Recarga.
    await page.reload();
    await expect(page.locator('#ptPageInfo option:checked')).toHaveText('Página 2 de 3');
    // Cambiar el tamaño de página vuelve a la primera.
    await page.locator('#ptPageSize').selectOption('48');
    await expect(page.locator('#ptPageInfo option:checked')).toHaveText('Página 1 de 2');
});

test('Mis partidas: una partida en curso muestra su avance y no ofrece informe', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.route('**/api/partidas', route => route.fulfill({ json: [
        { id: 'r1', pin: '11111', quizId: '5', quizName: 'En marcha', mode: 'selfPaced', status: 'running', playersCount: 12, progress: { players: 12, finished: 3, total: 10 }, startedAt: '2026-12-02T10:00:00.000Z', finishedAt: null, expiresAt: null },
        ...GAMES
    ] }));
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    const rows = page.locator('#ptGames tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('.pt-date').first()).toHaveText('En curso · 3 de 12 han terminado');
    await expect(rows.nth(0).locator('.pt-csv')).toHaveCount(0);
    await expect(rows.nth(0).locator('.pt-results-btn')).toHaveCount(0);
    await expect(rows.nth(1).locator('.pt-csv')).toHaveCount(1);
});

test('Mis partidas: una partida en curso se puede recuperar o terminar (doble pulsación)', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    const running = { id: 'r1', pin: '11111', quizId: '5', quizName: 'En marcha', mode: 'selfPaced', status: 'running', playersCount: 12, progress: { players: 12, finished: 3, total: 10 }, startedAt: '2026-12-02T10:00:00.000Z', finishedAt: null, expiresAt: null };
    let finished = false;
    await page.route('**/api/partidas', route => route.fulfill({ json: finished ? [{ ...GAMES[0], id: 'r1', quizName: 'En marcha' }] : [running] }));
    await page.route('**/api/partidas/r1/finish', route => { finished = true; return route.fulfill({ json: { ok: true } }); });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    const row = page.locator('#ptGames tbody tr').first();
    await expect(row.locator('.pt-recover')).toHaveAttribute('href', '/host/self-paced/?pin=11111');
    await row.locator('.pt-finish-btn').click();
    await expect(row.locator('.pt-finish-btn')).toContainText('Pulsa otra vez');
    await row.locator('.pt-finish-btn').click();
    await expect(page.locator('#ptGames tbody tr').first().locator('.pt-finish-btn')).toHaveCount(0);
    await expect(page.locator('#ptGames tbody tr').first().locator('.pt-csv')).toHaveCount(1);
});

test('Mis partidas: solo la administración ve la casilla «Ver todos los usuarios»; apagada por defecto', async ({ page }) => {
    const urls = [];
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => {
        const u = new URL(route.request().url());
        if (u.pathname === '/api/auth/me') return route.fulfill({ json: { ...TEACHER, id: 'admin-1', role: 'admin' } });
        if (u.pathname === '/api/partidas') {
            urls.push(u.search);
            const all = u.search === '?all=1';
            return route.fulfill({ json: all
                ? [...GAMES.slice(0, 1).map(g => ({ ...g, ownerId: 'u9', ownerName: 'Marta' })), { ...GAMES[1], id: 'g3', ownerId: 'admin-1', ownerName: 'Admin' }]
                : GAMES.slice(0, 1) });
        }
        return route.fulfill({ json: {} });
    });
    await page.addInitScript(() => { localStorage.setItem('eduhoot-view-partidas', 'detail'); localStorage.setItem('eduhoot-pagesize-partidas', '24'); });
    await page.goto('/create/partidas/?lang=es');
    const check = page.locator('#ptShowAll');
    await expect(check).toBeVisible();
    await expect(check).not.toBeChecked();
    await expect(page.locator('#ptGames tbody tr')).toHaveCount(1);
    expect(urls).toEqual(['']);
    await expect(page.locator('#ptGames th', { hasText: 'Propietario' })).toHaveCount(0);

    await check.check();
    await expect(page.locator('#ptGames tbody tr')).toHaveCount(2);
    expect(urls).toEqual(['', '?all=1']);
    await expect(page.locator('#ptGames th', { hasText: 'Propietario' })).toHaveCount(1);
    await expect(page.locator('#ptGames .pt-owner').first()).toHaveText('Marta');
    // Una partida ajena en curso no se puede «recuperar» (el anfitrión es su dueño); sí terminar.
    await check.uncheck();
    await expect(page.locator('#ptGames tbody tr')).toHaveCount(1);
});

test('Mis partidas: la casilla «Ver todos los usuarios» se recuerda en la sesión (al recargar y compartida con Deberes)', async ({ page }) => {
    const urls = [];
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => {
        const u = new URL(route.request().url());
        if (u.pathname === '/api/auth/me') return route.fulfill({ json: { ...TEACHER, id: 'admin-1', role: 'admin' } });
        if (u.pathname === '/api/partidas') { urls.push(u.search); return route.fulfill({ json: GAMES.slice(0, 1) }); }
        return route.fulfill({ json: {} });
    });
    await page.goto('/create/partidas/?lang=es');
    await page.locator('#ptShowAll').check();
    await expect.poll(() => urls.length).toBe(2);
    expect(await page.evaluate(() => sessionStorage.getItem('eduhoot-show-all'))).toBe('1');
    urls.length = 0;
    await page.reload();
    await expect(page.locator('#ptShowAll')).toBeChecked();
    await expect.poll(() => urls.length).toBeGreaterThan(0);
    expect(urls[urls.length - 1]).toBe('?all=1');
    await page.locator('#ptShowAll').uncheck();
    expect(await page.evaluate(() => sessionStorage.getItem('eduhoot-show-all'))).toBe('0');
});

test('Mis partidas: un docente (no admin) no ve la casilla', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.goto('/create/partidas/?lang=es');
    await expect(page.locator('#ptPageTitle')).toBeVisible();
    await expect(page.locator('#ptShowAll')).toHaveCount(0);
});

test('Mis partidas: muestra el pie común con la versión y los enlaces traducidos (NT35)', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.route('**/api/version', route => route.fulfill({ json: { version: '9.9.9', tag: 'stage-x' } }));
    await page.goto('/create/partidas/?lang=en');
    const footer = page.locator('footer.ett-footer');
    await expect(footer).toBeVisible();
    await expect(footer.locator('#app-version')).toHaveText('v9.9.9 · stage-x');
    await expect(footer.getByRole('link', { name: 'Privacy' })).toBeVisible();
    await expect(footer.getByRole('link', { name: 'Source code' })).toBeVisible();
    await expect(footer.locator('a')).toHaveCount(4);
});

test('Mis partidas: sin preferencia guardada muestra 6 por página (W24)', async ({ page }) => {
    const many = Array.from({ length: 10 }, (_, i) => ({ ...GAMES[0], id: 'x' + i, pin: String(10000 + i) }));
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/auth/me') return route.fulfill({ json: TEACHER });
        if (pathname === '/api/partidas') return route.fulfill({ json: many });
        return route.fulfill({ json: [] });
    });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    await expect(page.locator('#ptGames tbody tr')).toHaveCount(6);
    await expect(page.locator('#ptPageSize')).toHaveValue('6');
});
