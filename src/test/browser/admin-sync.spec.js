const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

const CANDIDATES = {
    quizzes: [{ key: '1', label: 'Mates <b>1</b>', owner: 'prof@x.es', date: '2026-11-01T10:00:00Z' }, { key: '2', label: 'Lengua', owner: 'prof@x.es', date: null }],
    gameHistory: [{ key: 'h1', label: 'Mates (PIN 123456)', owner: 'u1', date: '2026-11-02T10:00:00Z' }],
    homeworks: [{ key: 'ABCD2345', label: 'Deber 1', owner: 'Prof', date: 1 }]
};
const PREVIEW = {
    env: 'stage', source: 'prod', obfuscated: true,
    items: [
        { kind: 'quizzes', key: 'prod:1', label: 'Mates', status: 'new', actions: ['skip', 'copy'], defaultAction: 'copy', warnings: [] },
        { kind: 'homeworks', key: 'prod:ABCD2345', label: 'Deber 1', status: 'exists', actions: ['skip', 'overwrite', 'copy'], defaultAction: 'skip', warnings: ['owner-missing'] }
    ]
};

async function open(page, data = {}) {
    const calls = { exports: [], applies: [], queries: [] };
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', async route => {
        const request = route.request();
        const url = new URL(request.url());
        const p = url.pathname;
        if (p === '/api/auth/me') return route.fulfill({ json: { id: 'a', role: 'admin' } });
        if (p === '/api/admin/sync/candidates') {
            calls.queries.push(url.search);
            const k = url.searchParams.get('kind');
            return route.fulfill({ json: { env: 'stage', truncated: false, items: (data.candidates || CANDIDATES)[k] } });
        }
        if (p === '/api/admin/sync/export') {
            calls.exports.push(request.postDataJSON());
            return route.fulfill({ contentType: 'application/json', headers: { 'Content-Disposition': 'attachment; filename="eduhoot-sync-stage.json"' }, body: '{"schema":1}' });
        }
        if (p === '/api/admin/sync/preview') return route.fulfill({ json: data.preview || PREVIEW });
        if (p === '/api/admin/sync/apply') {
            calls.applies.push(request.postData());
            return route.fulfill({ json: { env: 'stage', created: 1, updated: 0, skipped: 1, items: [{ kind: 'homeworks', key: 'prod:ABCD2345', result: 'owner-missing' }] } });
        }
        return route.fulfill({ json: {} });
    });
    await page.goto('/admin-sync.html');
    await page.waitForLoadState('load');
    return calls;
}

test('lista candidatos y muestra el texto como texto, no como HTML', async ({ page }) => {
    await open(page);
    await expect(page.locator('#sync-list li')).toHaveCount(2);
    await expect(page.locator('#sync-list')).toContainText('Mates <b>1</b>');
    await expect(page.locator('#sync-download')).toBeDisabled();
});

test('la selección se conserva al cambiar de pestaña y se exporta ofuscada por defecto', async ({ page }) => {
    const calls = await open(page);
    await page.locator('#sync-list input[data-key="1"]').check();
    await page.locator('.sync-tabs [data-kind="homeworks"]').click();
    await page.locator('#sync-list input[data-key="ABCD2345"]').check();
    await page.locator('.sync-tabs [data-kind="quizzes"]').click();
    await expect(page.locator('#sync-list input[data-key="1"]')).toBeChecked();
    await expect(page.locator('#sync-download')).toHaveText('Descargar paquete (2)');
    const download = page.waitForEvent('download');
    await page.locator('#sync-download').click();
    expect((await download).suggestedFilename()).toBe('eduhoot-sync-stage.json');
    expect(calls.exports).toEqual([{ obfuscate: true, includeImages: false, quizzes: ['1'], gameHistory: [], homeworks: ['ABCD2345'] }]);
});

test('marcar «incluir imágenes» lo envía al servidor', async ({ page }) => {
    const calls = await open(page);
    await page.locator('#sync-select-all').click();
    await page.locator('#sync-images').check();
    await page.locator('#sync-download').click();
    await expect.poll(() => calls.exports.length).toBe(1);
    expect(calls.exports[0].includeImages).toBe(true);
});

