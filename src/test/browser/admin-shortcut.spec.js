const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// F8 (y Alt+Shift+A) lleva a /admin solo si la sesión es de admin; no actúa al escribir ni con otras combinaciones.
async function open(page, user) {
    const visited = [];
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/admin', route => { visited.push('/admin'); return route.fulfill({ contentType: 'text/html', body: '<title>admin</title>' }); });
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/auth/me') return user ? route.fulfill({ json: user }) : route.fulfill({ status: 401, json: {} });
        if (pathname === '/api/quizzes') return route.fulfill({ json: [] });
        return route.fulfill({ json: { enabled: false } });
    });
    await page.goto('/create/index.html?lang=es');
    await page.waitForLoadState('load');
    return visited;
}

test('un admin llega a /admin con F8 y con Alt+Shift+A', async ({ page }) => {
    const visited = await open(page, { id: 'a', role: 'admin' });
    await page.keyboard.press('F8');
    await expect.poll(() => visited.length).toBe(1);
    await expect(page).toHaveURL(/\/admin$/);
    const again = await open(page, { id: 'a', role: 'admin' });
    await page.keyboard.press('Alt+Shift+KeyA');
    await expect.poll(() => again.length).toBe(1);
});

test('un editor o una persona sin sesión no se mueve', async ({ page }) => {
    for (const user of [{ id: 'e', role: 'editor' }, null]) {
        const visited = await open(page, user);
        await page.keyboard.press('F8');
        await page.keyboard.press('Alt+Shift+KeyA');
        await page.waitForTimeout(300);
        expect(visited).toEqual([]);
        await expect(page).not.toHaveURL(/\/admin$/);
    }
});

test('no actúa mientras se escribe en un campo ni con otras combinaciones', async ({ page }) => {
    const visited = await open(page, { id: 'a', role: 'admin' });
    await page.evaluate(() => { const i = document.createElement('input'); i.id = 'probe'; document.body.appendChild(i); i.focus(); });
    await expect(page.locator('#probe')).toBeFocused();
    await page.keyboard.press('Alt+Shift+KeyA');
    await page.waitForTimeout(300);
    expect(visited).toEqual([]);
    await page.evaluate(() => document.getElementById('probe').blur());
    await page.keyboard.press('Shift+F8');
    await page.keyboard.press('Control+F8');
    await page.keyboard.press('Alt+KeyA');
    await page.keyboard.press('Shift+KeyA');
    await page.keyboard.press('Control+Alt+Shift+KeyA');
    await page.waitForTimeout(300);
    expect(visited).toEqual([]);
});
