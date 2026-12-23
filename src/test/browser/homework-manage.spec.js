const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// Deures, lado del docente (/create/homework/). La API se simula con page.route; el servidor real
// ya se prueba en test/integration/homework.test.js.
const USER = { id: 't1', email: 't1@example.org', role: 'editor', nickname: 'Docent' };
const DAY = 24 * 3600 * 1000;
const HW = (over = {}) => ({ code: 'ABCD2345', title: 'Capitales', quizName: 'Quiz de capitales', totalQuestions: 3, maxAttempts: 1, deadline: Date.now() + 2 * DAY, open: true, status: 'open', createdAt: Date.now(), students: 2, finishedAttempts: 1, ...over });

async function setup(page, { user = USER, routes } = {}) {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.__errors = errors;
    page.__calls = [];
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => route.fulfill({ json: {} }));
    await page.route('**/api/auth/me', route => (user ? route.fulfill({ json: user }) : route.fulfill({ status: 401, json: { error: 'no' } })));
    await page.route('**/api/quizzes/7', route => route.fulfill({ json: { id: 7, name: 'Capitales' } }));
    if (routes) await routes(page);
}
test.afterEach(async ({ page }) => { expect(page.__errors || []).toEqual([]); });

test('sin sesión: pide iniciar sesión', async ({ page }) => {
    await setup(page, { user: null });
    await page.goto('/create/homework/?lang=es');
    await expect(page.locator('#hwNeedLogin')).toBeVisible();
});

test('crear un deber desde un quiz: envía las opciones y muestra el enlace para compartir', async ({ page }) => {
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks', route => {
                p.__calls.push(route.request().postDataJSON());
                return route.fulfill({ json: { ok: true, homework: HW() } });
            });
        }
    });
    await page.goto('/create/homework/?quiz=7&lang=es');
    await expect(page.locator('#hwFTitle')).toHaveValue('Capitales');
    await page.locator('#hwFTitle').fill('Capitales de Europa');
    await page.locator('#hwFDeadline').fill('2030-05-20T23:59');
    await page.locator('#hwFAttempts').selectOption('3');
    await page.locator('#hwFTime').selectOption('30');
    await page.locator('#hwFShuffle').uncheck();
    await page.locator('#hwCreateBtn').click();

    await expect(page.locator('#hwLink')).toHaveText(/\/homework\/\?code=ABCD2345$/);
    await expect(page.locator('#hwCode')).toHaveText('ABCD2345');
    const body = page.__calls[0];
    expect(body).toMatchObject({ quizId: '7', title: 'Capitales de Europa', maxAttempts: 3, options: { showCorrectAnswers: true, randomAnswers: false, timePerQuestion: 30 } });
    expect(body.deadline).toBe(new Date('2030-05-20T23:59').getTime());
    await page.locator('#hwCopyBtn').click();
});

test('crear: el error del servidor se muestra y se puede corregir', async ({ page }) => {
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks', route => route.fulfill({ status: 400, json: { error: 'deadline-too-soon' } }));
        }
    });
    await page.goto('/create/homework/?quiz=7&lang=es');
    await page.locator('#hwCreateBtn').click();
    await expect(page.locator('#hwFormError')).toContainText('al menos 1 minuto');
    await expect(page.locator('#hwCreateBtn')).toBeEnabled();
});

test('lista: estados, cerrar, reabrir vencido con fecha nueva y borrar en dos pasos', async ({ page }) => {
    let list = [HW(), HW({ code: 'ZZZZ2222', title: 'Vencido', deadline: Date.now() - DAY, open: false, maxAttempts: 3, scoring: 'average' }), HW({ code: 'UUUU3333', title: 'Sin límite', maxAttempts: 0 })];
    // Tots els deures en una mateixa pàgina (en mòbil el paginador automàtic en mostraria menys).
    await page.addInitScript(() => localStorage.setItem('eduhoot-pagesize-deberes', '24'));
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks', route => route.fulfill({ json: list }));
            await p.route('**/api/homeworks/*', route => {
                const req = route.request();
                p.__calls.push({ method: req.method(), url: req.url().split('/').pop(), body: req.postDataJSON() });
                if (req.method() === 'DELETE') list = list.filter((h) => !req.url().endsWith(h.code));
                if (req.method() === 'PATCH') list = list.map((h) => (req.url().endsWith(h.code) ? { ...h, ...(req.postDataJSON().status ? { status: req.postDataJSON().status } : { deadline: req.postDataJSON().deadline, status: 'open', open: true }) } : h));
                return route.fulfill({ json: { ok: true } });
            });
        }
    });
    await page.goto('/create/homework/?lang=es');
    const first = page.locator('.hw-item[data-code="ABCD2345"]');
    const old = page.locator('.hw-item[data-code="ZZZZ2222"]');
    await expect(first.locator('.hw-badge')).toHaveText('Abierto');
    await expect(first.locator('.hw-badge')).toHaveCSS('background-color', 'rgb(187, 247, 208)');
    await expect(old.locator('.hw-badge')).toHaveText('Vencido');
    await expect(first.locator('.hw-link')).toHaveText(/\/homework\/\?code=ABCD2345$/);
    await expect(first).toHaveCSS('border-top-color', 'rgb(41, 128, 185)');
    await expect(first.locator('.hw-attempts')).toHaveText('Intentos: 1');
    // Orden de los iconos: resultados, CSV, copiar enlace.
    await expect(first.locator('.hw-actions > .btn').nth(0)).toHaveClass(/hw-results/);
    await expect(first.locator('.hw-actions > .btn').nth(1)).toHaveClass(/hw-csv/);
    await expect(first.locator('.hw-actions > .btn').nth(2)).toHaveClass(/hw-copy/);
    await expect(old.locator('.hw-attempts')).toHaveText('Intentos: 3 · La media de los intentos');
    await expect(page.locator('.hw-item[data-code="UUUU3333"] .hw-attempts')).toHaveText('Intentos: Ilimitados · El mejor intento');
    await expect(first.locator('.hw-results')).toHaveAttribute('href', '/create/homework/?code=ABCD2345');
    await expect(first.locator('.hw-results + .hw-csv')).toHaveAttribute('href', '/api/homeworks/ABCD2345/report.csv');

    await first.locator('.hw-toggle').click();
    await expect(first.locator('.hw-badge')).toHaveText('Cerrado');
    // Cada estado tiene su color: abierto (verde), cerrado (ámbar) y vencido (rojo).
    const color = (loc) => loc.evaluate((el) => getComputedStyle(el).backgroundColor);
    const colors = [await color(first.locator('.hw-badge')), await color(old.locator('.hw-badge'))];
    expect(colors[0]).toBe('rgb(253, 230, 138)');
    expect(colors[1]).toBe('rgb(254, 202, 202)');
    expect(page.__calls.at(-1)).toEqual({ method: 'PATCH', url: 'ABCD2345', body: { status: 'closed' } });
    // Cerrado con plazo vigente: también pide la fecha de cierre (con la actual propuesta) para poder cambiarla.
    await first.locator('.hw-reopen').click();
    await expect(first.locator('.hw-new-deadline')).toBeVisible();
    await expect(first.locator('.hw-new-deadline')).not.toHaveValue('');
    await first.locator('.hw-new-deadline').fill('2032-02-02T09:30');
    await first.locator('.hw-reopen-ok').click();
    await expect(first.locator('.hw-badge')).toHaveText('Abierto');
    expect(page.__calls.at(-1).body.deadline).toBe(new Date('2032-02-02T09:30').getTime());

    // Vencido: pide fecha nueva; el botón pasa a «Cancelar» (🔒) y, al pulsarlo, vuelve a «Reabrir».
    await old.locator('.hw-reopen').click();
    await expect(old.locator('.hw-reopen')).toHaveAttribute('title', 'Cancelar');
    await expect(old.locator('.hw-reopen .lp-ico')).toHaveText('🔒');
    await old.locator('.hw-reopen').click();
    await expect(old.locator('.hw-new-deadline')).toHaveCount(0);
    await expect(old.locator('.hw-reopen')).toHaveAttribute('title', 'Reabrir');
    await expect(old.locator('.hw-reopen .lp-ico')).toHaveText('🕗');
    await old.locator('.hw-reopen').click();
    await old.locator('.hw-new-deadline').fill('2031-01-01T10:00');
    await old.locator('.hw-reopen-ok').click();
    await expect(old.locator('.hw-badge')).toHaveText('Abierto');
    expect(page.__calls.at(-1).body.deadline).toBe(new Date('2031-01-01T10:00').getTime());

    // Borrar: primero confirma.
    await first.locator('.hw-delete').click();
    expect(page.__calls.some((c) => c.method === 'DELETE')).toBe(false);
    await expect(first.locator('.hw-delete')).toContainText('¿Seguro?');
    await first.locator('.hw-delete').click();
    await expect(first).toHaveCount(0);
});