test('desmarcar ofuscar lo envía al servidor', async ({ page }) => {
    const calls = await open(page);
    await page.locator('#sync-select-all').click();
    await page.locator('#sync-obfuscate').uncheck();
    await page.locator('#sync-download').click();
    await expect.poll(() => calls.exports.length).toBe(1);
    expect(calls.exports[0].obfuscate).toBe(false);
    expect(calls.exports[0].quizzes).toEqual(['1', '2']);
});

test('previsualiza, exige escribir el entorno y envía las acciones elegidas', async ({ page }) => {
    const calls = await open(page);
    await page.locator('#sync-file').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from('{"schema":1}') });
    await page.locator('#sync-preview').click();
    await expect(page.locator('#sync-table tbody tr')).toHaveCount(2);
    await expect(page.locator('#sync-confirm-word')).toHaveText('stage');
    await expect(page.locator('#sync-table tbody tr').nth(1)).toContainText('Propietario sin cuenta aquí');
    await page.locator('#sync-table tbody tr').nth(1).locator('select').selectOption('overwrite');
    await expect(page.locator('#sync-apply')).toBeDisabled();
    await page.locator('#sync-confirm').fill('prod');
    await expect(page.locator('#sync-apply')).toBeDisabled();
    await page.locator('#sync-confirm').fill('stage');
    await expect(page.locator('#sync-apply')).toBeEnabled();
    await page.locator('#sync-apply').click();
    await expect(page.locator('#sync-report')).toContainText('1 creados, 0 actualizados, 1 omitidos');
    expect(calls.applies[0]).toContain('"quizzes|prod:1":"copy"');
    expect(calls.applies[0]).toContain('"homeworks|prod:ABCD2345":"overwrite"');
});

test('el enlace está en el menú de estadísticas', async ({ page }) => {
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => route.fulfill({ json: {} }));
    await page.goto('/admin-stats.html');
    await expect(page.locator('.admin-nav a[href="/admin/sync"]')).toBeVisible();
});

const MANY = { quizzes: Array.from({ length: 60 }, (_, i) => ({ key: String(i + 1), label: 'Quiz ' + String(i + 1).padStart(2, '0'), owner: 'p@x.es', date: null })), gameHistory: [], homeworks: [] };

test('paginador de la lista: 10 por página, la selección se conserva entre páginas y el tamaño se recuerda', async ({ page }) => {
    await open(page, { candidates: MANY });
    await expect(page.locator('#sync-list li')).toHaveCount(10);
    await expect(page.locator('#sync-size')).toHaveValue('10');
    await expect(page.locator('#sync-page-info')).toHaveText('Página 1 de 6');
    await expect(page.locator('#sync-prev')).toBeDisabled();
    await page.locator('#sync-list input[data-key="3"]').check();
    await page.locator('#sync-next').click();
    await expect(page.locator('#sync-page-info')).toHaveText('Página 2 de 6');
    await expect(page.locator('#sync-list li').first()).toContainText('Quiz 11');
    await page.locator('#sync-list input[data-key="15"]').check();
    await page.locator('#sync-next').click();
    await page.locator('#sync-prev').click();
    await expect(page.locator('#sync-list input[data-key="15"]')).toBeChecked();
    await expect(page.locator('#sync-download')).toHaveText('Descargar paquete (2)');
    for (let i = 0; i < 4; i++) await page.locator('#sync-next').click();
    await expect(page.locator('#sync-page-info')).toHaveText('Página 6 de 6');
    await expect(page.locator('#sync-next')).toBeDisabled();

    await page.locator('#sync-size').selectOption('25');
    await expect(page.locator('#sync-page-info')).toHaveText('Página 1 de 3');
    await expect(page.locator('#sync-list li')).toHaveCount(25);
    await page.reload();
    await expect(page.locator('#sync-size')).toHaveValue('25');
    await expect(page.locator('#sync-list li')).toHaveCount(25);
});

