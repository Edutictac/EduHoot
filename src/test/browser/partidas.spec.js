const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// Mis partidas: historial de la cuenta (GET /api/partidas) y el enlace desde la biblioteca.
const TEACHER = { id: 'teacher-1', email: 'teacher@example.invalid', role: 'editor', nickname: 'Teacher' };
const GAMES = [
    { id: 'g1', pin: '24423', quizId: '71', quizName: 'Supervivencia digital', quizViewable: true, mode: 'selfPaced', playersCount: 2, finishedAt: '2026-11-26T01:06:22.739Z', expiresAt: '2026-02-24T01:06:22.739Z' },
    { id: 'g2', pin: '44938', quizId: '70', quizName: 'Informática básica', quizViewable: false, mode: 'live', playersCount: 1, finishedAt: '2026-11-25T23:58:15.764Z', expiresAt: '2026-02-23T23:58:15.764Z' }
];

async function stubBackend(page, { loggedIn }) {
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({ contentType: 'application/javascript', body: 'window.io=function(){return {on:function(){},emit:function(){},disconnect:function(){},connect:function(){}};};' }));
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/auth/me') return loggedIn ? route.fulfill({ json: TEACHER }) : route.fulfill({ status: 401, json: { error: 'No autorizado' } });
        if (pathname === '/api/partidas') return route.fulfill({ json: GAMES });
        if (pathname === '/api/tags') return route.fulfill({ json: [] });
        return route.fulfill({ json: {} });
    });
}

test('Mis partidas: con sesión, lista las partidas con su modo y el enlace al CSV', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    const rows = page.locator('#ptGames tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('td').nth(0)).toHaveText('Supervivencia digital #71');
    await expect(rows.nth(0).locator('.pt-badge')).toHaveText('A su ritmo');
    await expect(rows.nth(1).locator('.pt-badge')).toHaveText('En directo');
    await expect(rows.nth(0).locator('.pt-csv')).toHaveAttribute('href', '/api/partidas/g1/report.csv');
    await expect(page.locator('#ptPageTitle')).toContainText('Mis partidas');
});

test('Mis partidas: el título del quiz enlaza a su detalle solo si se puede ver', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    const rows = page.locator('#ptGames tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('td.pt-name a')).toHaveAttribute('href', '/create/quiz/?id=71');
    await expect(rows.nth(1).locator('td.pt-name a')).toHaveCount(0);
    await expect(rows.nth(1).locator('td.pt-name')).toHaveText('Informática básica #70');
});

test('Mis partidas: la administración cambia el nombre o quita participantes del informe; el resto no ve los botones', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    let players = [
        { position: 1, name: 'Ana', score: 2000, correct: 1, wrong: 0, unanswered: 0, answers: [{ number: 1, given: 'B: París', result: 'correct', ms: 2500 }] },
        { position: 2, name: 'Bruno', score: 0, correct: 0, wrong: 1, unanswered: 0, answers: [{ number: 1, given: 'A: Lyon', result: 'wrong', ms: 4000 }] }
    ];
    const calls = [];
    await page.route('**/api/partidas/g1/results', route => route.fulfill({ json: {
        id: 'g1', pin: '24423', mode: 'live', finishedAt: '2026-11-26T01:06:22.739Z', playersCount: players.length, players,
        questions: [{ number: 1, type: 'quiz', text: 'Capital de Francia', expected: 'B: París', correct: 1, partial: 0, wrong: 1, unanswered: 0, poll: 0 }]
    } }));
    await page.route('**/api/partidas/g1/participants**', route => {
        const req = route.request();
        calls.push({ method: req.method(), url: req.url(), body: req.postDataJSON() });
        if (req.method() === 'PATCH') players = players.map(p => (p.name === req.postDataJSON().from ? { ...p, name: req.postDataJSON().to } : p));
        else players = players.filter(p => p.name !== new URL(req.url()).searchParams.get('name'));
        return route.fulfill({ json: { ok: true } });
    });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    // Un docente que no es admin no ve los botones.
    await page.goto('/create/partidas/?lang=es');
    await page.locator('#ptGames tbody tr').first().locator('.pt-results-btn').click();
    await expect(page.locator('#ptResPlayers tbody tr')).toHaveCount(2);
    await expect(page.locator('#ptResPlayers .hw-row-rename')).toHaveCount(0);
    // La administración sí.
    await page.route('**/api/auth/me', route => route.fulfill({ json: { id: 'admin-1', email: 'admin@example.invalid', role: 'admin', nickname: 'Admin' } }));
    await page.reload();
    await page.locator('#ptGames tbody tr').first().locator('.pt-results-btn').click();
    await expect(page.locator('#ptResPlayers .hw-row-rename')).toHaveCount(2);
    await page.locator('#ptResPlayers tbody tr').nth(1).locator('.hw-row-rename').click();
    await expect(page.locator('.eh-dialog__input')).toHaveValue('Bruno');
    await page.locator('.eh-dialog__input').fill('Berta');
    await page.locator('.eh-dialog__ok').click();
    await expect(page.locator('#ptResPlayers tbody tr').nth(1)).toContainText('Berta');
    expect(calls[0]).toMatchObject({ method: 'PATCH', body: { from: 'Bruno', to: 'Berta' } });
    // Quitar: pide confirmación; cancelar no hace nada y aceptar quita al participante.
    await page.locator('#ptResPlayers tbody tr').nth(0).locator('.hw-row-delete').click();
    await expect(page.locator('.eh-dialog__message')).toContainText('Ana');
    await page.locator('.eh-dialog__cancel').click();
    await expect(page.locator('#ptResPlayers tbody tr')).toHaveCount(2);
    await page.locator('#ptResPlayers tbody tr').nth(0).locator('.hw-row-delete').click();
    await page.locator('.eh-dialog__ok').click();
    await expect(page.locator('#ptResPlayers tbody tr')).toHaveCount(1);
    expect(calls[1].method).toBe('DELETE');
    expect(calls[1].url).toContain('name=Ana');
});