test('lista: «Por página» ofrece las mismas opciones que la biblioteca (6, 12, 24, 48 y 96)', async ({ page }) => {
    await setup(page, { routes: async (p) => { await p.route('**/api/homeworks', route => route.fulfill({ json: [HW()] })); } });
    await page.goto('/create/homework/?lang=es');
    const options = page.locator('#lpPager select').last().locator('option');
    await expect(options).toHaveText(['Ajustar a la ventana', '6', '12', '24', '48', '96']);
    await page.locator('#lpPager select').last().selectOption('96');
    await expect(page.locator('#lpPager select').last()).toHaveValue('96');
});

test('lista: el campo de filtro busca por nombre de quiz, título o autor', async ({ page }) => {
    await setup(page, { routes: async (p) => { await p.route('**/api/homeworks', route => route.fulfill({ json: [HW({ code: 'AAAA1111', title: 'Rios', quizName: 'Geografia', quizId: 7 }), HW({ code: 'BBBB2222', title: 'Sumas', quizName: 'Matematicas' })] })); } });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-deberes', 'cards'));
    await page.goto('/create/homework/?lang=es');
    await expect(page.locator('.hw-item')).toHaveCount(2);
    await expect(page.locator('#lpCount')).toHaveText('Total: 2');
    // El número del quiz junto a su nombre.
    await expect(page.locator('.hw-item').first().locator('.quiz-no')).toHaveText('#7');
    await page.locator('#lpFilter').fill('MATEMÁTICAS');
    await expect(page.locator('#lpCount')).toHaveText('Total: 1 de 2');
    await expect(page.locator('.hw-item')).toHaveCount(1);
    // Recordado al recargar, y compartido con «Partidas» (la misma clave de sesión).
    await page.reload();
    await expect(page.locator('#lpFilter')).toHaveValue('MATEMÁTICAS');
    expect(await page.evaluate(() => sessionStorage.getItem('eduhoot-list-filter'))).toBe('MATEMÁTICAS');
    await expect(page.locator('.hw-item')).toHaveCount(1);
    await page.locator('#lpFilter').fill('zzz');
    await expect(page.locator('#hwNoResults')).toBeVisible();
});

test('lista: sin deberes (p. ej. de un quiz) no hay filtro de texto; con texto escrito siempre se puede borrar', async ({ page }) => {
    await setup(page, { routes: async (p) => { await p.route('**/api/homeworks**', route => route.fulfill({ json: [] })); } });
    await page.goto('/create/homework/?lang=es&quizId=7&quizName=Capitales');
    await expect(page.locator('.lp-quizfilter')).toContainText('Capitales');
    await expect(page.locator('#lpFilter')).toHaveCount(0);
});

test('lista: ?quizId filtra los deberes por ese quiz y avisa', async ({ page }) => {
    const urls = [];
    await setup(page, { routes: async (p) => { await p.route('**/api/homeworks**', route => { urls.push(route.request().url()); return route.fulfill({ json: [HW()] }); }); } });
    await page.addInitScript(() => sessionStorage.setItem('eduhoot-list-filter', 'zzz'));
    await page.goto('/create/homework/?lang=es&quizId=7&quizName=Capitales');
    await expect(page.locator('#lpFilter')).toBeVisible();
    await expect(page.locator('#lpFilter')).toHaveValue('');
    await expect(page.locator('#lpCount')).toHaveText('Total: 1');
    await expect(page.locator('.lp-quizfilter')).toContainText('Capitales');
    await expect(page.locator('.lp-quizfilter__quiz')).toHaveAttribute('href', '/create/quiz/?id=7');
    await expect(page.locator('.lp-quizfilter__clear')).toHaveAttribute('href', '/create/homework/');
    // Al lado de «Ver todos»: el icono de las partidas de este mismo quiz.
    const other = page.locator('.lp-quizfilter__other');
    await expect(other).toHaveText('🕹️');
    await expect(other).toHaveAttribute('href', '/create/partidas/?quizId=7&quizName=Capitales');
    await expect(other).toHaveAttribute('title', 'Ver las partidas de este cuestionario');
    expect(urls.some(u => u.includes('quizId=7'))).toBe(true);
});

test('lista en vista detalle: las columnas no se solapan (límite, intentos…) en varios anchos', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'En móvil la lista se convierte en tarjetas.');
    await setup(page, { routes: async (p) => { await p.route('**/api/homeworks**', route => route.fulfill({ json: [HW({ code: 'AAAA1111', title: 'Rios de Europa', maxAttempts: 0, deadline: new Date('2026-12-18T23:59:00').getTime(), ownerName: 'Marta' }), HW({ code: 'BBBB2222', title: 'Sumas', maxAttempts: 3 })] })); } });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-deberes', 'detail'));
    for (const width of [1100, 1280, 1600, 1920, 2560]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/create/homework/?lang=es');
        await expect(page.locator('#hwDetail tbody tr')).toHaveCount(2);
        // Ningún texto de una celda se sale de su columna: el contenido cabe en el ancho de su celda.
        const clipped = await page.locator('#hwDetail tbody tr').first().locator('td').evaluateAll((cells) => cells
            .filter((c) => !c.classList.contains('hw-d-actions'))
            .filter((c) => { const range = document.createRange(); range.selectNodeContents(c); return range.getBoundingClientRect().right > c.getBoundingClientRect().right - parseFloat(getComputedStyle(c).paddingRight) + 1; })
            .map((c) => c.className || c.dataset.label));
        expect(clipped, 'columnas desbordadas a ' + width + ' px').toEqual([]);
        // Y las cajas de celdas contiguas no se pisan.
        const boxes = await page.locator('#hwDetail thead th').evaluateAll((ths) => ths.map((t) => { const r = t.getBoundingClientRect(); return [r.left, r.right]; }));
        for (let i = 1; i < boxes.length; i += 1) expect(boxes[i][0]).toBeGreaterThanOrEqual(boxes[i - 1][1] - 1);
    }
});

