const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// Enlaces de retorno: «Inicio» (/) y «Biblioteca» (/create/) en las pantallas docentes.
async function open(page, path) {
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 'u1', email: 'a@b.c', role: 'admin', nickname: 'U' } }));
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/auth/me') return route.fallback();
        return route.fulfill({ json: { tags: [], quizzes: [], homeworks: [], games: [], top: [], enabled: false } });
    });
    await page.goto(path);
}

for (const [path, home, library] of [
    ['/create/quiz-creator/?lang=es', '#backHome', '#back'],
    ['/create/partidas/?lang=es', '#ptHomeLink', '#ptBackLink'],
    ['/create/homework/?quiz=7&lang=es', '#hwHomeLink', '#hwBackLink'],
    ['/multiplayer/?from=library&lang=es', '.back-link[href="/"]', '#back-library'],
    ['/admin-stats.html', '.admin-nav a[href="/"]', '.admin-nav a[href="/create/"]'],
    ['/admin-logs.html', '.admin-nav a[href="/"]', '.admin-nav a[href="/create/"]']
]) {
    test(`${path}: tiene «Inicio» y «Biblioteca»`, async ({ page }) => {
        await open(page, path);
        await expect(page.locator(home).first()).toBeVisible();
        await expect(page.locator(home).first()).toHaveAttribute('href', '/');
        await expect(page.locator(library).first()).toBeVisible();
        await expect(page.locator(library).first()).toHaveAttribute('href', /^(\/create\/|\.\.\/)$/);
    });
}

test('/multiplayer/: «Biblioteca» solo si se llega desde la biblioteca', async ({ page }) => {
    await open(page, '/multiplayer/?lang=es');
    await expect(page.locator('.back-link[href="/"]')).toBeVisible();
    await expect(page.locator('#back-library')).toBeHidden();
});

test('«Inicio» se traduce (alemán) en el editor', async ({ page }) => {
    await open(page, '/create/quiz-creator/?lang=de');
    await expect(page.locator('#backHome')).toHaveText('Startseite');
});

test('Partidas y Deberes: la barra superior es Inicio, Biblioteca, Partidas, Deberes e idioma', async ({ page }) => {
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => route.fulfill({ json: [] }));
    for (const [url, ids, current] of [
        ['/create/partidas/?lang=es', ['#ptHomeLink', '#ptBackLink', '#ptGamesLink', '#ptHomeworkLink'], '#ptGamesLink'],
        ['/create/homework/?lang=es', ['#hwHomeLink', '#hwBackLink', '#hwGamesLink', '#hwHomeworkLink'], '#hwHomeworkLink']
    ]) {
        await page.goto(url);
        const bar = page.locator('.top-actions');
        await expect(bar.locator('.btn')).toHaveText(['Inicio', 'Biblioteca', 'Partidas', 'Deberes']);
        for (const id of ids) await expect(page.locator(id)).toBeVisible();
        await expect(page.locator(current)).toHaveAttribute('aria-current', 'page');
        await expect(bar.locator('.lang-switch')).toBeVisible();
        const last = await bar.locator('.btn').last().boundingBox();
        const lang = await bar.locator('.lang-switch').boundingBox();
        if (lang.y < last.y + last.height - 1) expect(last.x + last.width).toBeLessThanOrEqual(lang.x + 1);
    }
});

test('Biblioteca: la barra superior es Inicio, Biblioteca, Partidas, Deberes e idioma (Partidas, solo con sesión)', async ({ page }) => {
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({ contentType: 'application/javascript', body: 'window.io=function(){return {on:function(){},emit:function(){},disconnect:function(){},connect:function(){}};};' }));
    await page.route('**/api/**', route => route.fulfill({ json: [] }));
    await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 't1', role: 'editor', email: 'a@b.c', nickname: 'T' } }));
    await page.goto('/create/?lang=es');
    const bar = page.locator('.top-actions');
    await expect(page.locator('#back')).toHaveCount(0);
    await expect(bar.locator('#home-link')).toHaveText('Inicio');
    await expect(bar.locator('#home-link')).toHaveAttribute('href', '/');
    await expect(bar.locator('#library-link')).toHaveText('Biblioteca');
    await expect(bar.locator('#library-link')).toHaveAttribute('aria-current', 'page');
    await expect(bar.locator('#my-games')).toBeVisible();
    await expect(bar.locator('#my-games')).toHaveText('Partidas');
    await expect(bar.locator('#my-homework')).toHaveText('Deberes');
    await expect(bar.locator('.lang-switch')).toBeVisible();
    const xs = [];
    for (const id of ['#home-link', '#library-link', '#my-games', '#my-homework']) xs.push((await bar.locator(id).boundingBox()).x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
});

test('Detalle del quiz: la barra superior es Inicio, Biblioteca, Partidas y Deberes (los dos últimos, solo con sesión)', async ({ page }) => {
    await page.route(/^https:\/\//, route => route.abort());
    const quiz = { id: 'q1', name: 'Quiz', tags: ['t'], visibility: 'public', questions: [{ question: 'P', answers: ['a', 'b', 'c', 'd'], correct: 0, time: 20 }] };
    for (const logged of [true, false]) {
        await page.unroute('**/api/**').catch(() => {});
        await page.route('**/api/**', route => {
            const { pathname } = new URL(route.request().url());
            if (pathname === '/api/auth/me') return logged ? route.fulfill({ json: { id: 'u1', role: 'editor', email: 'a@b.c', nickname: 'U' } }) : route.fulfill({ status: 401, json: { error: 'No autorizado' } });
            if (pathname === '/api/quizzes/q1') return route.fulfill({ json: quiz });
            return route.fulfill({ json: [] });
        });
        await page.goto('/create/quiz/?id=q1&lang=es');
        const bar = page.locator('.top-actions');
        await expect(bar.locator('#home-link')).toHaveText('Inicio');
        await expect(bar.locator('#library-link')).toHaveText('Biblioteca');
        await expect(bar.locator('#library-link')).toHaveAttribute('href', '/create/');
        if (logged) {
            await expect(bar.locator('#my-games')).toHaveText('Partidas');
            await expect(bar.locator('#my-games')).toHaveAttribute('href', '/create/partidas/');
            await expect(bar.locator('#my-homework')).toHaveText('Deberes');
            await expect(bar.locator('#my-homework')).toHaveAttribute('href', '/create/homework/');
            await expect(bar.locator('#my-games')).toHaveClass(/btn-ghost/);
        } else {
            await expect(bar.locator('#my-games')).toBeHidden();
            await expect(bar.locator('#my-homework')).toBeHidden();
        }
    }
});