test('Mis partidas: un informe antiguo con un nombre repetido muestra cada registro con sus respuestas', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.route('**/api/partidas/g1/results', route => route.fulfill({ json: {
        id: 'g1', pin: '24423', mode: 'selfPaced', finishedAt: '2026-11-26T01:06:22.739Z', playersCount: 2,
        players: [
            { position: 1, name: 'Zeus', score: 7403, correct: 1, wrong: 0, unanswered: 0, answers: [{ number: 1, given: 'B: París', result: 'correct', ms: 2500 }] },
            { position: 2, name: 'Zeus', score: 0, correct: 0, wrong: 1, unanswered: 0, answers: [{ number: 1, given: 'A: Lyon', result: 'wrong', ms: 4000 }] }
        ],
        questions: [{ number: 1, type: 'quiz', text: 'Capital de Francia', expected: 'B: París', correct: 1, partial: 0, wrong: 1, unanswered: 0, poll: 0 }]
    } }));
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    await page.locator('#ptGames tbody tr').first().locator('.pt-results-btn').click();
    const rows = page.locator('#ptAnswers-students tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('B: París');
    await expect(rows.nth(1)).toContainText('A: Lyon');
    await expect(rows.nth(0).locator('td').first()).toHaveText('Zeus');
    await expect(rows.nth(1).locator('td').first()).toHaveText('Zeus (2)');
    // Cada uno se puede elegir por separado.
    await expect(page.locator('#ptAnswers-student option')).toHaveText(['Todos los alumnos (comparar)', 'Zeus', 'Zeus (2)']);
    await page.locator('#ptAnswers-student').selectOption({ index: 2 });
    await expect(page.locator('#ptAnswers-student-one tbody td.ax-cell')).toContainText('A: Lyon');
});

test('Mis partidas: en vista lista las columnas no se solapan en varios anchos', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'En móvil la lista se convierte en tarjetas.');
    await stubBackend(page, { loggedIn: true });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    for (const width of [1100, 1600, 1920, 2560]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/create/partidas/?lang=es');
        await expect(page.locator('#ptGames tbody tr').first()).toBeVisible();
        // El texto de cada celda cabe en su columna.
        const clipped = await page.locator('#ptGames tbody tr').first().locator('td').evaluateAll((cells) => cells
            .filter((c) => !c.querySelector('.pt-actions') && !c.classList.contains('pt-name'))
            .filter((c) => { const range = document.createRange(); range.selectNodeContents(c); return range.getBoundingClientRect().right > c.getBoundingClientRect().right - parseFloat(getComputedStyle(c).paddingRight) + 1; })
            .map((c) => c.className || c.dataset.label));
        expect(clipped, 'columnas desbordadas a ' + width + ' px').toEqual([]);
        const boxes = await page.locator('#ptGames thead th').evaluateAll((ths) => ths.map((t) => { const r = t.getBoundingClientRect(); return [r.left, r.right]; }));
        for (let i = 1; i < boxes.length; i += 1) expect(boxes[i][0]).toBeGreaterThanOrEqual(boxes[i - 1][1] - 1);
    }
});