test('lista en vista detalle: sin columna «Quiz»; el título enlaza a la pantalla del quiz si se puede ver', async ({ page }) => {
    await setup(page, { routes: async (p) => { await p.route('**/api/homeworks', route => route.fulfill({ json: [HW({ code: 'AAAA1111', title: 'Rios de Europa', quizName: 'Geografia', quizId: 7, quizViewable: true }), HW({ code: 'BBBB2222', title: 'Sumas', quizName: 'Matematicas', quizId: 8, quizViewable: false })] })); } });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-deberes', 'detail'));
    await page.goto('/create/homework/?lang=es');
    await expect(page.locator('#hwDetail thead th', { hasText: 'Quiz' })).toHaveCount(0);
    await expect(page.locator('#hwDetail .hw-d-quiz')).toHaveCount(0);
    const rows = page.locator('#hwDetail tbody tr');
    await expect(rows.nth(0).locator('td.hw-d-title a.quiz-link')).toHaveAttribute('href', '/create/quiz/?id=7');
    await expect(rows.nth(0).locator('td.hw-d-title a.quiz-link')).toHaveText('Rios de Europa');
    await expect(rows.nth(1).locator('td.hw-d-title a')).toHaveCount(0);
    // El enlace no usa el azul del navegador: toma el color del texto.
    const linkColor = await rows.nth(0).locator('td.hw-d-title a').evaluate((el) => getComputedStyle(el).color);
    const textColor = await rows.nth(0).locator('td.hw-d-title').evaluate((el) => getComputedStyle(el).color);
    expect(linkColor).toBe(textColor);
});

test('resultados: la administración cambia el nombre y quita alumnos o intentos; el resto no ve los botones', async ({ page }) => {
    let rows = [
        { name: 'Ana', icon: '🦊', state: 'finished', attempts: 2, bestScore: 2500, correctCount: 3, wrongCount: 0, answered: 3, attemptList: [{ attemptNo: 1, finished: true, score: 1000, correctCount: 1, wrongCount: 2, answers: [] }, { attemptNo: 2, finished: true, score: 2500, correctCount: 3, wrongCount: 0, answers: [] }] },
        { name: 'Bruno', icon: '', state: 'finished', attempts: 1, bestScore: 900, correctCount: 1, wrongCount: 1, answered: 2, attemptList: [{ attemptNo: 1, finished: true, score: 900, correctCount: 1, wrongCount: 1, answers: [] }] }
    ];
    const calls = [];
    const admin = { id: 'admin-1', email: 'admin@example.invalid', role: 'admin', nickname: 'Admin' };
    for (const user of [USER, admin]) {
        await setup(page, {
            user,
            routes: async (p) => {
                await p.route('**/api/homeworks/ABCD2345/results', route => route.fulfill({ json: {
                    homework: HW({ maxAttempts: 3 }), students: rows.length, finishedAttempts: 3, rows,
                    questionStats: [{ number: 1, question: 'P1', type: 'quiz', answered: 2, correct: 2 }]
                } }));
                await p.route(/\/api\/homeworks\/ABCD2345\/(students|attempts)/, route => {
                    const req = route.request();
                    const url = new URL(req.url());
                    calls.push({ method: req.method(), path: url.pathname, name: url.searchParams.get('name'), attemptNo: url.searchParams.get('attemptNo'), body: req.postData() ? req.postDataJSON() : null });
                    if (req.method() === 'PATCH') rows = rows.map((r) => (r.name === req.postDataJSON().from ? { ...r, name: req.postDataJSON().to } : r));
                    else if (url.pathname.endsWith('/students')) rows = rows.filter((r) => r.name !== url.searchParams.get('name'));
                    else rows = rows.map((r) => (r.name === url.searchParams.get('name') ? { ...r, attempts: 1, attemptList: [{ ...r.attemptList[1], attemptNo: 1 }] } : r));
                    return route.fulfill({ json: { ok: true } });
                });
            }
        });
        await page.goto('/create/homework/?code=ABCD2345&lang=es');
        await expect(page.locator('#hwStudents tbody tr')).toHaveCount(2);
        if (user === USER) {
            await expect(page.locator('.hw-row-rename, .hw-row-delete')).toHaveCount(0);
            await page.unrouteAll({ behavior: 'ignoreErrors' });
        }
    }
    // Cambiar el nombre.
    await page.locator('#hwStudents tbody tr').nth(1).locator('.hw-row-rename').click();
    await expect(page.locator('.eh-dialog__input')).toHaveValue('Bruno');
    await page.locator('.eh-dialog__input').fill('Berta');
    await page.locator('.eh-dialog__ok').click();
    await expect(page.locator('#hwStudents tbody tr').nth(1)).toContainText('Berta');
    expect(calls[0]).toMatchObject({ method: 'PATCH', body: { from: 'Bruno', to: 'Berta' } });
    // Quitar un intento (con confirmación).
    await page.locator('#hwAttempts tbody tr').first().locator('.hw-row-delete').click();
    await expect(page.locator('.eh-dialog__message')).toContainText('intento 1');
    await page.locator('.eh-dialog__ok').click();
    await expect(page.locator('#hwAttempts tbody tr')).toHaveCount(2);
    expect(calls[1]).toMatchObject({ method: 'DELETE', path: '/api/homeworks/ABCD2345/attempts', name: 'Ana', attemptNo: '1' });
    // Quitar a un alumno entero.
    await page.locator('#hwStudents tbody tr').nth(0).locator('.hw-row-delete').click();
    await page.locator('.eh-dialog__cancel').click();
    await expect(page.locator('#hwStudents tbody tr')).toHaveCount(2);
    await page.locator('#hwStudents tbody tr').nth(0).locator('.hw-row-delete').click();
    await page.locator('.eh-dialog__ok').click();
    await expect(page.locator('#hwStudents tbody tr')).toHaveCount(1);
    expect(calls[2]).toMatchObject({ method: 'DELETE', path: '/api/homeworks/ABCD2345/students', name: 'Ana' });
});

for (const [max, visible] of [[1, false], [3, true], [0, true]]) {
    test(`resultados: «Intents per alumne» ${visible ? 'aparece' : 'no aparece'} con maxAttempts ${max}`, async ({ page }) => {
        await setup(page, {
            routes: async (p) => {
                await p.route('**/api/homeworks/ABCD2345/results', route => route.fulfill({
                    json: {
                        homework: HW({ maxAttempts: max }), students: 1,
                        rows: [{ name: 'Ana', icon: '', state: 'finished', attempts: 1, bestScore: 100, correctCount: 1, wrongCount: 0, answered: 1, attemptList: [{ attemptNo: 1, finished: true, score: 100, answers: [] }] }],
                        questionStats: [{ number: 1, question: 'P1', type: 'quiz', answered: 1, correct: 1 }]
                    }
                }));
            }
        });
        await page.goto('/create/homework/?code=ABCD2345&lang=es');
        await expect(page.locator('#hwStudents')).toBeVisible();
        await expect(page.locator('#hwAttempts')).toHaveCount(visible ? 1 : 0);
        await expect(page.locator('#hwAttemptsCsv')).toHaveCount(visible ? 1 : 0);
        await expect(page.locator('#hwAttemptFilter')).toHaveCount(visible ? 1 : 0);
        // El resto del detalle sigue estando.
        await expect(page.locator('#hwQuestions')).toBeVisible();
    });
}

