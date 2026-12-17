const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// El distintivo de entorno (env-badge.js) va al 50 % en las pantallas del alumnado,
// en desarrollo y en stage, y al 100 % en el resto.
async function openWithEnv(page, path, env) {
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({
        contentType: 'application/javascript',
        body: 'window.io = function(){ var s = { on: function(){ return s; }, emit: function(){ return s; } }; return s; };'
    }));
    await page.route('**/api/**', route => route.fulfill({ json: {} }));
    await page.route('**/api/env', route => route.fulfill({ json: { env } }));
    await page.route('**/api/auth/me', route => route.fulfill({ status: 401, json: {} }));
    await page.goto(path);
    await page.waitForLoadState('load');
}

function badge(page) {
    return page.locator('div, a').filter({ hasText: /Entorn: (desenvolupament|stage)/ }).last();
}

test('desarrollo: el distintivo va al 50 % en la pantalla del alumno', async ({ page }) => {
    await openWithEnv(page, '/player/game/?pin=12345&name=Ana&lang=es', 'development');
    await expect(badge(page)).toBeVisible();
    await expect(badge(page)).toHaveCSS('opacity', '0.5');
});

test('stage: el distintivo va al 50 % en la pantalla del alumno', async ({ page }) => {
    await openWithEnv(page, '/player/game/?pin=12345&name=Ana&lang=es', 'staging');
    await expect(badge(page)).toBeVisible();
    await expect(badge(page)).toHaveCSS('opacity', '0.5');
});

test('desarrollo: en la pantalla del anfitrión el distintivo también va al 50 %', async ({ page }) => {
    await openWithEnv(page, '/host/game/?id=g1&pin=12345&lang=es', 'development');
    await expect(badge(page)).toBeVisible();
    await expect(badge(page)).toHaveCSS('opacity', '0.5');
});

test('desarrollo: fuera de las pantallas de partida el distintivo se ve completo', async ({ page }) => {
    await openWithEnv(page, '/create/?lang=es', 'development');
    await expect(badge(page)).toBeVisible();
    await expect(badge(page)).toHaveCSS('opacity', '1');
});

// El distintivo muestra el ancho × alto de la ventana y solo se actualiza al redimensionar.
for (const env of ['development', 'staging']) {
    test(`${env}: el distintivo muestra el tamaño de la ventana y lo actualiza al redimensionar`, async ({ page }) => {
        await page.setViewportSize({ width: 900, height: 700 });
        await openWithEnv(page, '/?lang=es', env);
        const size = page.locator('.env-badge__size');
        await expect(size).toHaveText('900 × 700');
        await page.setViewportSize({ width: 640, height: 480 });
        await expect(size).toHaveText('640 × 480');
        // Sin redimensionar no cambia: el texto se mantiene.
        await page.waitForTimeout(300);
        await expect(size).toHaveText('640 × 480');
    });
}

// F9 (o Alt+B) oculta y muestra el distintivo para ver la pantalla como en producción; se recuerda entre pantallas.
for (const env of ['development', 'staging']) {
    test(`${env}: F9 oculta y muestra el distintivo, sin tinte ni clase de entorno, y se recuerda`, async ({ page }) => {
        await openWithEnv(page, '/?lang=es', env);
        const badgeEl = page.locator('.env-badge');
        await expect(badgeEl).toBeVisible();
        const cls = env === 'development' ? 'env-development' : 'env-staging';
        await expect(page.locator('html')).toHaveClass(new RegExp(cls));
        await page.keyboard.press('F9');
        await expect(badgeEl).toBeHidden();
        await expect(page.locator('.env-badge-tint')).toBeHidden();
        await expect(page.locator('html')).not.toHaveClass(new RegExp(cls));
        expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--env-badge-space'))).toBe('0px');
        // Se recuerda al cambiar de pantalla.
        await page.goto('/create/?lang=es');
        await page.waitForLoadState('load');
        await expect(page.locator('.env-badge')).toBeHidden();
        // Alt+B lo vuelve a mostrar.
        await page.keyboard.press('Alt+KeyB');
        await expect(page.locator('.env-badge')).toBeVisible();
        await expect(page.locator('html')).toHaveClass(new RegExp(cls));
    });
}