test('Mis partidas: el detalle muestra las respuestas de cada alumno y por pregunta', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.route('**/api/partidas/g1/results', route => route.fulfill({ json: {
        id: 'g1', pin: '24423', mode: 'live', finishedAt: '2026-11-26T01:06:22.739Z', playersCount: 2,
        players: [
            { position: 1, name: 'Ana', score: 2000, correct: 1, wrong: 0, unanswered: 0, answers: [{ number: 1, given: 'B: París', result: 'correct', ms: 2500 }] },
            { position: 2, name: 'Bruno', score: 0, correct: 0, wrong: 1, unanswered: 0, answers: [{ number: 1, given: 'A: Lyon', result: 'wrong', ms: 4000 }] }
        ],
        questions: [{ number: 1, type: 'quiz', text: 'Capital de Francia', expected: 'B: París', correct: 1, partial: 0, wrong: 1, unanswered: 0, poll: 0 }]
    } }));
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    await page.locator('#ptGames tbody tr').first().locator('.pt-results-btn').click();
    await expect(page.locator('#ptResInfo')).toContainText('Cuestionario #71');
    // El título del detalle lleva a la visualización del quiz (g1 es visible).
    await expect(page.locator('.pt-results__head h2 a.quiz-link')).toHaveAttribute('href', '/create/quiz/?id=71');
    const titles = (loc) => loc.evaluateAll((els) => els.map((e) => e.getAttribute('title')));
    // «Por alumno»: una fila por alumno y una columna por pregunta.
    const byStudent = page.locator('#ptAnswers-students');
    await expect(byStudent.locator('thead th')).toHaveText(['Alumno', 'Total', '#1 Capital de Francia']);
    await expect(byStudent.locator('thead th').nth(2)).toHaveAttribute('title', 'Capital de Francia');
    await expect(byStudent.locator('tbody td.ax-tot')).toHaveText(['2000 (100 %)', '0 (0 %)']);
    await expect(byStudent.locator('tbody tr').nth(0).locator('td').nth(2)).toHaveClass(/is-correct/);
    await expect(byStudent.locator('tbody tr').nth(1).locator('td').nth(2)).toContainText('A: Lyon');
    await expect(byStudent.locator('tfoot th')).toHaveText('Total');
    await expect(byStudent.locator('tfoot td').filter({ hasText: '/' })).toHaveText('50 % (1/2)');
    // Un alumno: sus preguntas en filas.
    await page.locator('#ptAnswers-student').selectOption('Ana');
    await expect(page.locator('#ptAnswers-student-one thead th')).toHaveText(['#', 'Pregunta', 'Total', 'Ana']);
    await expect(page.locator('#ptAnswers-student-one tbody td.ax-tot')).toHaveText('100 % (1/1)');
    await expect(page.locator('#ptAnswers-student-one tfoot td')).toHaveText('2000 (100 %)');
    await page.locator('#ptAnswers-student').selectOption('');
    // Descarga en CSV de la tabla que se está viendo.
    const dl1 = page.waitForEvent('download');
    await page.locator('#ptAnswers-csv').click();
    const d1 = await dl1;
    expect(d1.suggestedFilename()).toBe('partida-24423-alumnos.csv');
    const csv1 = require('fs').readFileSync(await d1.path(), 'utf8');
    expect(csv1).toContain('Alumno;Total;#1');
    expect(csv1).toContain('Ana;2000 (100 %);B: París (Correcta)');
    expect(csv1).toContain('Bruno;0 (0 %);A: Lyon (Incorrecta)');
    // «Por pregunta»: por defecto, todas las preguntas, una fila por pregunta y una columna por alumno.
    await page.locator('#ptAnswers-tab-questions').click();
    await expect(page.locator('#ptAnswers-question')).toHaveValue('all');
    const byQuestion = page.locator('#ptAnswers-questions');
    await expect(byQuestion.locator('thead th')).toHaveText(['#', 'Pregunta', 'Total', 'Ana', 'Bruno']);
    await expect(byQuestion.locator('tbody td.ax-tot')).toHaveText('50 % (1/2)');
    await expect(byQuestion.locator('tfoot td').filter({ hasText: '(' })).toHaveText(['2000 (100 %)', '0 (0 %)']);
    const dl2 = page.waitForEvent('download');
    await page.locator('#ptAnswers-csv').click();
    const d2 = await dl2;
    expect(d2.suggestedFilename()).toBe('partida-24423-preguntas.csv');
    expect(require('fs').readFileSync(await d2.path(), 'utf8')).toContain('#;Pregunta;Total;Ana;Bruno');
    await page.locator('#ptAnswers-question').selectOption('1');
    const byQ = page.locator('#ptAnswers-byq tbody tr');
    await expect(byQ).toHaveCount(2);
    await expect(byQ.nth(1)).toContainText('Bruno');
    await expect(byQ.nth(1)).toContainText('Incorrecta');
    // Un solo intento por alumno: sin columna «Intento».
    await expect(page.locator('#ptAnswers-byq thead th')).toHaveCount(4);
});

test('Mis partidas: «Por página» ofrece las mismas opciones que la biblioteca (6, 12, 24, 48 y 96)', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.goto('/create/partidas/?lang=es');
    await expect(page.locator('#ptPageSize option')).toHaveText(['Ajustar a la ventana', '6', '12', '24', '48', '96']);
    await page.locator('#ptPageSize').selectOption('96');
    await expect(page.locator('#ptPageSize')).toHaveValue('96');
});

test('Mis partidas: el campo de filtro busca por nombre de quiz o autor', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.goto('/create/partidas/?lang=es');
    await expect(page.locator('.pt-game')).toHaveCount(2);
    await expect(page.locator('#lpCount')).toHaveText('Total: 2');
    // El número del quiz junto a su nombre.
    await expect(page.locator('.pt-game .quiz-no').first()).toHaveText('#71');
    await page.locator('#lpFilter').fill('informatica');
    await expect(page.locator('#lpCount')).toHaveText('Total: 1 de 2');
    // El filtro se recuerda al recargar (misma pestaña).
    await page.reload();
    await expect(page.locator('#lpFilter')).toHaveValue('informatica');
    await expect(page.locator('#lpCount')).toHaveText('Total: 1 de 2');
    await expect(page.locator('.pt-game')).toHaveCount(1);
    await expect(page.locator('.pt-game')).toContainText('Informática básica');
    await page.locator('#lpFilter').fill('zzz');
    await expect(page.locator('#ptNoResults')).toBeVisible();
});