test('lista vacía', async ({ page }) => {
    await setup(page, { routes: async (p) => { await p.route('**/api/homeworks', route => route.fulfill({ json: [] })); } });
    await page.goto('/create/homework/?lang=es');
    await expect(page.locator('#hwEmpty')).toBeVisible();
    // El texto nombra el botón de la biblioteca que crea un deber, 📑 (#41-6), en todos los idiomas.
    await expect(page.locator('#hwEmpty')).toContainText('📑');
    await expect(page.locator('#hwEmpty')).not.toContainText('📚');
    await page.goto('/create/homework/?lang=va');
    await expect(page.locator('#hwEmpty')).toContainText('📑');
});

test('resultados: respuestas por alumno (comparar o uno solo) y por pregunta, con los intentos', async ({ page }) => {
    const ans = (n, given, result, ms) => ({ number: n, given, result, ms });
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks/ABCD2345/results', route => route.fulfill({
                json: {
                    homework: HW(), students: 2,
                    rows: [
                        { name: 'Ana', icon: '🦊', state: 'finished', attempts: 2, bestScore: 2500, correctCount: 2, wrongCount: 0, answered: 2, attemptList: [
                            { attemptNo: 1, finished: true, score: 1000, answers: [ans(1, 'A: Lyon', 'wrong', 3000), ans(2, 'B: Roma', 'correct', 2000)] },
                            { attemptNo: 2, finished: true, score: 2500, answers: [ans(1, 'B: París', 'correct', 1500), ans(2, 'B: Roma', 'correct', 1000)] }
                        ] },
                        { name: 'Bruno', icon: '', state: 'finished', attempts: 1, bestScore: 900, correctCount: 1, wrongCount: 1, answered: 1, attemptList: [
                            { attemptNo: 1, finished: true, score: 900, answers: [ans(1, 'B: París', 'correct', 4000)] }
                        ] }
                    ],
                    questionStats: [
                        { number: 1, question: 'Capital de Francia', type: 'quiz', answered: 2, correct: 2, expected: 'B: París' },
                        { number: 2, question: 'Capital de Italia', type: 'quiz', answered: 1, correct: 1, expected: 'B: Roma' }
                    ]
                }
            }));
        }
    });
    await page.goto('/create/homework/?code=ABCD2345&lang=es');
    const titles = (loc) => loc.evaluateAll((els) => els.map((e) => e.getAttribute('title')));
    // «Por alumno»: una fila por alumno e intento y una columna por pregunta (#n y enunciado).
    const byStudent = page.locator('#hwAnswers-students');
    await expect(byStudent.locator('thead th')).toHaveText(['Alumno', 'Intento', 'Total', '#1 Capital de Francia', '#2 Capital de Italia']);
    await expect(byStudent.locator('thead th').nth(3)).toHaveAttribute('title', 'Capital de Francia');
    await expect(byStudent.locator('tbody tr')).toHaveCount(3);
    await expect(byStudent.locator('tbody td.ax-tot')).toHaveText(['1000 (50 %)', '2500 (100 %)', '900 (50 %)']);
    await expect(byStudent.locator('tbody tr').nth(0).locator('td').nth(3)).toContainText('A: Lyon');
    await expect(byStudent.locator('tbody tr').nth(0).locator('td').nth(3)).toHaveClass(/is-wrong/);
    await expect(byStudent.locator('tbody tr').nth(0).locator('td').nth(3)).toHaveAttribute('title', '🦊 Ana · #1: A: Lyon (Incorrecta)');
    await expect(byStudent.locator('tbody tr').nth(2).locator('td').nth(4)).toHaveClass(/is-unanswered/);
    // Ordenar por alumno y por total (segundo clic: descendente).
    const names = () => byStudent.locator('tbody tr').evaluateAll((rows) => rows.map((r) => r.children[0].textContent.trim() + r.children[1].textContent.trim()));
    await byStudent.locator('thead .hw-sort').nth(0).click();
    expect(await names()).toEqual(['🦊 Ana#1', '🦊 Ana#2', 'Bruno#1']);
    await byStudent.locator('thead .hw-sort').nth(0).click();
    expect(await names()).toEqual(['Bruno#1', '🦊 Ana#1', '🦊 Ana#2']);
    await byStudent.locator('thead .hw-sort').nth(1).click();
    expect(await names()).toEqual(['Bruno#1', '🦊 Ana#1', '🦊 Ana#2'].sort((a, b) => ({ 'Bruno#1': 900, '🦊 Ana#1': 1000, '🦊 Ana#2': 2500 }[a] - { 'Bruno#1': 900, '🦊 Ana#1': 1000, '🦊 Ana#2': 2500 }[b])));
    await byStudent.locator('thead .hw-sort').nth(1).click();
    await expect(byStudent.locator('tbody td.ax-tot')).toHaveText(['2500 (100 %)', '1000 (50 %)', '900 (50 %)']);
    // Fila inferior «Total»: respuestas correctas por pregunta, sobre todos los alumnos e intentos.
    await expect(byStudent.locator('tfoot th')).toHaveText('Total');
    await expect(byStudent.locator('tfoot td').filter({ hasText: '/' })).toHaveText(['67 % (2/3)', '67 % (2/3)']);
    // Casilla «Mostrar la respuesta correcta»: añade la fila «Correcta».
    const showCorrect = page.locator('#hwAnswers-showcorrect');
    await expect(showCorrect).not.toBeChecked();
    await showCorrect.check();
    await expect(byStudent.locator('tbody tr')).toHaveCount(4);
    await expect(byStudent.locator('tbody tr').nth(0)).toContainText('B: París');
    await showCorrect.uncheck();
    // Un alumno concreto: las preguntas en filas y sus intentos en columnas.
    await page.locator('#hwAnswers-student').selectOption('Ana');
    const one = page.locator('#hwAnswers-student-one');
    await expect(one.locator('thead th')).toHaveText(['#', 'Pregunta', 'Total', '🦊 Ana · #1', '🦊 Ana · #2']);
    await expect(one.locator('tbody td.ax-tot')).toHaveText(['50 % (1/2)', '100 % (2/2)']);
    await expect(one.locator('tbody tr').first().locator('td.ax-q')).toHaveAttribute('title', 'Correcta: B: París');
    await expect(one.locator('tfoot td')).toHaveText(['1000 (50 %)', '2500 (100 %)']);
    await page.locator('#hwAnswers-student').selectOption('');
    // «Por pregunta»: una fila por pregunta y una columna por alumno e intento; por defecto, todas las preguntas.
    await page.locator('#hwAnswers-tab-questions').click();
    await expect(page.locator('#hwAnswers-question')).toHaveValue('all');
    const byQuestion = page.locator('#hwAnswers-questions');
    await expect(byQuestion.locator('thead th')).toHaveText(['#', 'Pregunta', 'Total', '🦊 Ana · #1', '🦊 Ana · #2', 'Bruno · #1']);
    await expect(byQuestion.locator('tbody tr')).toHaveCount(2);
    await expect(byQuestion.locator('tbody td.ax-tot')).toHaveText(['67 % (2/3)', '67 % (2/3)']);
    await expect(byQuestion.locator('tbody tr').nth(0).locator('td').nth(3)).toContainText('A: Lyon');
    await expect(byQuestion.locator('tbody tr').nth(0).locator('td').nth(3)).toHaveClass(/is-wrong/);
    await expect(byQuestion.locator('tbody tr').nth(0).locator('td.ax-q')).toHaveAttribute('title', 'Correcta: B: París');
    await expect(byQuestion.locator('tfoot td').filter({ hasText: '(' })).toHaveText(['1000 (50 %)', '2500 (100 %)', '900 (50 %)']);
    // Ordenar por #, pregunta y total.
    const nums = () => byQuestion.locator('tbody tr td:first-child').allTextContents();
    await byQuestion.locator('thead .hw-sort').nth(0).click();
    await byQuestion.locator('thead .hw-sort').nth(0).click();
    expect(await nums()).toEqual(['2', '1']);
    await byQuestion.locator('thead .hw-sort').nth(1).click();
    expect(await nums()).toEqual(['1', '2']);
    await byQuestion.locator('thead .hw-sort').nth(2).click();
    await expect(byQuestion.locator('thead th').nth(2)).toHaveAttribute('aria-sort', 'ascending');
    // La casilla añade la columna «Correcta»; se recuerda en la sesión.
    await expect(showCorrect).not.toBeChecked();
    await showCorrect.check();
    await expect(byQuestion.locator('thead th')).toHaveText(['#', 'Pregunta', 'Total', 'Correcta', '🦊 Ana · #1', '🦊 Ana · #2', 'Bruno · #1']);
    // Una pregunta concreta: los intentos de cada participante.
    await page.locator('#hwAnswers-question').selectOption('1');
    const byQ = page.locator('#hwAnswers-byq tbody tr');
    await expect(byQ).toHaveCount(3);
    await expect(byQ.nth(0)).toContainText('Ana');
    await expect(byQ.nth(0)).toContainText('A: Lyon');
    await expect(byQ.nth(0)).toContainText('3 s');
    await expect(page.locator('.ax-exp-line')).toContainText('B: París');
    await expect(page.locator('#hwAnswers-byq tfoot td')).toHaveText('67 % (2/3)');
    await page.reload();
    await page.locator('#hwAnswers-tab-questions').click();
    await expect(page.locator('#hwAnswers-showcorrect')).toBeChecked();
    await page.locator('#hwAnswers-showcorrect').uncheck();
});

