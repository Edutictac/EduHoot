const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// Página 404: cada idioma tiene su propio texto; catalán y valenciano ya no comparten diccionario.
async function sub(page, lang) {
    await page.route(/^https:\/\//, route => route.abort());
    await page.goto('/404.html?lang=' + lang);
    return (await page.locator('[data-i18n="sub"]').textContent()).trim();
}

test('404 en catalán: forma propia («s\'acabi»), distinta del valenciano («s\'acabe»)', async ({ page }) => {
    expect(await sub(page, 'ca')).toContain("s'acabi");
});

test('404 en valenciano: sigue con su propio texto', async ({ page }) => {
    expect(await sub(page, 'va')).toContain("s'acabe");
});