test('Mis partidas: ?quizId filtra la lista por ese quiz y avisa, con enlace para verlas todas', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    const urls = [];
    page.on('request', r => { if (r.url().includes('/api/partidas?')) urls.push(r.url()); });
    // Un texto de filtro de antes (de otra pantalla) no se arrastra al llegar desde el enlace de un quiz.
    await page.addInitScript(() => sessionStorage.setItem('eduhoot-list-filter', 'zzz'));
    await page.goto('/create/partidas/?lang=es&quizId=71&quizName=Supervivencia%20digital');
    await expect(page.locator('#lpFilter')).toBeVisible();
    await expect(page.locator('#lpFilter')).toHaveValue('');
    await expect(page.locator('#lpCount')).toHaveText('Total: 2');
    // Y el filtro de texto actúa sobre la lista de ese quiz.
    await page.locator('#lpFilter').fill('supervivencia');
    await expect(page.locator('#lpCount')).toHaveText('Total: 1 de 2');
    await expect(page.locator('.lp-quizfilter')).toContainText('Supervivencia digital');
    await expect(page.locator('.lp-quizfilter__quiz')).toHaveAttribute('href', '/create/quiz/?id=71');
    await expect(page.locator('.lp-quizfilter__quiz')).toHaveText('Supervivencia digital');
    await expect(page.locator('.lp-quizfilter__clear')).toHaveAttribute('href', '/create/partidas/');
    // Al lado de «Ver todos»: el icono de los deberes de este mismo quiz.
    const other = page.locator('.lp-quizfilter__other');
    await expect(other).toHaveText('🗂️');
    await expect(other).toHaveAttribute('href', '/create/homework/?quizId=71&quizName=Supervivencia%20digital');
    await expect(other).toHaveAttribute('title', 'Ver los deberes de este cuestionario');
    expect(urls.some(u => u.includes('quizId=71'))).toBe(true);
});

test('Mis partidas: las respuestas parciales cuentan por su valor en todo el detalle y se indican aparte', async ({ page }, testInfo) => {
    await stubBackend(page, { loggedIn: true });
    await page.route('**/api/partidas/g1/results', route => route.fulfill({ json: {
        id: 'g1', pin: '24423', mode: 'live', finishedAt: '2026-11-26T01:06:22.739Z', playersCount: 2,
        players: [
            { position: 1, name: 'Ana', score: 1500, correct: 1, wrong: 1, unanswered: 0, answers: [
                { number: 1, given: 'A, B', result: 'partial', ratio: 0.5, ms: 3000 }, { number: 2, given: 'B', result: 'correct', ms: 1000 }] },
            { position: 2, name: 'Bruno', score: 500, correct: 1, wrong: 1, unanswered: 0, answers: [
                { number: 1, given: 'C', result: 'wrong', ms: 3000 }, { number: 2, given: 'B', result: 'correct', ms: 1000 }] }
        ],
        questions: [
            { number: 1, type: 'multiple', text: 'P1', expected: 'A | B', correct: 0, partial: 1, wrong: 1, unanswered: 0, poll: 0 },
            { number: 2, type: 'quiz', text: 'P2', expected: 'B', correct: 2, partial: 0, wrong: 0, unanswered: 0, poll: 0 }
        ]
    } }));
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    await page.locator('#ptGames tbody tr').first().locator('.pt-results-btn').click();
    // Alumnado: Ana acierta 1 + 0,5 de 2 = 75 %, con su parcial indicado.
    await expect(page.locator('#ptResPlayers tbody tr').nth(0)).toContainText('75 % (1,5/2) · 1 parc.');
    await expect(page.locator('#ptResPlayers tbody tr').nth(1)).toContainText('50 % (1/2)');
    // Por pregunta: la primera vale 0,5 de 2 (25 %); el parcial ya tiene su columna.
    await expect(page.locator('#ptResQuestions tbody tr').nth(0)).toContainText('25 % (0,5/2)');
    // Ordenar por % de acierto (parciales por su valor) y por pregunta. En móvil las cabeceras se ocultan (tarjetas).
    if (testInfo.project.name === 'desktop') {
        await page.locator('#ptResQuestions thead .hw-sort').nth(2).click();
        await expect(page.locator('#ptResQuestions tbody tr').nth(0)).toContainText('25 % (0,5/2)');
        await page.locator('#ptResQuestions thead .hw-sort').nth(2).click();
        await expect(page.locator('#ptResQuestions tbody tr').nth(0)).toContainText('100 % (2/2)');
        await expect(page.locator('#ptResQuestions thead th').nth(2)).toHaveAttribute('aria-sort', 'descending');
    }
    // Respuestas: fila Total de «Por alumno» (por pregunta) y de «Por pregunta» (por alumno).
    await expect(page.locator('#ptAnswers-students tbody td.ax-tot')).toHaveText(['1500 (75 %) · 1 parc.', '500 (50 %)']);
    await expect(page.locator('#ptAnswers-students tfoot td').filter({ hasText: '/' })).toHaveText(['25 % (0,5/2) · 1 parc.', '100 % (2/2)']);
    await page.locator('#ptAnswers-tab-questions').click();
    await expect(page.locator('#ptAnswers-questions tbody td.ax-tot')).toHaveText(['25 % (0,5/2) · 1 parc.', '100 % (2/2)']);
    await expect(page.locator('#ptAnswers-questions tfoot td').filter({ hasText: '(' })).toHaveText(['1500 (75 %) · 1 parc.', '500 (50 %)']);
});