test('resultados: el tamaño de letra de las respuestas se elige (por defecto, auto) y se recuerda en la sesión', async ({ page }) => {
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks/ABCD2345/results', route => route.fulfill({
                json: {
                    homework: HW(), students: 1,
                    rows: [{ name: 'Ana', icon: '', state: 'finished', attempts: 1, bestScore: 100, correctCount: 1, wrongCount: 0, answered: 1, attemptList: [{ attemptNo: 1, finished: true, score: 100, answers: [{ number: 1, given: 'B', result: 'correct', ms: 1000 }] }] }],
                    questionStats: [{ number: 1, question: 'P1', type: 'quiz', answered: 1, correct: 1, expected: 'B' }]
                }
            }));
        }
    });
    await page.setViewportSize({ width: 1200, height: 900 });
    await page.goto('/create/homework/?code=ABCD2345&lang=es');
    const select = page.locator('#hwAnswers-font');
    await expect(select).toHaveValue('auto');
    await expect(select.locator('option')).toHaveText(['Auto (ajustar)', '9 pt', '10 pt', '11 pt', '12 pt', '14 pt']);
    // 14 pt = 18,67 px; vale en las dos vistas.
    await select.selectOption('14');
    await expect(page.locator('#hwAnswers .ax-wrap')).toHaveCSS('font-size', '18.6667px');
    await page.locator('#hwAnswers-tab-questions').click();
    await expect(page.locator('#hwAnswers .ax-wrap')).toHaveCSS('font-size', '18.6667px');
    await select.selectOption('9');
    await expect(page.locator('#hwAnswers .ax-wrap')).toHaveCSS('font-size', '12px');
    // Se recuerda en la sesión del navegador.
    await page.reload();
    await expect(page.locator('#hwAnswers-font')).toHaveValue('9');
    await expect(page.locator('#hwAnswers .ax-wrap')).toHaveCSS('font-size', '12px');
});

test('resultados: si los alumnos no caben, la letra baja a 9 pt y luego hay barra de desplazamiento (los nombres siguen completos)', async ({ page }) => {
    const names = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elena', 'Fabio', 'Gloria', 'Hugo', 'Irene', 'Javier', 'Karen', 'Luis'];
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks/ABCD2345/results', route => route.fulfill({
                json: {
                    homework: HW(), students: names.length,
                    rows: names.map((name, i) => ({ name, icon: i === 0 ? '🦊' : '', state: 'finished', attempts: 1, bestScore: 100, correctCount: 1, wrongCount: 0, answered: 1, attemptList: [
                        { attemptNo: 1, finished: true, score: 100, answers: [{ number: 1, given: 'B: París con una respuesta bastante larga', result: 'correct', ms: 1000 }] }
                    ] })),
                    questionStats: [{ number: 1, question: 'Capital de Francia', type: 'quiz', answered: 12, correct: 12, expected: 'B: París' }]
                }
            }));
        }
    });
    await page.setViewportSize({ width: 760, height: 900 });
    await page.goto('/create/homework/?code=ABCD2345&lang=es');
    await page.locator('#hwAnswers-tab-questions').click();
    const heads = page.locator('#hwAnswers-questions thead th[title]');
    await expect(heads).toHaveCount(13);
    await expect(page.locator('#hwAnswers .ax-wrap')).toHaveCSS('font-size', '12px');
    // El nombre completo sigue en la cabecera (no se abrevia).
    await expect(heads.nth(1)).toHaveText('🦊 Ana');
    await expect(heads.nth(2)).toHaveText('Bruno');
    // Si aun así no cabe, la tabla se desplaza en horizontal.
    const scrolls = await page.locator('#hwAnswers .ax-wrap').evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(scrolls).toBe(true);
});