// Segunda línea del distintivo: usuario actual a la izquierda y tamaño de la ventana a la derecha, en dev y en stage.
for (const env of ['development', 'staging']) {
    test(`${env}: usuario a la izquierda y tamaño de la ventana a la derecha, en la misma línea`, async ({ page }) => {
        await page.setViewportSize({ width: 1000, height: 650 });
        await page.route(/^https:\/\//, route => route.abort());
        await page.route('**/api/**', route => route.fulfill({ json: {} }));
        await page.route('**/api/env', route => route.fulfill({ json: { env } }));
        await page.route('**/api/version', route => route.fulfill({ json: { tag: 'stage-2026.11.22-1' } }));
        await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 't1', nickname: 'Docent', email: 'd@example.org', role: 'editor' } }));
        await page.goto('/?lang=es');
        const user = page.locator('.env-badge__user');
        const size = page.locator('.env-badge__size');
        await expect(user).toHaveText('Docent');
        await expect(size).toHaveText('1000 × 650');
        const u = await user.boundingBox();
        const s = await size.boundingBox();
        expect(Math.abs((u.y + u.height / 2) - (s.y + s.height / 2))).toBeLessThanOrEqual(3);
        expect(s.x).toBeGreaterThan(u.x + u.width);
        // En stage, la etiqueta de la imagen va en una línea aparte, debajo.
        if (env === 'staging') {
            await expect(page.locator('.env-badge__tag')).toHaveText('stage-2026.11.22-1');
            const t = await page.locator('.env-badge__tag').boundingBox();
            expect(t.y).toBeGreaterThanOrEqual(u.y + u.height - 1);
        }
    });
}

// Mismo ancho en desarrollo y en stage, y una pista pequeña para ocultarlo con F9 o Alt+B.
test('desarrollo y stage: el distintivo tiene el mismo ancho y muestra la pista de F9 / Alt+B', async ({ page }) => {
    await openWithEnv(page, '/create/?lang=es', 'development');
    await expect(badge(page)).toBeVisible();
    const devWidth = (await badge(page).boundingBox()).width;
    await expect(page.locator('.env-badge__hint')).toContainText('F9');
    await expect(page.locator('.env-badge__hint')).toContainText('Alt+B');

    await openWithEnv(page, '/create/?lang=es', 'staging');
    await expect(badge(page)).toBeVisible();
    const stageWidth = (await badge(page).boundingBox()).width;
    expect(Math.round(stageWidth)).toBe(Math.round(devWidth));
    await expect(page.locator('.env-badge__hint')).toContainText('F9');
});

test('el nombre de usuario largo se recorta y no ensancha el distintivo', async ({ page }) => {
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({
        contentType: 'application/javascript',
        body: 'window.io = function(){ var s = { on: function(){ return s; }, emit: function(){ return s; } }; return s; };'
    }));
    await page.route('**/api/**', route => route.fulfill({ json: {} }));
    await page.route('**/api/env', route => route.fulfill({ json: { env: 'development' } }));
    await page.route('**/api/auth/me', route => route.fulfill({ json: { nickname: 'usuario-con-un-nombre-muy-largo-para-probar-el-recorte-del-distintivo-ok' } }));
    await page.goto('/create/?lang=es');
    await page.waitForLoadState('load');
    await expect(badge(page)).toBeVisible();
    const w = (await badge(page).boundingBox()).width;
    // 400 px en ventanas anchas; en una pantalla estrecha se encoge para no salirse de la pantalla.
    expect(Math.round(w)).toBeLessThanOrEqual(400);
    await expect(page.locator('.env-badge__user')).toHaveCSS('text-overflow', 'ellipsis');
});

// En las pantallas de partida el distintivo no captura clics (no puede tapar los botones del juego).
test('en la pantalla del anfitrión el distintivo no recibe clics', async ({ page }) => {
    await openWithEnv(page, '/host/game/?id=g1&pin=12345&lang=es', 'development');
    await expect(badge(page)).toBeVisible();
    await expect(badge(page)).toHaveCSS('pointer-events', 'none');
});

// Portada (/): en dev y stage, un clic en el logo de EduHoot oculta y muestra el distintivo; en producción no hace nada.
for (const [env, label] of [['development', 'desarrollo'], ['staging', 'stage']]) {
    test(`${label}: en la portada, el clic en el logo oculta y muestra el distintivo`, async ({ page }) => {
        await openWithEnv(page, '/?lang=es', env);
        const brand = page.locator('#brand');
        await expect(badge(page)).toBeVisible();
        await expect(brand).toHaveAttribute('role', 'button');
        await brand.click();
        await expect(badge(page)).toBeHidden();
        await expect(brand).toHaveAttribute('aria-pressed', 'false');
        await brand.click();
        await expect(badge(page)).toBeVisible();
        // También con el teclado (Intro).
        await brand.focus();
        await page.keyboard.press('Enter');
        await expect(badge(page)).toBeHidden();
    });
}

test('producción: en la portada el logo no es un botón ni cambia nada al hacer clic', async ({ page }) => {
    await openWithEnv(page, '/?lang=es', 'production');
    const brand = page.locator('#brand');
    await expect(brand).toBeVisible();
    await expect(brand).not.toHaveAttribute('role', 'button');
    await expect(brand).not.toHaveClass(/is-clickable/);
    const url = page.url();
    await brand.click();
    await page.waitForTimeout(300);
    expect(page.url()).toBe(url);
});