test('Mis partidas: sin sesión, pide iniciar sesión y no muestra partidas', async ({ page }) => {
    await stubBackend(page, { loggedIn: false });
    await page.goto('/create/partidas/?lang=es');
    await expect(page.locator('#ptNeedLogin')).toBeVisible();
    await expect(page.locator('#ptGames')).toHaveCount(0);
    await expect(page.locator('.lp-toolbar')).toHaveCount(0);
});

test('biblioteca: «Mis partidas» aparece junto a «Mis deberes» solo con sesión', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.goto('/create/?lang=es');
    await expect(page.locator('#my-games')).toBeVisible();
    await expect(page.locator('#my-games')).toHaveText('Partidas');
    await expect(page.locator('#my-games')).toHaveAttribute('href', 'partidas/');

    await page.unroute('**/api/**');
    await stubBackend(page, { loggedIn: false });
    await page.goto('/create/?lang=es');
    await expect(page.locator('#my-games')).toBeHidden();
});

// Anulada (2026-11-30): falla de forma intermitente en la suite completa (carga con 4 workers) y pasa siempre al repetirla sola.
// Comprueba que la lista de «Mis partidas» cabe sin scroll; volver a activarla cuando se estabilice (test.skip → test).
test.skip('Mis partidas: con muchas partidas, el paginador reparte las filas y la página no hace scroll', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    const many = Array.from({ length: 30 }, (_, i) => ({ ...GAMES[0], id: 'm' + i, pin: String(10000 + i) }));
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({ contentType: 'application/javascript', body: 'window.io=function(){return {on:function(){},emit:function(){},disconnect:function(){},connect:function(){}};};' }));
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/auth/me') return route.fulfill({ json: TEACHER });
        if (pathname === '/api/partidas') return route.fulfill({ json: many });
        return route.fulfill({ json: [] });
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/create/partidas/?lang=es');
    await expect(page.locator('#ptGames tbody tr').first()).toBeVisible();
    const rows = await page.locator('#ptGames tbody tr').count();
    expect(rows).toBeLessThan(30);
    await expect(page.locator('#ptNext')).toBeEnabled();
    await page.locator('#ptNext').click();
    await expect(page.locator('#ptPageInfo')).toHaveValue('2');
    const fits = await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.getElementById('lpArea').scrollHeight <= document.getElementById('lpArea').clientHeight + 1);
    expect(fits).toBe(true);
});

test('Mis partidas: borrar una partida con dos clics (emoticona amb títol), i desapareix del llistat', async ({ page }) => {
    let list = GAMES.map(g => ({ ...g }));
    const deleted = [];
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({ contentType: 'application/javascript', body: 'window.io=function(){return {on:function(){},emit:function(){},disconnect:function(){},connect:function(){}};};' }));
    await page.route('**/api/**', route => {
        const req = route.request();
        const { pathname } = new URL(req.url());
        if (pathname === '/api/auth/me') return route.fulfill({ json: TEACHER });
        if (pathname === '/api/partidas' && req.method() === 'GET') return route.fulfill({ json: list });
        if (pathname.startsWith('/api/partidas/') && req.method() === 'DELETE') {
            const id = pathname.split('/')[3];
            deleted.push(id);
            list = list.filter(g => g.id !== id);
            return route.fulfill({ json: { ok: true } });
        }
        return route.fulfill({ json: [] });
    });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    const btn = page.locator('#ptGames tbody tr').first().locator('.pt-delete-btn');
    await expect(btn).toHaveAttribute('title', 'Borrar');
    await btn.click();
    await expect(btn).toHaveClass(/is-confirming/);
    expect(deleted).toEqual([]);
    await btn.click();
    await expect(page.locator('#ptGames tbody tr')).toHaveCount(GAMES.length - 1);
    expect(deleted).toEqual(['g1']);
});