test('resultados: tabla por alumno, estadística por pregunta y descarga CSV', async ({ page }) => {
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks/ABCD2345/results', route => route.fulfill({
                json: {
                    homework: HW({ quizId: 9, quizViewable: true }), students: 2,
                    rows: [
                        { name: 'Ana', icon: '🦊', state: 'finished', attempts: 2, bestScore: 2500, correctCount: 3, wrongCount: 0, answered: 3 },
                        { name: 'Bruno', icon: '', state: 'in-progress', attempts: 1, bestScore: 900, correctCount: 1, wrongCount: 1, answered: 2 }
                    ],
                    questionStats: [{ number: 1, question: 'Capital de <b>Francia</b>', type: 'quiz', answered: 2, correct: 2 }, { number: 2, question: 'P2', type: 'quiz', answered: 2, correct: 1 }, { number: 3, question: 'P3', type: 'quiz', answered: 1, correct: 1 }]
                }
            }));
        }
    });
    await page.goto('/create/homework/?code=ABCD2345&lang=es');
    // Mismos datos que la tarjeta de la lista: estado, quiz, plazo, intentos y alumnado.
    await expect(page.locator('#hwInfo')).toContainText('Abierto');
    await expect(page.locator('#hwInfo')).not.toContainText('Quiz de capitales');
    await expect(page.locator('#hwInfo')).toContainText('Cuestionario #9');
    await expect(page.locator('#hwInfo')).toContainText('Intentos: 1');
    await expect(page.locator('#hwStudents tbody tr')).toHaveCount(2);
    await expect(page.locator('#hwStudents tbody tr').first()).toContainText('🦊 Ana');
    await expect(page.locator('#hwStudents tbody tr').first()).toContainText('Terminado');
    await expect(page.locator('#hwStudents tbody tr').nth(1)).toContainText('En curso');
    // El título del detalle lleva a la visualización del quiz.
    await expect(page.locator('#hwResults h2 a.quiz-link')).toHaveAttribute('href', '/create/quiz/?id=9');
    await expect(page.locator('#hwQuestions tbody tr').first()).toContainText('Capital de Francia');
    await expect(page.locator('#hwQuestions tbody tr').first()).toContainText('100 %');
    await expect(page.locator('#hwQuestions tbody tr').nth(1)).toContainText('50 %');
    // La tabla «Por pregunta» se ordena por #, pregunta y % de acierto.
    const qHead = page.locator('#hwQuestions thead .hw-sort');
    await qHead.nth(2).click();
    await expect(page.locator('#hwQuestions tbody tr').first()).toContainText('50 %');
    await qHead.nth(2).click();
    await expect(page.locator('#hwQuestions tbody tr').first()).toContainText('100 %');
    await qHead.nth(0).click();
    await qHead.nth(0).click();
    await expect(page.locator('#hwQuestions tbody tr td:first-child').first()).toHaveText('3');
    await expect(page.locator('#hwQuestions thead th').first()).toHaveAttribute('aria-sort', 'descending');
    await expect(page.locator('#hwCsvBtn')).toHaveAttribute('href', '/api/homeworks/ABCD2345/report.csv');
    // Por alumno, el porcentaje de aciertos; el cierre es el botón del detalle (sin enlace «Deberes» en el cuerpo).
    await expect(page.locator('#hwStudents tbody tr').first()).toContainText('100 % (3/3)');
    await expect(page.locator('#hwStudents tbody tr').nth(1)).toContainText('33 % (1/3)');
    await expect(page.locator('#hwResults')).toHaveCSS('border-top-color', 'rgb(41, 128, 185)');
    await expect(page.locator('#hwCloseResults')).toHaveAttribute('title', 'Cerrar');
    await expect(page.locator('#hwCloseResults .lp-ico')).toHaveText('✕');
    await expect(page.locator('#hwCloseResults .lp-ico')).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(page.locator('#hwRefreshBtn .lp-ico')).toHaveText('🔄');
    await expect(page.locator('#hwCsvBtn')).toHaveCSS('background-color', 'rgb(21, 128, 61)');
    await expect(page.locator('#hwCsvBtn')).toHaveCSS('color', 'rgb(255, 255, 255)');
    const csvBox = await page.locator('#hwCsvBtn').boundingBox();
    expect(csvBox.x + csvBox.width).toBeLessThanOrEqual((await page.locator('#hwRefreshBtn').boundingBox()).x);
    // «Actualizar» va a la izquierda de «Cerrar», en la cabecera del detalle.
    const refreshBox = await page.locator('#hwRefreshBtn').boundingBox();
    const closeBox = await page.locator('#hwCloseResults').boundingBox();
    expect(refreshBox.x + refreshBox.width).toBeLessThanOrEqual(closeBox.x);
    expect(Math.abs(refreshBox.y - closeBox.y)).toBeLessThan(4);
    await expect(page.locator('#hwCloseResults')).toHaveAttribute('href', '/create/homework/');
    await expect(page.locator('#hwCloseResults')).toHaveCSS('text-decoration-line', 'none');
    await expect(page.locator('#hwResults .hw-actions a[href="/create/homework/"]')).toHaveCount(0);
});

test('resultados sin alumnado', async ({ page }) => {
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks/ABCD2345/results', route => route.fulfill({ json: { homework: HW(), students: 0, rows: [], questionStats: [] } }));
        }
    });
    await page.goto('/create/homework/?code=ABCD2345&lang=ca');
    await expect(page.locator('#hwNoStudents')).toHaveText('Encara no ha entrat ningú.');
});

// Maquetación: el panel ocupa el ancho de la página (margen lateral como la biblioteca) y no se sale en móvil.
test('maquetación: el panel ocupa el ancho de la página y no desborda', async ({ page }) => {
    await setup(page, { routes: async (p) => { await p.route('**/api/homeworks', route => route.fulfill({ json: [HW()] })); } });
    await page.goto('/create/homework/?lang=es');
    await expect(page.locator('.hw-item')).toHaveCount(1);
    const m = await page.evaluate(() => {
        const shell = document.querySelector('.hw-shell').getBoundingClientRect();
        return { left: shell.left, right: document.documentElement.clientWidth - shell.right, scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    expect(m.scroll).toBeLessThanOrEqual(0);
    expect(Math.abs(m.left - m.right)).toBeLessThan(2);
    const w = await page.evaluate(() => window.innerWidth);
    if (w >= 900) expect(m.left).toBeGreaterThan(w * 0.08);
    else expect(m.left).toBeLessThan(w * 0.06);
});

test('resultados: la tabla por alumno se ordena al pulsar el encabezado', async ({ page }) => {
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks/ABCD2345/results', route => route.fulfill({
                json: {
                    homework: HW(), students: 2,
                    rows: [
                        { name: 'Ana', icon: '', state: 'finished', attempts: 1, bestScore: 900, correctCount: 1, wrongCount: 0, answered: 1 },
                        { name: 'Bruno', icon: '', state: 'finished', attempts: 1, bestScore: 2500, correctCount: 3, wrongCount: 0, answered: 3 }
                    ],
                    questionStats: []
                }
            }));
        }
    });
    await page.goto('/create/homework/?code=ABCD2345&lang=es');
    // Aserciones con reintento: la tabla se pinta tras la respuesta de la API (leerla sin esperar fallaba en el CI).
    const names = page.locator('#hwStudents tbody tr td:nth-child(2)');
    await expect(names).toHaveText(['Ana', 'Bruno']);
    await page.locator('#hwStudents .hw-sort', { hasText: 'Mejor puntuación' }).click();
    await expect(names).toHaveText(['Ana', 'Bruno']);
    await page.locator('#hwStudents .hw-sort', { hasText: 'Mejor puntuación' }).click();
    await expect(names).toHaveText(['Bruno', 'Ana']);
});

