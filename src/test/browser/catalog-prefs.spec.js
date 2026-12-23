const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// NT23, NT24, NT25: los catálogos de Solo y Multijugador comparten las seis opciones de orden, la vista de
// tarjetas o lista, y recuerdan cada elección con clave propia (orden en la sesión; vista en el navegador).
const catalog = [
    { id: 'q1', name: 'Geografia', tags: ['mapes'], questionsCount: 5, playsCount: 30, playersCount: 12, ratingAvg: 3, ratingCount: 2, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'q2', name: 'Àlgebra', tags: ['mates'], questionsCount: 12, playsCount: 20, ratingAvg: 5, ratingCount: 1, createdAt: '2026-03-01T00:00:00Z' },
    { id: 'q3', name: 'Biologia', tags: [], questionsCount: 2, playsCount: 10, ratingAvg: 0, ratingCount: 0, createdAt: '2026-02-01T00:00:00Z' }
];

async function mock(page) {
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/public-quizzes') return route.fulfill({ json: catalog });
        return route.fulfill({ json: {} });
    });
}

for (const screen of [{ name: 'solo', url: '/solo/?lang=es', key: 'solo' }, { name: 'multijugador', url: '/multiplayer/?lang=es', key: 'multiplayer' }]) {
    test(`${screen.name}: seis opciones de orden y mismo orden que la biblioteca`, async ({ page }) => {
        await mock(page);
        await page.goto(screen.url);
        await expect(page.locator('#public-list .card').first()).toBeVisible();
        const values = await page.locator('#sort option').evaluateAll(opts => opts.map(o => o.value));
        expect(values).toEqual(['newest', 'oldest', 'rating', 'played', 'alpha-asc', 'alpha-desc']);
        await page.locator('#sort').selectOption('oldest');
        await expect(page.locator('#public-list .card h3').first()).toHaveText('Geografia');
        await page.locator('#sort').selectOption('newest');
        await expect(page.locator('#public-list .card h3').first()).toHaveText('Àlgebra');
    });

    test(`${screen.name}: la vista lista y el orden se recuerdan con clave propia`, async ({ page }) => {
        await mock(page);
        await page.goto(screen.url);
        await expect(page.locator('#public-list .card').first()).toBeVisible();
        await page.locator('#sort').selectOption('alpha-asc');
        await page.locator('#catalog-view-detail').click();
        await expect(page.locator('#catalog-table tbody tr')).toHaveCount(3);
        await expect(page.locator('#catalog-table tbody tr').first()).toContainText('Àlgebra');
        await page.reload();
        await expect(page.locator('#catalog-table')).toBeVisible();
        await expect(page.locator('#sort')).toHaveValue('alpha-asc');
        expect(await page.evaluate(() => localStorage.getItem('eduhoot-view-' + (location.pathname.indexOf('multiplayer') >= 0 ? 'multiplayer' : 'solo')))).toBe('detail');
        expect(await page.evaluate(() => sessionStorage.getItem('eduhoot-sort-' + (location.pathname.indexOf('multiplayer') >= 0 ? 'multiplayer' : 'solo')))).toBe('alpha-asc');
        await page.locator('#catalog-view-cards').click();
        await expect(page.locator('#public-list .card').first()).toBeVisible();
    });
}