test('Mis partidas: el detalle esconde la lista y el paginador, y muestra el % de aciertos por participante', async ({ page }, testInfo) => {
    await stubBackend(page, { loggedIn: true });
    await page.route('**/api/partidas/g1/results', route => route.fulfill({ json: {
        id: 'g1', pin: '24423', mode: 'selfPaced', finishedAt: '2026-11-26T01:06:22.739Z', playersCount: 2,
        players: [
            { position: 1, name: 'Ana', icon: '🦊', score: 2000, correct: 3, wrong: 1, unanswered: 0 },
            { position: 2, name: 'Bruno', score: 500, correct: 1, wrong: 1, unanswered: 2 }
        ],
        questions: []
    } }));
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    await expect(page.locator('#ptGames')).toBeVisible();
    await page.locator('#ptGames tbody tr').first().locator('.pt-results-btn').click();
    // Misma distancia entre la barra superior y el recuadro que en el detalle de un deber (18 px).
    const topRow = await page.locator('.top-row').boundingBox();
    const card = await page.locator('#ptResults').boundingBox();
    expect(Math.round(card.y - (topRow.y + topRow.height))).toBe(18);
    await expect(page.locator('#ptResInfo')).toContainText('A su ritmo · PIN 24423');
    await expect(page.locator('#ptResInfo')).toContainText('Alum: 2');
    const rows = page.locator('#ptResPlayers tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('🦊 Ana');
    await expect(rows.nth(0)).toContainText('75 %');
    await expect(rows.nth(0)).toContainText('75 % (3/4)');
    // Las columnas se ordenan al pulsar la cabecera (igual que en Mis deberes); en móvil la tabla se apila y no hay cabecera.
    if (testInfo.project.name === 'desktop') {
        await page.locator('#ptResPlayers .hw-sort', { hasText: 'Puntos' }).click();
        await expect(rows.nth(0)).toContainText('Bruno');
        await page.locator('#ptResPlayers .hw-sort', { hasText: 'Puntos' }).click();
        await expect(rows.nth(0)).toContainText('Ana');
    }
    await expect(rows.nth(1)).toContainText('25 %');
    await expect(page.locator('#ptGames')).toHaveCount(0);
    await expect(page.locator('#lpPager')).toHaveCount(0);
    await expect(page.locator('#ptResCsv')).toHaveAttribute('href', '/api/partidas/g1/report.csv');
    await expect(page.locator('#ptResCsv')).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(page.locator('#ptResCsv')).toHaveCSS('background-color', 'rgb(21, 128, 61)');
    await expect(page.locator('#ptResClose .lp-ico')).toHaveText('✕');
    await expect(page.locator('#ptResClose .lp-ico')).toHaveCSS('color', 'rgb(255, 255, 255)');
    const csvBox = await page.locator('#ptResCsv').boundingBox();
    expect(csvBox.x + csvBox.width).toBeLessThanOrEqual((await page.locator('#ptResClose').boundingBox()).x);
    await page.locator('#ptResClose').click();
    await expect(page.locator('#ptGames')).toBeVisible();
    await expect(page.locator('#ptResults')).toHaveCount(0);
    await expect(page.locator('.lp-toolbar')).toBeVisible();
});

test('Mis partidas: al abrir los resultados de una partida, la ventana se queda arriba', async ({ page }) => {
    const many = Array.from({ length: 30 }, (_, i) => ({ ...GAMES[0], id: i === 23 ? 'g1' : 'm' + i, pin: String(10000 + i) }));
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/auth/me') return route.fulfill({ json: TEACHER });
        if (pathname === '/api/partidas') return route.fulfill({ json: many });
        if (pathname === '/api/partidas/g1/results') return route.fulfill({ json: { id: 'g1', pin: '10029', mode: 'live', finishedAt: GAMES[0].finishedAt, playersCount: 40, players: Array.from({ length: 40 }, (_, i) => ({ position: i + 1, name: 'Al' + i, score: 1, correct: 1, wrong: 0, unanswered: 0 })), questions: [] } });
        return route.fulfill({ json: [] });
    });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'cards'));
    await page.addInitScript(() => localStorage.setItem('eduhoot-pagesize-partidas', '24'));
    await page.goto('/create/partidas/?lang=es');
    await page.setViewportSize({ width: 1000, height: 500 });
    const last = page.locator('.pt-results-btn').last();
    await last.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await last.click();
    await expect(page.locator('#ptResults')).toBeVisible();
    await expect(page.locator('#ptResPlayers tbody tr')).toHaveCount(40);
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('Mis partidas: con un título muy largo, el título se parte en líneas y los botones se quedan a la derecha', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    const long = 'Un título larguísimo '.repeat(12).trim();
    await page.route('**/api/partidas', route => route.fulfill({ json: [{ ...GAMES[0], quizName: long }] }));
    await page.route('**/api/partidas/g1/results', route => route.fulfill({ json: { id: 'g1', pin: '1', mode: 'live', finishedAt: GAMES[0].finishedAt, playersCount: 1, players: [], questions: [] } }));
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    await page.locator('.pt-results-btn').first().click();
    await expect(page.locator('#ptResults')).toBeVisible();
    const h2 = await page.locator('#ptResults h2').boundingBox();
    const btns = await page.locator('#ptResults .pt-results__btns').boundingBox();
    const card = await page.locator('#ptResults').boundingBox();
    expect(h2.height, 'el título ocupa varias líneas').toBeGreaterThan(40);
    expect(h2.x + h2.width, 'el título no pisa los botones').toBeLessThanOrEqual(btns.x + 1);
    expect(btns.x + btns.width, 'los botones siguen a la derecha').toBeGreaterThan(card.x + card.width - 40);
    expect(Math.abs(btns.y - card.y), 'y arriba, en la primera línea').toBeLessThan(40);
});