test('nuevo deber: tarjeta centrada, «Biblioteca», enlace a «Mis deberes», 180 s y puntuación con varios intentos', async ({ page }) => {
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks', route => {
                p.__calls.push(route.request().postDataJSON());
                return route.fulfill({ json: { ok: true, homework: HW() } });
            });
        }
    });
    await page.goto('/create/homework/?quiz=7&lang=es');
    await expect(page.locator('#hwBackLink')).toHaveText('Biblioteca');
    // Estando en «Mis deberes», su propio enlace no se muestra.
    await expect(page.locator('#hwMineLink')).toHaveCount(0);
    // La tarjeta ocupa todo el ancho del recuadro (como en Solo): mismo borde izquierdo y derecho que la cabecera.
    const m = await page.evaluate(() => { const c = document.querySelector('#hwNew').getBoundingClientRect(); const s = document.querySelector('.hw-shell').getBoundingClientRect(); return { left: c.left - s.left, right: s.right - c.right }; });
    expect(Math.abs(m.left)).toBeLessThan(2);
    expect(Math.abs(m.right)).toBeLessThan(2);
    // 180 s es la última opción de tiempo.
    await expect(page.locator('#hwFTime option').last()).toHaveText('180 s');
    // Con un solo intento no hay elección de puntuación; con varios, sí.
    await expect(page.locator('#hwFScoring')).toHaveCount(0);
    await page.locator('#hwFAttempts').selectOption('3');
    await expect(page.locator('#hwFScoring')).toBeVisible();
    // Mejor, media, primero o último intento.
    await expect(page.locator('#hwFScoring option')).toHaveText(['El mejor intento', 'La media de los intentos', 'El primer intento', 'El último intento']);
    await page.locator('#hwFScoring').selectOption('last');
    await page.locator('#hwFScoring').selectOption('average');
    await page.locator('#hwFTime').selectOption('180');
    await page.locator('#hwCreateBtn').click();
    await expect(page.locator('#hwLink')).toBeVisible();
    expect(page.__calls[0].options).toMatchObject({ attemptScoring: 'average', timePerQuestion: 180 });
});

test('resultados: con un título muy largo, el título se parte en líneas y los botones se quedan a la derecha', async ({ page }) => {
    const long = 'Un título larguísimo '.repeat(12).trim();
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks/ABCD2345/results', route => route.fulfill({
                json: { homework: HW({ title: long }), students: 0, rows: [], questionStats: [] }
            }));
        }
    });
    await page.goto('/create/homework/?code=ABCD2345&lang=es');
    const h2 = await page.locator('#hwResults h2').boundingBox();
    const btns = await page.locator('#hwResults .pt-results__btns').boundingBox();
    const card = await page.locator('#hwResults').boundingBox();
    expect(h2.height, 'el título ocupa varias líneas').toBeGreaterThan(40);
    expect(h2.x + h2.width, 'el título no pisa los botones').toBeLessThanOrEqual(btns.x + 1);
    expect(btns.x + btns.width, 'los botones siguen a la derecha').toBeGreaterThan(card.x + card.width - 40);
    expect(Math.abs(btns.y - card.y), 'y arriba, en la primera línea').toBeLessThan(40);
});

test('lista: el paginador flotante (como en la biblioteca) sale cuando el de abajo no se ve, cambia el tamaño de página y no sale en el detalle', async ({ page }) => {
    const many = Array.from({ length: 60 }, (_, i) => HW({ code: 'C' + String(i).padStart(7, '0'), title: 'Deber ' + i }));
    await page.addInitScript(() => { localStorage.setItem('eduhoot-view-deberes', 'cards'); localStorage.setItem('eduhoot-pagesize-deberes', '24'); });
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks', route => route.fulfill({ json: many }));
            await p.route('**/api/homeworks/ABCD2345/results', route => route.fulfill({ json: { homework: HW(), students: 0, rows: [], questionStats: [] } }));
        }
    });
    await page.setViewportSize({ width: 1100, height: 600 });
    await page.goto('/create/homework/?lang=es');
    const fixed = page.locator('#lpFixed');
    await expect(fixed).toHaveClass(/is-visible/);
    await expect(page.locator('#lpFixedPageSize')).toBeVisible();
    await expect(page.locator('.hw-item')).toHaveCount(24);
    await page.locator('#lpFixedPageSize').selectOption('48');
    await expect(page.locator('.hw-item')).toHaveCount(48);
    // En el detalle de un deber no hay paginador.
    await page.goto('/create/homework/?code=ABCD2345&lang=es');
    await expect(page.locator('#hwResults')).toBeVisible();
    await expect(page.locator('#lpFixed')).toHaveCount(0);
    await expect(page.locator('#lpPager')).toHaveCount(0);
});

test('lista: recuerda la página al volver del detalle de un deber', async ({ page }) => {
    const many = Array.from({ length: 60 }, (_, i) => HW({ code: i === 30 ? 'ABCD2345' : 'C' + String(i).padStart(7, '0'), title: 'Deber ' + i }));
    await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('eduhoot-view-deberes', 'cards'); localStorage.setItem('eduhoot-pagesize-deberes', '24'); sessionStorage.setItem('seeded', '1'); } });
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks', route => route.fulfill({ json: many }));
            await p.route('**/api/homeworks/ABCD2345/results', route => route.fulfill({ json: { homework: HW(), students: 0, rows: [], questionStats: [] } }));
        }
    });
    await page.setViewportSize({ width: 1100, height: 600 });
    await page.goto('/create/homework/?lang=es');
    await page.locator('#lpPager .page-select').selectOption('2');
    await expect(page.locator('.hw-item').first().locator('.game-title')).toHaveText('Deber 24');
    // Detalle de un deber de la página 2 y vuelta con «Cerrar».
    await page.locator('.hw-item[data-code="ABCD2345"] .hw-results').click();
    await expect(page.locator('#hwResults')).toBeVisible();
    await page.locator('#hwCloseResults').click();
    await expect(page.locator('.hw-item').first().locator('.game-title')).toHaveText('Deber 24');
    // Cambiar el tamaño de página vuelve a la primera.
    await page.locator('#lpPager select').last().selectOption('48');
    await expect(page.locator('.hw-item').first().locator('.game-title')).toHaveText('Deber 0');
});

test('resultados con media: la columna se llama «Puntuación media»', async ({ page }) => {
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks/ABCD2345/results', route => route.fulfill({
                json: { homework: HW({ scoring: 'average' }), students: 1, rows: [{ name: 'Ana', icon: '', state: 'finished', attempts: 2, bestScore: 1200, correctCount: 2, wrongCount: 1, answered: 3 }], questionStats: [] }
            }));
        }
    });
    await page.goto('/create/homework/?code=ABCD2345&lang=es');
    await expect(page.locator('#hwStudents .hw-sort', { hasText: 'Puntuación media' })).toBeVisible();
});

test('el logo de EduHoot va junto al título «Mis deberes»', async ({ page }) => {
    await setup(page, { routes: async (p) => { await p.route('**/api/homeworks', route => route.fulfill({ json: [] })); } });
    await page.goto('/create/homework/?lang=es');
    await expect(page.locator('#hwPageTitle')).toHaveText('Mis deberes');
    const m = await page.evaluate(() => {
        const l = document.querySelector('#hwPageTitle .title-logo').getBoundingClientRect();
        const s = document.querySelector('#hwPageTitle span').getBoundingClientRect();
        return { logoRight: l.right, textLeft: s.left, dy: Math.abs((l.top + l.height / 2) - (s.top + s.height / 2)) };
    });
    expect(m.logoRight).toBeLessThanOrEqual(m.textLeft + 1);
    expect(m.dy).toBeLessThanOrEqual(6);
});