test('«Marcar todos los resultados» marca todas las páginas y buscar vuelve a la primera', async ({ page }) => {
    const calls = await open(page, { candidates: MANY });
    await page.locator('#sync-next').click();
    await page.locator('#sync-select-all').click();
    await expect(page.locator('#sync-download')).toHaveText('Descargar paquete (60)');
    await page.locator('#sync-q').fill('Quiz');
    await expect(page.locator('#sync-page-info')).toHaveText('Página 1 de 6');
    await page.locator('#sync-download').click();
    await expect.poll(() => calls.exports.length).toBe(1);
    expect(calls.exports[0].quizzes).toHaveLength(60);
});

test('con pocos resultados no se muestra el paginador', async ({ page }) => {
    await open(page);
    await expect(page.locator('#sync-pager')).toBeHidden();
});

test('previsualización paginada: las acciones elegidas en otra página se envían todas', async ({ page }) => {
    const items = Array.from({ length: 30 }, (_, i) => ({ kind: 'quizzes', key: 'prod:' + (i + 1), label: 'Quiz ' + (i + 1), status: 'exists', actions: ['skip', 'overwrite', 'copy'], defaultAction: 'skip', warnings: [] }));
    const calls = await open(page, { preview: { env: 'stage', source: 'prod', obfuscated: true, items } });
    await page.locator('#sync-file').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from('{"schema":1}') });
    await page.locator('#sync-preview').click();
    await expect(page.locator('#sync-table tbody tr')).toHaveCount(10);
    await expect(page.locator('#sync-prev-info')).toHaveText('Página 1 de 3');
    await page.locator('#sync-table tbody tr').first().locator('select').selectOption('overwrite');
    await page.locator('#sync-prev-next').click();
    await page.locator('#sync-prev-next').click();
    await expect(page.locator('#sync-prev-info')).toHaveText('Página 3 de 3');
    await expect(page.locator('#sync-table tbody tr')).toHaveCount(10);
    await page.locator('#sync-table tbody tr').last().locator('select').selectOption('copy');
    await page.locator('#sync-prev-prev').click();
    await page.locator('#sync-prev-prev').click();
    await expect(page.locator('#sync-table tbody tr').first().locator('select')).toHaveValue('overwrite');
    await page.locator('#sync-confirm').fill('stage');
    await page.locator('#sync-apply').click();
    await expect.poll(() => calls.applies.length).toBe(1);
    const body = calls.applies[0];
    expect(body).toContain('"quizzes|prod:1":"overwrite"');
    expect(body).toContain('"quizzes|prod:30":"copy"');
    expect(body).toContain('"quizzes|prod:15":"skip"');
});

test('mismo aspecto que la biblioteca: botones, barra de búsqueda, tabla y paginador con sus clases, sin desbordar', async ({ page }) => {
    await open(page);
    await expect(page.locator('#sync-download')).toHaveClass(/\bbtn\b.*\bbtn-primary\b/);
    await expect(page.locator('#sync-select-all')).toHaveClass(/\bbtn-ghost\b/);
    await expect(page.locator('.sync-tabs button').first()).toHaveClass(/\bbtn\b/);
    await expect(page.locator('#sync-q').locator('xpath=..')).toHaveClass(/\bfilter-bar\b/);
    await expect(page.locator('.lp-title')).toContainText('Sincronizar');
    await expect(page.locator('#sync-table')).toHaveClass(/\bhw-table\b/);
    // Los botones tienen el aspecto de la biblioteca: esquinas redondeadas del sistema de botones, no el botón nativo.
    const radius = await page.locator('#sync-download').evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius));
    expect(radius).toBeGreaterThanOrEqual(8);
    // El mismo pie que la biblioteca.
    await expect(page.locator('footer.ett-footer .ett-footer__links a')).toHaveText(['Privacidad', 'Galetes', 'Código fuente', 'AGPL-3.0']);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
});