test('Mis partidas: el paginador flotante (como en la biblioteca) sale cuando el de abajo no se ve, cambia el tamaño de página y no sale en el detalle', async ({ page }) => {
    const many = Array.from({ length: 60 }, (_, i) => ({ ...GAMES[0], id: i === 0 ? 'g1' : 'm' + i, pin: String(10000 + i) }));
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/auth/me') return route.fulfill({ json: TEACHER });
        if (pathname === '/api/partidas') return route.fulfill({ json: many });
        if (pathname === '/api/partidas/g1/results') return route.fulfill({ json: { id: 'g1', pin: '1', mode: 'live', finishedAt: GAMES[0].finishedAt, playersCount: 1, players: [], questions: [] } });
        return route.fulfill({ json: [] });
    });
    await page.addInitScript(() => { localStorage.setItem('eduhoot-view-partidas', 'cards'); localStorage.setItem('eduhoot-pagesize-partidas', '24'); });
    await page.setViewportSize({ width: 1100, height: 600 });
    await page.goto('/create/partidas/?lang=es');
    const fixed = page.locator('#ptPagerFixed');
    await expect(fixed).toHaveClass(/is-visible/);
    await expect(fixed.locator('select.page-select')).toBeVisible();
    await expect(page.locator('#ptFixedPageSize')).toBeVisible();
    await expect(page.locator('.pt-game')).toHaveCount(24);
    await page.locator('#ptFixedPageSize').selectOption('48');
    await expect(page.locator('.pt-game')).toHaveCount(48);
    // En el detalle de una partida no hay paginador, ni el de la lista ni el flotante.
    await page.locator('#ptFixedPageSize').selectOption('24');
    await page.locator('.pt-results-btn').first().click();
    await expect(page.locator('#ptResults')).toBeVisible();
    await expect(page.locator('#ptPagerFixed')).toHaveCount(0);
    await expect(page.locator('#lpPager')).toHaveCount(0);
});

test('Mis partidas: recuerda la página al volver del detalle y al recargar; al cambiar el tamaño vuelve a la primera', async ({ page }) => {
    const many = Array.from({ length: 60 }, (_, i) => ({ ...GAMES[0], id: i === 30 ? 'g1' : 'm' + i, pin: String(10000 + i), quizName: 'Quiz ' + i }));
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/auth/me') return route.fulfill({ json: TEACHER });
        if (pathname === '/api/partidas') return route.fulfill({ json: many });
        if (pathname === '/api/partidas/g1/results') return route.fulfill({ json: { id: 'g1', pin: '1', mode: 'live', finishedAt: GAMES[0].finishedAt, playersCount: 1, players: [], questions: [] } });
        return route.fulfill({ json: [] });
    });
    await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('eduhoot-view-partidas', 'cards'); localStorage.setItem('eduhoot-pagesize-partidas', '24'); sessionStorage.setItem('seeded', '1'); } });
    await page.setViewportSize({ width: 1100, height: 600 });
    await page.goto('/create/partidas/?lang=es');
    await page.locator('#ptNext').click();
    await expect(page.locator('#ptPageInfo option:checked')).toHaveText('Página 2 de 3');
    // Detalle y vuelta a la lista.
    await page.locator('.pt-results-btn').nth(6).click();
    await expect(page.locator('#ptResults')).toBeVisible();
    await page.locator('#ptResClose').click();
    await expect(page.locator('.pt-game').first().locator('.game-title')).toContainText('Quiz 24');
    // Recarga.
    await page.reload();
    await expect(page.locator('#ptPageInfo option:checked')).toHaveText('Página 2 de 3');
    // Cambiar el tamaño de página vuelve a la primera.
    await page.locator('#ptPageSize').selectOption('48');
    await expect(page.locator('#ptPageInfo option:checked')).toHaveText('Página 1 de 2');
});

test('Mis partidas: una partida en curso muestra su avance y no ofrece informe', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.route('**/api/partidas', route => route.fulfill({ json: [
        { id: 'r1', pin: '11111', quizId: '5', quizName: 'En marcha', mode: 'selfPaced', status: 'running', playersCount: 12, progress: { players: 12, finished: 3, total: 10 }, startedAt: '2026-12-02T10:00:00.000Z', finishedAt: null, expiresAt: null },
        ...GAMES
    ] }));
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    const rows = page.locator('#ptGames tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).locator('.pt-date').first()).toHaveText('En curso · 3 de 12 han terminado');
    await expect(rows.nth(0).locator('.pt-csv')).toHaveCount(0);
    await expect(rows.nth(0).locator('.pt-results-btn')).toHaveCount(0);
    await expect(rows.nth(1).locator('.pt-csv')).toHaveCount(1);
});

test('Mis partidas: una partida en curso se puede recuperar o terminar (doble pulsación)', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    const running = { id: 'r1', pin: '11111', quizId: '5', quizName: 'En marcha', mode: 'selfPaced', status: 'running', playersCount: 12, progress: { players: 12, finished: 3, total: 10 }, startedAt: '2026-12-02T10:00:00.000Z', finishedAt: null, expiresAt: null };
    let finished = false;
    await page.route('**/api/partidas', route => route.fulfill({ json: finished ? [{ ...GAMES[0], id: 'r1', quizName: 'En marcha' }] : [running] }));
    await page.route('**/api/partidas/r1/finish', route => { finished = true; return route.fulfill({ json: { ok: true } }); });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    const row = page.locator('#ptGames tbody tr').first();
    await expect(row.locator('.pt-recover')).toHaveAttribute('href', '/host/self-paced/?pin=11111');
    await row.locator('.pt-finish-btn').click();
    await expect(row.locator('.pt-finish-btn')).toContainText('Pulsa otra vez');
    await row.locator('.pt-finish-btn').click();
    await expect(page.locator('#ptGames tbody tr').first().locator('.pt-finish-btn')).toHaveCount(0);
    await expect(page.locator('#ptGames tbody tr').first().locator('.pt-csv')).toHaveCount(1);
});