// Cabecera y ancho: el recuadro sigue la misma fórmula que Solo; «Biblioteca» y el título van al borde izquierdo
// del recuadro; el chip de cuenta y el selector de idioma, al derecho (con «Mis partidas» a su izquierda).
for (const width of [360, 700, 1000, 1400, 1920]) {
    test(`cabecera alineada con el recuadro (${width} px)`, async ({ page }) => {
        await setup(page, {
            routes: async (p) => {
                await p.route('https://commons.edutictac.es/assets/account-widget.js', route => route.fulfill({
                    contentType: 'application/javascript',
                    body: `customElements.define('edutictac-account', class extends HTMLElement { connectedCallback(){ this.innerHTML = '<nav style="background:#fff;padding:8px 14px;border-radius:999px">Docent</nav>'; } });`
                }));
                await p.route('**/api/homeworks', route => route.fulfill({ json: { homeworks: [HW()] } }));
            }
        });
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/create/homework/?quiz=7&lang=es');
        await expect(page.locator('#hwGamesLink')).toBeVisible();
        await expect(page.locator('edutictac-account nav')).toBeVisible();
        // Con el chip de cuenta pintado, el selector de idioma propio se mantiene (el chip no ofrece todos los idiomas).
        await page.evaluate(() => document.documentElement.classList.add('has-account-chip'));
        const box = async (sel) => page.locator(sel).first().boundingBox();
        const shell = await box('.hw-shell');
        const gutter = Math.min(Math.max(0.05 * width, 0.05 * width + (width - 600) * 0.175), 0.15 * width);
        expect(Math.abs(shell.x - gutter), 'ancho como en Solo').toBeLessThanOrEqual(2);
        expect(Math.abs(shell.x + shell.width - (width - gutter))).toBeLessThanOrEqual(2);
        const back = await box('#hwBackLink');
        const title = await box('#hwPageTitle');
        const mine = await box('#hwGamesLink');
        const chip = await box('edutictac-account');
        expect(Math.abs(title.x - shell.x), 'título al borde izquierdo').toBeLessThanOrEqual(2);
        const lang = await box('.lang-switch');
        expect(Math.abs(lang.x + lang.width - (shell.x + shell.width)), 'selector de idioma al borde derecho').toBeLessThanOrEqual(2);
        // En pantallas estrechas el selector (con el desplegable de idiomas) baja a otra fila.
        const sameRow = lang.y < mine.y + mine.height - 1;
        if (sameRow) expect(mine.x + mine.width, '«Mis partidas» a la izquierda del selector de idioma').toBeLessThanOrEqual(lang.x + 1);
        expect(Math.abs(chip.x + chip.width - (shell.x + shell.width)), 'chip al borde derecho').toBeLessThanOrEqual(2);
    });
}

test('admin: la casilla «Ver todos los usuarios» pide ?all=1 y muestra el propietario; apagada por defecto', async ({ page }) => {
    const urls = [];
    await setup(page, {
        user: { id: 'a1', email: 'a@example.org', role: 'admin', nickname: 'Admin' },
        routes: async (p) => {
            await p.route('**/api/homeworks**', route => {
                const u = new URL(route.request().url());
                if (u.pathname !== '/api/homeworks') return route.fallback();
                urls.push(u.search);
                return route.fulfill({ json: u.search === '?all=1'
                    ? [HW({ code: 'AAAA2222', title: 'Propio' }), HW({ code: 'BBBB3333', title: 'Ajeno', ownerId: 't9', ownerName: 'Marta' })]
                    : [HW({ code: 'AAAA2222', title: 'Propio' })] });
            });
        }
    });
    await page.addInitScript(() => localStorage.setItem('eduhoot-pagesize-deberes', '24'));
    await page.goto('/create/homework/?lang=es');
    const check = page.locator('#hwShowAll');
    await expect(check).toBeVisible();
    await expect(check).not.toBeChecked();
    await expect(page.locator('.hw-item')).toHaveCount(1);
    expect(urls).toEqual(['']);
    await check.check();
    await expect(page.locator('.hw-item')).toHaveCount(2);
    expect(urls).toEqual(['', '?all=1']);
    await expect(page.locator('.hw-owner')).toHaveText(['Propietario: Marta']);
});

test('admin: la casilla «Ver todos los usuarios» marcada en Partidas llega marcada a Deberes (se recuerda en la sesión)', async ({ page }) => {
    const urls = [];
    await setup(page, {
        user: { id: 'a1', email: 'a@example.org', role: 'admin', nickname: 'Admin' },
        routes: async (p) => {
            await p.route('**/api/homeworks**', route => {
                const u = new URL(route.request().url());
                if (u.pathname !== '/api/homeworks') return route.fallback();
                urls.push(u.search);
                return route.fulfill({ json: u.search === '?all=1'
                    ? [HW({ code: 'AAAA2222', title: 'Propio' }), HW({ code: 'BBBB3333', title: 'Ajeno', ownerId: 't9', ownerName: 'Marta' })]
                    : [HW({ code: 'AAAA2222', title: 'Propio' })] });
            });
        }
    });
    await page.addInitScript(() => { localStorage.setItem('eduhoot-pagesize-deberes', '24'); sessionStorage.setItem('eduhoot-show-all', '1'); });
    await page.goto('/create/homework/?lang=es');
    await expect(page.locator('#hwShowAll')).toBeChecked();
    await expect(page.locator('.hw-item')).toHaveCount(2);
    expect(urls[0]).toBe('?all=1');
});

test('docente (no admin): sin casilla de «Ver todos los usuarios»', async ({ page }) => {
    await setup(page, { routes: async (p) => { await p.route('**/api/homeworks', route => route.fulfill({ json: [HW()] })); } });
    await page.goto('/create/homework/?lang=es');
    await expect(page.locator('.hw-item')).toHaveCount(1);
    await expect(page.locator('#hwShowAll')).toHaveCount(0);
});

test('muestra el pie común con la versión y los enlaces traducidos (NT35)', async ({ page }) => {
    await setup(page, { routes: async (p) => { await p.route('**/api/version', route => route.fulfill({ json: { version: '9.9.9', tag: 'stage-x' } })); } });
    await page.goto('/create/homework/?lang=ca');
    const footer = page.locator('footer.ett-footer');
    await expect(footer).toBeVisible();
    await expect(footer.locator('#app-version')).toHaveText('v9.9.9 · stage-x');
    await expect(footer.getByRole('link', { name: 'Galetes' })).toBeVisible();
    await expect(footer.getByRole('link', { name: 'Codi font' })).toBeVisible();
    await expect(footer.locator('a')).toHaveCount(4);
});

test('lista: sin preferencia guardada muestra 6 por página (W24)', async ({ page }) => {
    const list = Array.from({ length: 10 }, (_, i) => HW({ code: 'CODE' + (1000 + i), title: 'Deber ' + i }));
    await setup(page, { routes: async (p) => { await p.route('**/api/homeworks', route => route.fulfill({ json: list })); } });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-deberes', 'detail'));
    await page.goto('/create/homework/?lang=es');
    await expect(page.locator('#lpArea tbody tr')).toHaveCount(6);
    await expect(page.locator('#lpPager select').last()).toHaveValue('6');
});