test('/dev: el admin ve y cambia la redirección de Stage (🌐 abierta, 🔄 activa)', async ({ page }) => {
    const state = { enabled: false, posts: [] };
    const view = () => ({ stage: true, forcedOff: false, enabled: state.enabled, active: state.enabled });
    await page.route('**/api/admin/settings/stage-redirect', route => {
        if (route.request().method() === 'POST') {
            state.enabled = route.request().postDataJSON().enabled;
            state.posts.push(state.enabled);
        }
        return route.fulfill({ json: view() });
    });
    await page.goto('/dev/');
    const ico = page.locator('#stage-redirect-ico');
    await expect(ico).toHaveText('🌐');
    await page.locator('#stage-redirect-toggle').click();
    await expect(ico).toHaveText('🔄');
    await page.locator('#stage-redirect-toggle').click();
    await expect(ico).toHaveText('🌐');
    expect(state.posts).toEqual([true, false]);
});

test('/dev: fuera de stage la sección de redirección no se ve', async ({ page }) => {
    await page.route('**/api/admin/settings/stage-redirect', route => route.fulfill({ status: 404, json: {} }));
    await page.goto('/dev/');
    await expect(page.locator('#stage-redirect-section')).toBeHidden();
});

// Títol de la pestanya amb el sobrenom de qui ha iniciat sessió: dev i stage «🛠️ DEV — [usuari] Títol».
for (const [env, prefix] of [['development', '🛠️ DEV — '], ['staging', '🧪 STAGE — ']]) {
    test(`${env}: el títol porta el prefix de l'entorn i, darrere, l'usuari entre claudàtors`, async ({ page }) => {
        await page.route(/^https:\/\//, route => route.abort());
        await page.route('**/socket.io/socket.io.js', route => route.fulfill({ contentType: 'application/javascript', body: 'window.io=function(){var s={on:function(){return s;},emit:function(){return s;},disconnect:function(){}};return s;};' }));
        await page.route('**/api/**', route => route.fulfill({ json: {} }));
        await page.route('**/api/env', route => route.fulfill({ json: { env } }));
        await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 'u1', email: 'p@example.invalid', nickname: 'Profe', role: 'editor' } }));
        await page.route('**/api/auth/preferences', route => route.fulfill({ json: { newQuizSharing: { visibility: 'public', allowClone: true } } }));
        await page.goto('/create/?lang=es');
        await expect(page).toHaveTitle(prefix + '[Profe] Create | EduHoot');
        await page.goto('/create/quiz-creator/?lang=es');
        await expect(page).toHaveTitle(prefix + '[Profe] Creator | EduHoot');
    });
}

// En producció (sense entorn), totes les pàgines porten «EduHoot [usuari] - Títol», sense repetir «EduHoot».
async function openProd(page, path, user) {
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({ contentType: 'application/javascript', body: 'window.io=function(){var s={on:function(){return s;},emit:function(){return s;},disconnect:function(){}};return s;};' }));
    await page.route('**/api/**', route => route.fulfill({ json: [] }));
    await page.route('**/api/env', route => route.fulfill({ json: { env: 'production' } }));
    await page.route('**/api/auth/me', route => user ? route.fulfill({ json: user }) : route.fulfill({ status: 401, json: {} }));
    await page.route('**/api/auth/preferences', route => route.fulfill({ json: { newQuizSharing: { visibility: 'public', allowClone: true } } }));
    await page.route('**/api/quizzes/q1', route => route.fulfill({ json: { id: 'q1', name: 'Geografia', questions: [] } }));
    await page.goto(path);
}
const PROFE = { id: 'u1', email: 'p@example.invalid', nickname: 'Profe', role: 'editor' };
for (const [path, want] of [
    ['/?lang=es', 'EduHoot [Profe] - Aprender jugando'],
    ['/create/partidas/?lang=es', 'EduHoot [Profe] - Mis partidas'],
    ['/create/homework/?lang=es', 'EduHoot [Profe] - Homework'],
    ['/create/quiz/?id=q1&lang=es', 'EduHoot [Profe] - Geografia'],
    ['/solo/?lang=es', null],
    ['/admin-stats.html', 'EduHoot [Profe] - Admin Stats']
]) {
    test(`producció: el títol de ${path} porta l'usuari`, async ({ page }) => {
        await openProd(page, path, PROFE);
        if (want) await expect(page).toHaveTitle(want);
        else await expect(page).toHaveTitle(/^EduHoot \[Profe\]( - |$)/);
    });
}

test('producció: sense sessió el títol no canvia', async ({ page }) => {
    await openProd(page, '/create/partidas/?lang=es', null);
    await page.waitForTimeout(500);
    await expect(page).toHaveTitle('Mis partidas | EduHoot');
});
