const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// Maqueta del Generador con IA (NT26, /dev/generador-ia/): tres propuestas de disposición.
test('PoC generador IA: el asistente exige nombre y nivel y recorre los tres pasos', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/dev/generador-ia/');
    const wiz = page.locator('#wiz');
    await expect(wiz.locator('[data-step="1"]')).toBeVisible();
    await wiz.locator('#wNext').click();
    // Sin nombre ni nivel no avanza.
    await expect(wiz.locator('[data-step="1"]')).toBeVisible();
    await wiz.locator('#wName').fill('Capitales');
    await wiz.locator('#wNext').click();
    await expect(wiz.locator('[data-step="1"]')).toBeVisible();
    await wiz.locator('#wLevel').fill('1º ESO');
    await wiz.locator('#wNext').click();
    await expect(wiz.locator('[data-step="2"]')).toBeVisible();
    await expect(wiz.locator('#wPrompt')).toContainText('Devuelve solo el CSV');
    await wiz.locator('#wNext').click();
    await expect(wiz.locator('[data-step="3"]')).toBeVisible();
    await wiz.locator('#wPrev').click();
    await expect(wiz.locator('#wPreview .q')).toHaveCount(2);
    await wiz.locator('#wUpload').click();
    await expect(wiz.locator('#wStatus')).toContainText('Quiz subido');
    expect(errors).toEqual([]);
});

test('PoC generador IA: dos columnas con pestañas en ancho estrecho', async ({ page }) => {
    await page.goto('/dev/generador-ia/');
    await page.locator('.bar button[data-w="400"]').click();
    const two = page.locator('#two');
    await expect(two.locator('.tabs')).toBeVisible();
    await expect(two.locator('[data-pane="data"]')).toBeVisible();
    await expect(two.locator('[data-pane="res"]')).toBeHidden();
    await two.locator('#cGen').click();
    await expect(two.locator('[data-pane="res"]')).toBeVisible();
    await expect(two.locator('#cPrompt')).toContainText('Devuelve solo el CSV');
});
