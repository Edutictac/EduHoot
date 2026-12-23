const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// «Recordar filtro» en los catálogos de quizzes (biblioteca, Solo y Multijugador): con la casilla marcada,
// el texto de la búsqueda se guarda en la sesión; sin marcar, no se guarda nada.
const catalog = [
    { id: 'a1', name: 'Geografia', tags: [], questionsCount: 1, playsCount: 0, playersCount: 0, ratingAvg: 0, ratingCount: 0, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'b2', name: 'Matematicas', tags: [], questionsCount: 1, playsCount: 0, playersCount: 0, ratingAvg: 0, ratingCount: 0, createdAt: '2026-01-02T00:00:00Z' }
];

async function mockBackend(page) {
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({ contentType: 'application/javascript', body: 'window.io=function(){return {on:function(){},emit:function(){},disconnect:function(){}};};' }));
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/public-quizzes' || pathname === '/api/quizzes') return route.fulfill({ json: catalog });
        if (pathname === '/api/tags') return route.fulfill({ json: [] });
        return route.fulfill({ json: { enabled: false } });
    });
}

const SCREENS = [
    { name: 'solo', url: '/solo/?lang=es', search: '#search', box: '#remember-filter', item: '.quiz-card, .catalog-table tbody tr' },
    { name: 'multijugador', url: '/multiplayer/?lang=es', search: '#search', box: '#remember-filter', item: '.quiz-card, .catalog-table tbody tr' },
    { name: 'biblioteca', url: '/create/?lang=es', search: '#library-search', box: '#library-remember-filter', item: '.library-card, .catalog-table tbody tr, .quiz-card' }
];

for (const s of SCREENS) {
    test(`${s.name}: «Recordar filtro» marcado guarda el texto en la sesión y al volver sigue ahí`, async ({ page }) => {
        await mockBackend(page);
        await page.goto(s.url);
        await expect(page.locator(s.box)).toBeVisible();
        await expect(page.locator(s.box)).not.toBeChecked();
        await expect(page.locator(s.box).locator('xpath=..')).toContainText('Recordar filtro');
        await page.locator(s.search).fill('geo');
        await page.locator(s.box).check();
        await page.goto(s.url);
        await expect(page.locator(s.search)).toHaveValue('geo');
        await expect(page.locator(s.box)).toBeChecked();
        // Seguir escribiendo con la casilla marcada actualiza lo guardado.
        await page.locator(s.search).fill('mat');
        await page.goto(s.url);
        await expect(page.locator(s.search)).toHaveValue('mat');
        // Al desmarcar se olvida.
        await page.locator(s.box).uncheck();
        await page.goto(s.url);
        await expect(page.locator(s.search)).toHaveValue('');
        await expect(page.locator(s.box)).not.toBeChecked();
    });

    test(`${s.name}: sin marcar «Recordar filtro» el texto no se guarda`, async ({ page }) => {
        await mockBackend(page);
        await page.goto(s.url);
        await page.locator(s.search).fill('geo');
        await page.goto(s.url);
        await expect(page.locator(s.search)).toHaveValue('');
    });
}
