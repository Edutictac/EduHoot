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

test('lista vacía', async ({ page }) => {
    await setup(page, { routes: async (p) => { await p.route('**/api/homeworks', route => route.fulfill({ json: [] })); } });
    await page.goto('/create/homework/?lang=es');
    await expect(page.locator('#hwEmpty')).toBeVisible();
});

test('resultados: tabla por alumno, estadística por pregunta y descarga CSV', async ({ page }) => {
    await setup(page, {
        routes: async (p) => {
            await p.route('**/api/homeworks/ABCD2345/results', route => route.fulfill({
                json: {
                    homework: HW(), students: 2,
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
    await expect(page.locator('#hwInfo')).toContainText('Quiz de capitales');
    await expect(page.locator('#hwInfo')).toContainText('Intentos: 1');
    await expect(page.locator('#hwStudents tbody tr')).toHaveCount(2);
    await expect(page.locator('#hwStudents tbody tr').first()).toContainText('🦊 Ana');
    await expect(page.locator('#hwStudents tbody tr').first()).toContainText('Terminado');
    await expect(page.locator('#hwStudents tbody tr').nth(1)).toContainText('En curso');
    await expect(page.locator('#hwQuestions tbody tr').first()).toContainText('Capital de Francia');
    await expect(page.locator('#hwQuestions tbody tr').first()).toContainText('100 %');
    await expect(page.locator('#hwQuestions tbody tr').nth(1)).toContainText('50 %');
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