test('Mis partidas: solo la administración ve la casilla «Ver todos los usuarios»; apagada por defecto', async ({ page }) => {
    const urls = [];
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => {
        const u = new URL(route.request().url());
        if (u.pathname === '/api/auth/me') return route.fulfill({ json: { ...TEACHER, id: 'admin-1', role: 'admin' } });
        if (u.pathname === '/api/partidas') {
            urls.push(u.search);
            const all = u.search === '?all=1';
            return route.fulfill({ json: all
                ? [...GAMES.slice(0, 1).map(g => ({ ...g, ownerId: 'u9', ownerName: 'Marta' })), { ...GAMES[1], id: 'g3', ownerId: 'admin-1', ownerName: 'Admin' }]
                : GAMES.slice(0, 1) });
        }
        return route.fulfill({ json: {} });
    });
    await page.addInitScript(() => { localStorage.setItem('eduhoot-view-partidas', 'detail'); localStorage.setItem('eduhoot-pagesize-partidas', '24'); });
    await page.goto('/create/partidas/?lang=es');
    const check = page.locator('#ptShowAll');
    await expect(check).toBeVisible();
    await expect(check).not.toBeChecked();
    await expect(page.locator('#ptGames tbody tr')).toHaveCount(1);
    expect(urls).toEqual(['']);
    await expect(page.locator('#ptGames th', { hasText: 'Propietario' })).toHaveCount(0);

    await check.check();
    await expect(page.locator('#ptGames tbody tr')).toHaveCount(2);
    expect(urls).toEqual(['', '?all=1']);
    await expect(page.locator('#ptGames th', { hasText: 'Propietario' })).toHaveCount(1);
    await expect(page.locator('#ptGames .pt-owner').first()).toHaveText('Marta');
    // Una partida ajena en curso no se puede «recuperar» (el anfitrión es su dueño); sí terminar.
    await check.uncheck();
    await expect(page.locator('#ptGames tbody tr')).toHaveCount(1);
});

test('Mis partidas: la casilla «Ver todos los usuarios» se recuerda en la sesión (al recargar y compartida con Deberes)', async ({ page }) => {
    const urls = [];
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => {
        const u = new URL(route.request().url());
        if (u.pathname === '/api/auth/me') return route.fulfill({ json: { ...TEACHER, id: 'admin-1', role: 'admin' } });
        if (u.pathname === '/api/partidas') { urls.push(u.search); return route.fulfill({ json: GAMES.slice(0, 1) }); }
        return route.fulfill({ json: {} });
    });
    await page.goto('/create/partidas/?lang=es');
    await page.locator('#ptShowAll').check();
    await expect.poll(() => urls.length).toBe(2);
    expect(await page.evaluate(() => sessionStorage.getItem('eduhoot-show-all'))).toBe('1');
    urls.length = 0;
    await page.reload();
    await expect(page.locator('#ptShowAll')).toBeChecked();
    await expect.poll(() => urls.length).toBeGreaterThan(0);
    expect(urls[urls.length - 1]).toBe('?all=1');
    await page.locator('#ptShowAll').uncheck();
    expect(await page.evaluate(() => sessionStorage.getItem('eduhoot-show-all'))).toBe('0');
});

test('Mis partidas: un docente (no admin) no ve la casilla', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.goto('/create/partidas/?lang=es');
    await expect(page.locator('#ptPageTitle')).toBeVisible();
    await expect(page.locator('#ptShowAll')).toHaveCount(0);
});

test('Mis partidas: muestra el pie común con la versión y los enlaces traducidos (NT35)', async ({ page }) => {
    await stubBackend(page, { loggedIn: true });
    await page.route('**/api/version', route => route.fulfill({ json: { version: '9.9.9', tag: 'stage-x' } }));
    await page.goto('/create/partidas/?lang=en');
    const footer = page.locator('footer.ett-footer');
    await expect(footer).toBeVisible();
    await expect(footer.locator('#app-version')).toHaveText('v9.9.9 · stage-x');
    await expect(footer.getByRole('link', { name: 'Privacy' })).toBeVisible();
    await expect(footer.getByRole('link', { name: 'Source code' })).toBeVisible();
    await expect(footer.locator('a')).toHaveCount(4);
});

test('Mis partidas: sin preferencia guardada muestra 6 por página (W24)', async ({ page }) => {
    const many = Array.from({ length: 10 }, (_, i) => ({ ...GAMES[0], id: 'x' + i, pin: String(10000 + i) }));
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/api/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/auth/me') return route.fulfill({ json: TEACHER });
        if (pathname === '/api/partidas') return route.fulfill({ json: many });
        return route.fulfill({ json: [] });
    });
    await page.addInitScript(() => localStorage.setItem('eduhoot-view-partidas', 'detail'));
    await page.goto('/create/partidas/?lang=es');
    await expect(page.locator('#ptGames tbody tr')).toHaveCount(6);
    await expect(page.locator('#ptPageSize')).toHaveValue('6');
});
