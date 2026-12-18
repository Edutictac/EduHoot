const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// Red de seguridad del comportamiento actual de /create/quiz-creator/ antes de
// pasarlo a Vue. El servidor de los specs solo sirve estáticos: /api/** se
// mockea y /socket.io/socket.io.js se sustituye por un `io()` que guarda lo
// que emite la página (window.__emits) y deja lanzar eventos del servidor
// (window.__serverEmit).
const FAKE_SOCKET_IO = `
(function(){
    window.__emits = [];
    window.__sockets = [];
    window.io = function(){
        var handlers = {};
        var socket = {
            on: function(name, fn){ (handlers[name] = handlers[name] || []).push(fn); return socket; },
            emit: function(name, data){ window.__emits.push({ name: name, data: JSON.parse(JSON.stringify(data === undefined ? null : data)) }); return socket; },
            __trigger: function(name, data){ (handlers[name] || []).forEach(function(fn){ fn(data); }); }
        };
        window.__sockets.push(socket);
        return socket;
    };
    window.__serverEmit = function(name, data){ window.__sockets[0].__trigger(name, data); };
})();
`;

const editableQuiz = {
    id: 'q9',
    name: 'Repàs',
    tags: ['física', 'eso'],
    visibility: 'unlisted',
    allowClone: true,
    language: 'català',
    license: 'CC BY-SA 4.0',
    description: 'Un repàs curt',
    questions: [
        { question: 'Capital de França?', type: 'quiz', answers: ['Roma', 'París', 'Berlín', 'Lisboa'], correct: 2, correctAnswers: [2], time: 30 },
        { question: 'Quins són primers?', type: 'multiple', answers: ['2', '4', '5', '9'], correctAnswers: [1, 3], time: 20 },
        { question: 'Capital?', type: 'short-answer', acceptedAnswers: ['Madrid', 'madriz'], time: 20 },
        { question: 'Pi?', type: 'numeric', numericAnswer: 3.14, tolerance: 0.01, time: 20 }
    ]
};

async function mockBackend(page, options = {}) {
    const calls = { local: [], put: [] };
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({
        contentType: 'application/javascript',
        body: FAKE_SOCKET_IO
    }));
    await page.route('**/api/**', route => {
        const request = route.request();
        const { pathname } = new URL(request.url());
        if (pathname === '/api/auth/me') {
            return options.user
                ? route.fulfill({ json: options.user })
                : route.fulfill({ status: 401, json: { error: 'no auth' } });
        }
        if (pathname === '/api/tags') {
            return route.fulfill({ json: { tags: options.tags || [] } });
        }
        // Cómo se comparten los cuestionarios nuevos (issue #39): por defecto ya elegido (público y con copia),
        // para que el modal de la primera vez no aparezca en los tests que no lo prueban.
        if (pathname === '/api/auth/preferences' && request.method() === 'GET') {
            if (!options.user) return route.fulfill({ status: 401, json: {} });
            return route.fulfill({ json: { newQuizSharing: options.sharing === undefined ? { visibility: 'public', allowClone: true } : options.sharing } });
        }
        if (pathname === '/api/quizzes/local' && request.method() === 'POST') {
            calls.local.push(request.postDataJSON());
            return route.fulfill({ json: { id: 'new1' } });
        }
        const quiz = pathname.match(/^\/api\/quizzes\/([^/]+)$/);
        if (quiz && request.method() === 'PUT') {
            calls.put.push({ id: quiz[1], body: request.postDataJSON(), ownerToken: request.headers()['x-owner-token'] || null });
            return route.fulfill({ json: { ok: true } });
        }
        if (quiz && options.quiz) {
            return route.fulfill({ json: options.quiz });
        }
        return route.fulfill({ json: {} });
    });
    // Los clics de «Guardar»/«Jugar» acaban en /host/; no hace falta cargarlo.
    await page.route('**/host/**', route => route.fulfill({ contentType: 'text/html', body: '<p>host</p>' }));
    return calls;
}

// Recoge los diálogos modales de la página (EduhootDialog, que sustituye a alert/confirm) y responde a los
// de confirmación con `accept`. El diálogo emite `eduhoot:dialog` y, si alguien responde, no se llega a mostrar.
let dialogHooks = 0;
function collectDialogs(page, accept = true) {
    const dialogs = [];
    const name = '__recordDialog' + (dialogHooks += 1);
    page.exposeFunction(name, entry => { dialogs.push(entry); });
    const install = ({ name: fn, accept: ok }) => {
        window.addEventListener('eduhoot:dialog', ev => {
            const d = ev.detail;
            const entry = { type: d.type, message: d.message };
            if (d.title) entry.title = d.title;
            if (d.items && d.items.length) entry.items = d.items;
            window[fn](entry);
            d.respond(ok);
        });
    };
    page.addInitScript(install, { name, accept });
    page.evaluate(install, { name, accept }).catch(() => {});
    return dialogs;
}

const cards = page => page.locator('#allQuestions .question-card');
const card = (page, n) => page.locator(`.question-card[data-question="${n}"]`);

async function openCreator(page, query = '?lang=es') {
    await page.goto('/create/quiz-creator/' + query);
    await expect(cards(page)).toHaveCount(1);
}

async function fillBasics(page, { name = 'Mi quiz', tags = 'física, ESO' } = {}) {
    await page.locator('#name').fill(name);
    await page.locator('#tags').fill(tags);
    // Las preguntas sin texto no se pueden guardar (NT34): la primera lleva texto salvo que el test lo ponga.
    if (!(await page.locator('#q1').inputValue())) await page.locator('#q1').fill('P');
}

test('arranca con una pregunta vacía de tipo quiz y textos en español', async ({ page }) => {
    await mockBackend(page);
    await openCreator(page);

    await expect(page.locator('#title')).toHaveText('Creador de cuestionarios');
    await expect(page.locator('[data-i18n="addQuestion"]')).toHaveText('+ Añadir pregunta');
    await expect(card(page, 1).locator('.pill')).toHaveText('Pregunta 1');
    await expect(page.locator('#type1')).toHaveValue('quiz');
    await expect(card(page, 1).locator('input[type="radio"][data-answer="1"]')).toBeChecked();
    await expect(page.locator('#time1')).toHaveValue('20');
    await expect(page.locator('#type1 option')).toHaveCount(8);
    await expect(page.locator('#visibility')).toHaveValue('private');
    await expect(page.locator('#allow-clone')).not.toBeChecked();
    await expect(page.locator('#public-warning')).toBeHidden();
});

test('quiz nuevo con sesión: sale público y con copia; si se cambia a mano no se pisa (issue #39)', async ({ page }) => {
    await mockBackend(page, { user: { nickname: 'profe' } });
    await openCreator(page);
    await expect(page.locator('#visibility')).toHaveValue('public');
    await expect(page.locator('#allow-clone')).toBeChecked();
    await page.locator('#visibility').selectOption('private');
    await expect(page.locator('#visibility')).toHaveValue('private');
});

test('cambiar el idioma traduce la página y lo recuerda', async ({ page }) => {
    await mockBackend(page);
    await openCreator(page);
    await page.locator('#lang-select').selectOption('en');
    await expect(page.locator('#title')).toHaveText('Quiz builder');
    await page.reload();
    await expect(page.locator('#title')).toHaveText('Quiz builder');
});

test('el tipo de pregunta muestra solo los campos que le tocan', async ({ page }) => {
    await mockBackend(page);
    await openCreator(page);
    const c = card(page, 1);
    const answers = c.locator('.answers');
    const answerLabels = answers.locator('label');

    await expect(answers).toBeVisible();
    // Quiz: la correcta se marca con un botón de opción dentro de cada respuesta (ya no hay campo numérico).
    await expect(c.locator('input[type="radio"][data-answer="1"]')).toBeVisible();
    await expect(page.locator('#correct1')).toBeHidden();
    await expect(page.locator('#short1')).toBeHidden();
    await expect(page.locator('#num1')).toBeHidden();

    await page.locator('#type1').selectOption('multiple');
    await expect(c.locator('input[type="checkbox"][data-answer="1"]')).toBeVisible();
    await expect(page.locator('#correct1')).toBeHidden();

    await page.locator('[id="1a3"]').fill('tres');
    await page.locator('#type1').selectOption('true-false');
    // Verdadero/Falso: dos opciones fijas con un botón para la correcta; no hay campos de texto.
    await expect(c.locator('.tf-options')).toBeVisible();
    await expect(c.locator('.tf-option')).toHaveText(['Verdadero', 'Falso']);
    await expect(answers).toBeHidden();
    await expect(page.locator('[id="1a3"]')).toHaveValue('');
    await expect(page.locator('#correct1')).toBeHidden();

    await page.locator('#type1').selectOption('short-answer');
    await expect(answers).toBeHidden();
    await expect(page.locator('#short1')).toBeVisible();
    await expect(page.locator('[id="1a1"]')).toHaveValue('');

    await page.locator('#type1').selectOption('numeric');
    await expect(page.locator('#num1')).toBeVisible();
    await expect(page.locator('#tol1')).toBeVisible();
    await expect(page.locator('#tol1')).toHaveValue('0');
    await expect(page.locator('#short1')).toBeHidden();

    await page.locator('#type1').selectOption('poll');
    await expect(answers).toBeVisible();
    await expect(page.locator('#correct1')).toBeHidden();
    await expect(page.locator('#num1')).toBeHidden();
});

test('añadir y eliminar preguntas renumera las tarjetas', async ({ page }) => {
    await mockBackend(page);
    const dialogs = collectDialogs(page);
    await openCreator(page);
    await page.locator('#q1').fill('Primera');
    await page.locator('[data-i18n="addQuestion"]').click();
    await page.locator('#q2').fill('Segunda');
    await page.locator('[data-i18n="addQuestion"]').click();
    await page.locator('#q3').fill('Tercera');
    await expect(cards(page)).toHaveCount(3);
    await expect(page.locator('#q3')).toBeFocused();

    await card(page, 1).locator('.question-card-head .remove-card').click();
    expect(dialogs).toEqual([{ type: 'confirm', message: '¿Eliminar esta pregunta?' }]);
    await expect(cards(page)).toHaveCount(2);
    await expect(card(page, 1).locator('.pill')).toHaveText('Pregunta 1');
    await expect(page.locator('#q1')).toHaveValue('Segunda');
    await expect(page.locator('#q2')).toHaveValue('Tercera');
    await expect(card(page, 2).locator('.pill')).toHaveText('Pregunta 2');
});

test('rechazar el confirm no elimina la pregunta', async ({ page }) => {
    await mockBackend(page);
    collectDialogs(page, false);
    await openCreator(page);
    await card(page, 1).locator('.question-card-head .remove-card').click();
    await expect(cards(page)).toHaveCount(1);
});

test('etiquetas sugeridas: se añaden al tocarlas y se marcan como activas', async ({ page }) => {
    await mockBackend(page, { tags: ['física', 'química'] });
    await openCreator(page);
    const suggestions = page.locator('#tag-suggestions');
    await expect(suggestions.locator('.label')).toHaveText('Etiquetas usadas (toca para añadir)');
    await expect(suggestions.locator('.tag')).toHaveText(['física', 'química']);

    await page.locator('#tags').fill('ESO');
    await suggestions.locator('.tag', { hasText: 'química' }).click();
    await expect(page.locator('#tags')).toHaveValue('eso, química');
    await expect(suggestions.locator('.tag.active')).toHaveText(['química']);
    // Tocar una que ya está no la duplica.
    await suggestions.locator('.tag', { hasText: 'química' }).click();
    await expect(page.locator('#tags')).toHaveValue('eso, química');
});

test('sin etiquetas conocidas no hay bloque de sugerencias', async ({ page }) => {
    await mockBackend(page);
    await openCreator(page);
    await expect(page.locator('#tag-suggestions')).toBeEmpty();
});

test('aviso de visibilidad: solo sin sesión y si no es privado', async ({ page }) => {
    await mockBackend(page);
    await openCreator(page);
    await page.locator('#visibility').selectOption('public');
    await expect(page.locator('#public-warning')).toBeVisible();
    await page.locator('#visibility').selectOption('unlisted');
    await expect(page.locator('#public-warning')).toBeVisible();
    await page.locator('#visibility').selectOption('private');
    await expect(page.locator('#public-warning')).toBeHidden();
});

test('con sesión no hay aviso y el título lleva el usuario', async ({ page }) => {
    await mockBackend(page, { user: { nickname: 'profe' } });
    await openCreator(page);
    await page.locator('#visibility').selectOption('public');
    await expect(page).toHaveTitle('EduHoot [profe] - Creator');
    await expect(page.locator('#public-warning')).toBeHidden();
});

test('validación: nombre, etiquetas y preguntas obligatorios', async ({ page }) => {
    const calls = await mockBackend(page);
    const dialogs = collectDialogs(page);
    await openCreator(page);

    await page.locator('[data-i18n="btnPlayLocal"]').click();
    await page.locator('#name').fill('  ');
    await page.locator('#save-bottom').click();
    await page.locator('#name').fill('Quiz');
    await page.locator('[data-i18n="btnPlayLocal"]').click();
    await page.locator('#tags').fill('a');
    await card(page, 1).locator('.question-card-head .remove-card').click(); // confirm → acepta
    await page.locator('[data-i18n="btnPlayLocal"]').click();

    await expect.poll(() => dialogs.length).toBe(5);
    const missingAll = ['Un nombre de al menos 3 caracteres.', 'Al menos 1 etiqueta.', 'La pregunta 1 no tiene texto.'];
    expect(dialogs.map(d => d.items || d.message)).toEqual([
        missingAll,
        missingAll,
        ['Al menos 1 etiqueta.', 'La pregunta 1 no tiene texto.'],
        '¿Eliminar esta pregunta?',
        ['Añade preguntas']
    ]);
    expect(dialogs[0]).toMatchObject({ type: 'alert', title: 'Faltan datos', message: 'Para guardar el cuestionario hace falta:' });
    expect(calls.local).toEqual([]);
});

test('validación: un nombre de menos de 3 caracteres se rechaza y el foco va al primer campo que falta', async ({ page }) => {
    await mockBackend(page);
    await openCreator(page);
    // Quiz nuevo: el foco empieza en el nombre.
    await expect(page.locator('#name')).toBeFocused();
    await page.locator('#name').fill('ab');
    await page.locator('#q1').fill('P');
    await page.locator('#save-bottom').click();
    const dialog = page.locator('.eh-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.eh-dialog__title')).toHaveText('Faltan datos');
    await expect(dialog.locator('li')).toHaveText(['Un nombre de al menos 3 caracteres.', 'Al menos 1 etiqueta.']);
    await expect(dialog.locator('.eh-dialog__ok')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('#name')).toBeFocused();
    // Con el nombre bien, el primer campo que falta son las etiquetas.
    await page.locator('#name').fill('abc');
    await page.locator('#save-bottom').click();
    await page.locator('.eh-dialog__ok').click();
    await expect(page.locator('#tags')).toBeFocused();
});

test('«Jugar sin guardar» crea un quiz anónimo con todo el payload y va a /host/', async ({ page }) => {
    const calls = await mockBackend(page);
    await openCreator(page);
    await fillBasics(page);
    await page.locator('#visibility').selectOption('unlisted');
    await page.locator('#allow-clone').check();
    await page.locator('#language').fill(' català ');
    await page.locator('#license').fill('CC BY');
    await page.locator('#description').fill('Desc');

    await page.locator('#q1').fill('Capital?');
    for (const [i, v] of ['Roma', 'París', 'Berlín', 'Lisboa'].entries()) {
        await page.locator(`[id="1a${i + 1}"]`).fill(v);
    }
    await card(page, 1).locator('input[type="radio"][data-answer="2"]').check();
    await page.locator('#time1').fill('200');
    await page.locator('#img1').fill('/icons/logo.svg');

    await page.locator('[data-i18n="addQuestion"]').click();
    await page.locator('#q2').fill('Primers?');
    await page.locator('#type2').selectOption('multiple');
    for (const [i, v] of ['2', '4', '5', '9'].entries()) {
        await page.locator(`[id="2a${i + 1}"]`).fill(v);
    }
    await card(page, 2).locator('input[type="checkbox"][data-answer="1"]').check();
    await card(page, 2).locator('input[type="checkbox"][data-answer="3"]').check();
    await page.locator('#time2').fill('2');

    await page.locator('[data-i18n="addQuestion"]').click();
    await page.locator('#q3').fill('Ciutat?');
    await page.locator('#type3').selectOption('short-answer');
    await page.locator('#short3').fill('Madrid|madrid, Barcelona');

    await page.locator('[data-i18n="addQuestion"]').click();
    await page.locator('#q4').fill('Pi?');
    await page.locator('#type4').selectOption('numeric');
    await page.locator('#num4').fill('3,14');
    await page.locator('#tol4').fill('0,01');

    await page.locator('[data-i18n="addQuestion"]').click();
    await page.locator('#q5').fill('Color?');
    await page.locator('#type5').selectOption('poll');
    await page.locator('[id="5a1"]').fill('Roig');
    await page.locator('[id="5a2"]').fill('Blau');

    await page.locator('[data-i18n="btnPlayLocal"]').click();
    await page.waitForURL('**/host/?id=new1');

    expect(calls.local).toHaveLength(1);
    const body = calls.local[0];
    expect(body.ownerToken).toMatch(/^[0-9a-f]{32}$/);
    delete body.ownerToken;
    expect(body).toEqual({
        name: 'Mi quiz',
        tags: ['física', 'eso'],
        visibility: 'unlisted',
        allowClone: true,
        language: 'català',
        license: 'CC BY',
        description: 'Desc',
        questions: [
            { question: 'Capital?', answers: ['Roma', 'París', 'Berlín', 'Lisboa'], correct: 2, correctAnswers: [2], type: 'quiz', time: 120, image: '/icons/logo.svg', video: '' },
            { question: 'Primers?', answers: ['2', '4', '5', '9'], correct: 1, correctAnswers: [1, 3], type: 'multiple', time: 20, image: '', video: '' },
            { question: 'Ciutat?', answers: ['', '', '', ''], correct: 1, correctAnswers: [1], type: 'short-answer', time: 20, image: '', video: '', acceptedAnswers: ['Madrid', 'Barcelona'] },
            { question: 'Pi?', answers: ['', '', '', ''], correct: 1, correctAnswers: [1], type: 'numeric', time: 20, image: '', video: '', numericAnswer: 3.14, tolerance: 0.01 },
            { question: 'Color?', answers: ['Roig', 'Blau', '', ''], correctAnswers: [], type: 'poll', time: 20, image: '', video: '' }
        ]
    });
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('localQuizzes') || '[]'));
    expect(stored).toEqual(['new1']);
});

test('«Guardar» sin sesión también crea el quiz anónimo', async ({ page }) => {
    const calls = await mockBackend(page);
    await openCreator(page);
    await fillBasics(page);
    await page.locator('#q1').fill('P');
    await page.locator('#save-bottom').click();
    await page.waitForURL('**/host/?id=new1');
    expect(calls.local).toHaveLength(1);
});

test('el bloque de botones se repite encima de las preguntas, idéntico al de abajo, y funciona igual', async ({ page }) => {
    const calls = await mockBackend(page);
    await openCreator(page);
    const top = page.locator('.actions-top');
    const bottom = page.locator('.panel.actions').last();
    // Mismos botones y mismo texto informativo en los dos bloques.
    await expect(top.locator('button')).toHaveText(['Guardar el cuestionario', 'Jugar sin guardar', 'Cancelar y volver']);
    await expect(bottom.locator('button')).toHaveText(['Guardar el cuestionario', 'Jugar sin guardar', 'Cancelar y volver']);
    expect(await top.locator('p.subtext').innerHTML()).toBe(await bottom.locator('p.subtext').innerHTML());
    expect(await top.evaluate(el => el.className)).toContain('panel actions');
    // Va debajo de la configuración (descripción) y justo encima de las preguntas.
    const topBox = await top.boundingBox();
    const desc = await page.locator('#description').boundingBox();
    const firstCard = await cards(page).first().boundingBox();
    expect(topBox.y).toBeGreaterThan(desc.y + desc.height);
    expect(topBox.y + topBox.height).toBeLessThan(firstCard.y);
    // Mismas medidas que el de abajo.
    const bottomBox = await bottom.boundingBox();
    expect(Math.round(topBox.width)).toBe(Math.round(bottomBox.width));
    await fillBasics(page);
    await page.locator('#q1').fill('P');
    await top.locator('button').first().click();
    await page.waitForURL('**/host/?id=new1');
    expect(calls.local).toHaveLength(1);
});

const REALTIME_ERROR = {
    es: 'No se pudo conectar con el servidor en tiempo real. Recarga la página e inténtalo de nuevo.',
    en: 'Could not connect to the real-time server. Reload the page and try again.',
    ca: 'No s\'ha pogut connectar amb el servidor en temps real. Recarrega la pàgina i torna-ho a provar.',
    va: 'No s\'ha pogut connectar amb el servidor en temps real. Recarrega la pàgina i torna-ho a intentar.',
    fr: 'Impossible de se connecter au serveur en temps réel. Recharge la page et réessaie.',
    de: 'Verbindung zum Echtzeit-Server nicht möglich. Lade die Seite neu und versuche es erneut.',
    it: 'Impossibile connettersi al server in tempo reale. Ricarica la pagina e riprova.',
    pt: 'Não foi possível ligar ao servidor em tempo real. Recarregue a página e tente novamente.',
    bg: 'Не може да се свърже със сървъра в реално време. Презареди страницата и опитай отново.',
    ar: 'تعذّر الاتصال بالخادم الفوري. أعد تحميل الصفحة وحاول مرة أخرى.'
};

for (const lang of ['es', 'en', 'ca', 'va', 'fr', 'de', 'it', 'pt', 'bg', 'ar']) {
    test(`sin conexión en tiempo real, el aviso de «Guardar» sale traducido (${lang})`, async ({ page }) => {
        await mockBackend(page, { user: { nickname: 'profe' } });
        // Sin socket.io no hay conexión en tiempo real.
        await page.route('**/socket.io/socket.io.js', route => route.fulfill({ contentType: 'application/javascript', body: '' }));
        const dialogs = collectDialogs(page);
        await openCreator(page, '?lang=' + lang);
        await fillBasics(page, { name: 'Sense connexió', tags: 'x' });
        await page.locator('#q1').fill('P');
        await page.locator('.actions-top button').first().click();
        await expect.poll(() => dialogs.length).toBe(1);
        expect(dialogs[0].message).toBe(REALTIME_ERROR[lang]);
    });
}

test('«Guardar» con sesión emite newQuiz y vuelve a la biblioteca al recibir startGameFromCreator (NT31)', async ({ page }) => {
    const calls = await mockBackend(page, { user: { nickname: 'profe' } });
    await openCreator(page);
    await fillBasics(page, { name: 'Amb sessió', tags: 'x' });
    await page.locator('#q1').fill('P');
    await page.locator('#save-bottom').click();

    await expect.poll(() => page.evaluate(() => window.__emits.length)).toBe(1);
    const emit = await page.evaluate(() => window.__emits[0]);
    expect(emit.name).toBe('newQuiz');
    expect(emit.data).toMatchObject({ id: 0, name: 'Amb sessió', tags: ['x'], visibility: 'public', allowClone: true });
    expect(emit.data.questions).toHaveLength(1);
    expect(calls.local).toEqual([]);

    await page.evaluate(() => window.__serverEmit('startGameFromCreator', 'srv7'));
    await page.waitForURL(url => url.pathname === '/create/');
});

test('quizValidationError del servidor se muestra como alert', async ({ page }) => {
    await mockBackend(page, { user: { nickname: 'profe' } });
    const dialogs = collectDialogs(page);
    await openCreator(page);
    await page.evaluate(() => window.__serverEmit('quizValidationError', { error: 'Massa preguntes' }));
    await page.evaluate(() => window.__serverEmit('quizValidationError', null));
    await expect.poll(() => dialogs.map(d => d.message)).toEqual(['Massa preguntes', 'No se pudo guardar el cuestionario.']);
});

test('error del servidor al crear el quiz anónimo: alert y no navega', async ({ page }) => {
    await mockBackend(page);
    await page.route('**/api/quizzes/local', route => route.fulfill({ status: 400, json: { error: 'Quiz invàlid' } }));
    const dialogs = collectDialogs(page);
    await openCreator(page);
    await fillBasics(page);
    await page.locator('[data-i18n="btnPlayLocal"]').click();
    await expect.poll(() => dialogs.map(d => d.message)).toEqual(['Quiz invàlid']);
    expect(page.url()).toContain('/create/quiz-creator/');
});

test('?id= carga el quiz para editarlo con todos sus campos', async ({ page }) => {
    await mockBackend(page, { quiz: editableQuiz, tags: ['física'] });
    await page.goto('/create/quiz-creator/?id=q9&lang=es');
    await expect(cards(page)).toHaveCount(4);

    await expect(page.locator('#subtitle')).toHaveText('Editando quiz ID q9 · Repàs');
    await expect(page.locator('#name')).toHaveValue('Repàs');
    await expect(page.locator('#tags')).toHaveValue('física, eso');
    await expect(page.locator('#tag-suggestions .tag.active')).toHaveText(['física']);
    await expect(page.locator('#visibility')).toHaveValue('unlisted');
    await expect(page.locator('#allow-clone')).toBeChecked();
    await expect(page.locator('#language')).toHaveValue('català');
    await expect(page.locator('#license')).toHaveValue('CC BY-SA 4.0');
    await expect(page.locator('#description')).toHaveValue('Un repàs curt');

    await expect(page.locator('#q1')).toHaveValue('Capital de França?');
    await expect(page.locator('[id="1a2"]')).toHaveValue('París');
    await expect(card(page, 1).locator('input[type="radio"][data-answer="2"]')).toBeChecked();
    await expect(page.locator('#time1')).toHaveValue('30');
    await expect(page.locator('#type2')).toHaveValue('multiple');
    await expect(card(page, 2).locator('input[type="checkbox"]:checked')).toHaveCount(2);
    await expect(page.locator('#type3')).toHaveValue('short-answer');
    await expect(page.locator('#short3')).toHaveValue('Madrid|madriz');
    await expect(page.locator('#type4')).toHaveValue('numeric');
    await expect(page.locator('#num4')).toHaveValue('3.14');
    await expect(page.locator('#tol4')).toHaveValue('0.01');
});

test('editar y guardar hace PUT con el token anónimo y vuelve a /create/', async ({ page }) => {
    const calls = await mockBackend(page, { quiz: editableQuiz });
    const dialogs = collectDialogs(page);
    await page.addInitScript(() => localStorage.setItem('anonOwnerToken', 'tok123'));
    await page.goto('/create/quiz-creator/?id=q9&lang=es');
    await expect(cards(page)).toHaveCount(4);

    await page.locator('#name').fill('Repàs 2');
    await page.locator('#save-bottom').click();
    await page.waitForURL(url => url.pathname === '/create/');

    expect(dialogs.map(d => d.message)).toEqual(['Cuestionario actualizado']);
    expect(calls.local).toEqual([]);
    expect(calls.put).toHaveLength(1);
    expect(calls.put[0].id).toBe('q9');
    expect(calls.put[0].ownerToken).toBe('tok123');
    expect(calls.put[0].body).toMatchObject({ name: 'Repàs 2', tags: ['física', 'eso'], visibility: 'unlisted', allowClone: true });
    expect(calls.put[0].body.questions).toHaveLength(4);
    expect(calls.put[0].body).not.toHaveProperty('id');
});

test('«Cancelar y volver» pide confirmación antes de salir y vuelve a la biblioteca', async ({ page }) => {
    await mockBackend(page);
    await openCreator(page);

    // Sin cambios se sale directamente; con un cambio pide confirmación.
    await page.locator('#name').fill('Cambio');
    await page.locator('[data-i18n="btnCancel"]').click();
    const dialog = page.locator('.eh-dialog');
    await expect(dialog).toContainText('¿Seguro que quieres salir? Se perderán los cambios.');
    await dialog.locator('.eh-dialog__cancel').click();
    await expect(dialog).toHaveCount(0);
    expect(page.url()).toContain('/create/quiz-creator/');

    await page.locator('[data-i18n="btnCancel"]').click();
    await page.locator('.eh-dialog__ok').click();
    await page.waitForURL(url => url.pathname === '/create/');
});

test('volver al origen: ?from= del propio sitio se respeta y una ruta externa se ignora (NT31)', async ({ page }) => {
    await mockBackend(page);
    await page.goto('/create/quiz-creator/?lang=es&from=/create/partidas/');
    await expect(cards(page)).toHaveCount(1);
    await page.locator('#name').fill('Cambio');
    await page.locator('[data-i18n="btnCancel"]').click();
    await page.locator('.eh-dialog__ok').click();
    await page.waitForURL(url => url.pathname === '/create/partidas/');

    await page.goto('/create/quiz-creator/?lang=es&from=//otro-sitio.example/x');
    await expect(cards(page)).toHaveCount(1);
    await page.locator('#name').fill('Cambio');
    await page.locator('[data-i18n="btnCancel"]').click();
    await page.locator('.eh-dialog__ok').click();
    await page.waitForURL(url => url.pathname === '/create/');
});

test('vista previa de imagen y de vídeo de YouTube', async ({ page }) => {
    await mockBackend(page);
    await openCreator(page);
    const c = card(page, 1);
    await page.locator('#img1').fill('/icons/logo.svg');
    await expect(c.locator('.image-thumb')).toBeVisible();
    await page.locator('#img1').fill('');
    await expect(c.locator('.image-thumb')).toBeHidden();

    await page.locator('#vid1').fill('https://youtu.be/abc123');
    await expect(c.locator('iframe.video-thumb')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/abc123');
    await expect(c.locator('iframe.video-thumb')).not.toHaveClass(/hidden/);
    await page.locator('#vid1').fill('');
    await expect(c.locator('iframe.video-thumb')).toHaveClass(/hidden/);
});

test('correspondencia: parejas, impostoras, límite de 8 y lo que se guarda', async ({ page }) => {
    const calls = await mockBackend(page);
    await openCreator(page);
    await fillBasics(page);
    await page.locator('#q1').fill('Capitales');
    await page.locator('#type1').selectOption('matching');

    const editor = page.locator('#match1');
    await expect(editor.locator('.matching-row')).toHaveCount(2);
    await expect(card(page, 1).locator('.answers')).toBeHidden();
    await expect(page.locator('#correct1')).toBeHidden();

    await editor.locator('.match-left').nth(0).fill('Francia');
    await editor.locator('.match-right').nth(0).fill('París');
    await editor.locator('.match-left').nth(1).fill('Italia');
    await editor.locator('.match-right').nth(1).fill('Roma');
    await editor.locator('.match-add-impostor').click();
    await editor.locator('.match-impostor').fill('Lisboa');
    await expect(editor.locator('.matching-count')).toHaveText('3 de 8 elementos en la columna derecha');

    for (let i = 0; i < 5; i++) await editor.locator('.match-add-pair').click();
    await expect(editor.locator('.matching-count')).toHaveText('8 de 8 elementos en la columna derecha');
    await expect(editor.locator('.match-add-pair')).toBeDisabled();
    await expect(editor.locator('.match-add-impostor')).toBeDisabled();
    // Las filas vacías se quitan (o no se guardan si están del todo vacías).
    for (let i = 0; i < 5; i++) await editor.locator('.matching-row:not(.is-impostor) .match-remove').last().click();
    await expect(editor.locator('.match-add-pair')).toBeEnabled();

    await page.locator('[data-i18n="btnPlayLocal"]').click();
    await expect.poll(() => calls.local.length).toBe(1);
    const q = calls.local[0].questions[0];
    expect(q.type).toBe('matching');
    expect(q.answers).toEqual(['', '', '', '']);
    expect(q.pairs).toEqual([
        { left: 'Francia', right: 'París' },
        { left: 'Italia', right: 'Roma' },
        { left: '', right: 'Lisboa' }
    ]);
});

test('correspondencia: avisos al guardar si falta algo o se repite la derecha', async ({ page }) => {
    const calls = await mockBackend(page);
    const dialogs = collectDialogs(page);
    await openCreator(page);
    await fillBasics(page);
    await page.locator('#type1').selectOption('matching');
    const editor = page.locator('#match1');
    const play = () => page.locator('[data-i18n="btnPlayLocal"]').click();

    await editor.locator('.match-left').nth(0).fill('a');
    await play();
    await editor.locator('.match-right').nth(0).fill('1');
    await play();
    await editor.locator('.match-left').nth(1).fill('b');
    await editor.locator('.match-right').nth(1).fill(' 1 ');
    await play();

    await expect.poll(() => dialogs.length).toBe(3);
    expect(dialogs.map(d => d.items)).toEqual([
        ['Pregunta 1: completa las dos columnas de cada pareja o quítala.'],
        ['Pregunta 1: la correspondencia necesita al menos 2 parejas completas.'],
        ['Pregunta 1: los elementos de la derecha no se pueden repetir.']
    ]);
    expect(calls.local).toEqual([]);
});

test('correspondencia: al editar se cargan parejas e impostoras', async ({ page }) => {
    const quiz = { ...editableQuiz, questions: [{
        question: 'Capitales', type: 'matching', time: 20,
        pairs: [{ left: 'Francia', right: 'París' }, { left: 'Italia', right: 'Roma' }, { left: '', right: 'Lisboa' }]
    }] };
    await mockBackend(page, { quiz });
    await page.goto('/create/quiz-creator/?id=q9&lang=es');
    await expect(page.locator('#type1')).toHaveValue('matching');
    const editor = page.locator('#match1');
    await expect(editor.locator('.match-left')).toHaveCount(2);
    await expect(editor.locator('.match-right').nth(1)).toHaveValue('Roma');
    await expect(editor.locator('.match-impostor')).toHaveValue('Lisboa');
});

test('ordenar: elementos en el orden correcto, límite de 8 y lo que se guarda', async ({ page }) => {
    const calls = await mockBackend(page);
    await openCreator(page);
    await fillBasics(page);
    await page.locator('#q1').fill('Pasos del arranque');
    await page.locator('#type1').selectOption('order');

    const editor = page.locator('#order1');
    await expect(editor.locator('.order-row')).toHaveCount(2);
    await expect(card(page, 1).locator('.answers')).toBeHidden();
    await expect(page.locator('#correct1')).toBeHidden();

    const items = ['Encender el equipo', 'Cargar el sistema', 'Iniciar sesión'];
    for (let i = 0; i < items.length; i++) {
        if (i >= 2) await editor.locator('.order-add').click();
        await editor.locator('.order-item').nth(i).fill(items[i]);
    }
    await expect(editor.locator('.order-count')).toHaveText('3 de 8 elementos');

    // Límite de 8: con filas vacías, el botón se desactiva; al quitarlas, vuelve a estar activo.
    for (let i = 0; i < 5; i++) await editor.locator('.order-add').click();
    await expect(editor.locator('.order-count')).toHaveText('8 de 8 elementos');
    await expect(editor.locator('.order-add')).toBeDisabled();
    for (let i = 0; i < 5; i++) await editor.locator('.order-remove').last().click();
    await expect(editor.locator('.order-add')).toBeEnabled();
    await expect(editor.locator('.order-count')).toHaveText('3 de 8 elementos');

    await page.locator('#orderGrading1').selectOption('-1');
    await page.locator('#orderLayout1').selectOption('horizontal');

    await page.locator('[data-i18n="btnPlayLocal"]').click();
    await expect.poll(() => calls.local.length).toBe(1);
    const q = calls.local[0].questions[0];
    expect(q.type).toBe('order');
    expect(q.items).toEqual(items);
    expect(q.orderGrading).toBe(-1);
    expect(q.layout).toBe('horizontal');
    expect(q.correctAnswers).toEqual([1]);
    expect(q.answers).toEqual(['', '', '', '']);
});

test('ordenar: avisos al guardar si hay menos de 2 elementos o se repiten', async ({ page }) => {
    const calls = await mockBackend(page);
    const dialogs = collectDialogs(page);
    await openCreator(page);
    await fillBasics(page);
    await page.locator('#type1').selectOption('order');
    const editor = page.locator('#order1');
    const play = () => page.locator('[data-i18n="btnPlayLocal"]').click();

    await play();
    await editor.locator('.order-item').nth(0).fill('a');
    await play();
    await editor.locator('.order-item').nth(1).fill('b');
    await editor.locator('.order-add').click();
    await editor.locator('.order-item').nth(2).fill(' a ');
    await play();

    await expect.poll(() => dialogs.length).toBe(3);
    expect(dialogs.map(d => d.items)).toEqual([
        ['Pregunta 1: ordenar necesita al menos 2 elementos.'],
        ['Pregunta 1: ordenar necesita al menos 2 elementos.'],
        ['Pregunta 1: los elementos no se pueden repetir.']
    ]);
    expect(calls.local).toEqual([]);
});

test('ordenar: al editar se cargan elementos, puntuación y disposición', async ({ page }) => {
    const quiz = { ...editableQuiz, questions: [{
        question: 'Pasos', type: 'order', time: 20,
        items: ['Uno', 'Dos', 'Tres'], orderGrading: -1, layout: 'horizontal'
    }] };
    await mockBackend(page, { quiz });
    await page.goto('/create/quiz-creator/?id=q9&lang=es');
    await expect(page.locator('#type1')).toHaveValue('order');
    const editor = page.locator('#order1');
    await expect(editor.locator('.order-item')).toHaveCount(3);
    await expect(editor.locator('.order-item').nth(2)).toHaveValue('Tres');
    await expect(page.locator('#orderGrading1')).toHaveValue('-1');
    await expect(page.locator('#orderLayout1')).toHaveValue('horizontal');
});

test('ordenar: el selector de puntuació ofrece els nou modes i guarda el triat', async ({ page }) => {
    const calls = await mockBackend(page);
    await openCreator(page);
    await fillBasics(page);
    await page.locator('#type1').selectOption('order');
    const editor = page.locator('#order1');
    await editor.locator('.order-item').nth(0).fill('a');
    await editor.locator('.order-item').nth(1).fill('b');
    const grading = page.locator('#orderGrading1');
    await expect(grading.locator('option')).toHaveCount(9);
    await grading.selectOption('7');
    await page.locator('[data-i18n="btnPlayLocal"]').click();
    await expect.poll(() => calls.local.length).toBe(1);
    expect(calls.local[0].questions[0].orderGrading).toBe(7);
});

test('?id= deja el cursor en el campo «Título del cuestionario»', async ({ page }) => {
    await mockBackend(page, { quiz: editableQuiz, tags: ['física'] });
    await page.goto('/create/quiz-creator/?id=q9&lang=es');
    await expect(cards(page)).toHaveCount(4);
    await expect(page.locator('#name')).toBeFocused();
});

test('reordenar preguntas: subir, bajar y mover a una posición (W33)', async ({ page }) => {
    await mockBackend(page, { quiz: editableQuiz });
    await page.goto('/create/quiz-creator/?id=q9&lang=es');
    const texts = () => page.locator('#allQuestions textarea.question').evaluateAll(els => els.map(e => e.value));
    await expect(page.locator('#allQuestions .question-card')).toHaveCount(4);
    // Los extremos no pueden salir de la lista.
    await expect(page.locator('.question-card').first().locator('.move-up')).toBeDisabled();
    await expect(page.locator('.question-card').last().locator('.move-down')).toBeDisabled();

    await page.locator('.question-card').nth(1).locator('.move-up').click();
    expect(await texts()).toEqual(['Quins són primers?', 'Capital de França?', 'Capital?', 'Pi?']);
    // El foco va al enunciado de la pregunta movida.
    await expect(page.locator('.question-card').nth(0).locator('textarea.question')).toBeFocused();
    await page.locator('.question-card').nth(0).locator('.move-down').click();
    expect(await texts()).toEqual(['Capital de França?', 'Quins són primers?', 'Capital?', 'Pi?']);
    await expect(page.locator('.question-card').nth(1).locator('textarea.question')).toBeFocused();

    // Mover a una posición: la última pasa a la primera.
    await page.locator('.question-card').nth(3).locator('.move-to').fill('1');
    await page.locator('.question-card').nth(3).locator('.move-to').press('Enter');
    expect(await texts()).toEqual(['Pi?', 'Capital de França?', 'Quins són primers?', 'Capital?']);
    await expect(page.locator('.question-card').nth(0).locator('textarea.question')).toBeFocused();
    await expect(page.locator('.question-card').nth(0).locator('.move-to')).toHaveValue('1');
});

test('editar una sola pregunta no comprueba nombre, etiquetas ni las otras preguntas', async ({ page }) => {
    // Quiz heredado sin etiquetas y con otra pregunta en blanco: solo se valida la que se edita.
    const legacy = { ...editableQuiz, tags: [], questions: [
        editableQuiz.questions[0],
        { question: '', type: 'quiz', answers: ['', '', '', ''], correct: 1, correctAnswers: [1], time: 20 }
    ] };
    const calls = await mockBackend(page, { quiz: legacy });
    const dialogs = collectDialogs(page);
    await page.goto('/create/quiz-creator/?id=q9&question=1&lang=es');
    await expect(page.locator('.question-card:visible')).toHaveCount(1);
    await page.locator('.question-card[data-question="1"] textarea.question').fill('Capital de Portugal?');
    await page.locator('#save-bottom').click();
    await page.waitForURL(url => url.pathname === '/create/');
    expect(dialogs.map(d => d.message)).toEqual(['Cuestionario actualizado']);
    expect(calls.put).toHaveLength(1);
    expect(calls.put[0].body.tags).toEqual([]);
    expect(calls.put[0].body.questions[0].question).toBe('Capital de Portugal?');
});

test('editar la pregunta que se ve sí exige que tenga texto', async ({ page }) => {
    const calls = await mockBackend(page, { quiz: editableQuiz });
    const dialogs = collectDialogs(page);
    await page.goto('/create/quiz-creator/?id=q9&question=2&lang=es');
    await page.locator('.question-card[data-question="2"] textarea.question').fill('');
    await page.locator('#save-bottom').click();
    await expect.poll(() => dialogs.length).toBe(1);
    expect(dialogs[0].items.join(' ')).toContain('2');
    expect(calls.put).toHaveLength(0);
});

test('editar una sola pregunta muestra el cuestionario (número y nombre) destacado y sin poder cambiarlo', async ({ page }) => {
    await mockBackend(page, { quiz: editableQuiz });
    await page.goto('/create/quiz-creator/?id=q9&question=1&lang=es');
    const box = page.locator('#single-quiz');
    await expect(box).toBeVisible();
    await expect(box).toContainText('Cuestionario');
    await expect(page.locator('#single-quiz-id')).toHaveText('#q9');
    await expect(page.locator('#single-quiz-name')).toHaveText(editableQuiz.name);
    // Sin ningún campo editable para el nombre del quiz, y destacado (borde de color).
    await expect(box.locator('input, textarea, select')).toHaveCount(0);
    await expect(page.locator('#name')).toHaveCount(0);
    await expect(box).toHaveCSS('border-top-width', '2px');
    // Al editar el quiz entero no aparece.
    await page.goto('/create/quiz-creator/?id=q9&lang=es');
    await expect(page.locator('#name')).toBeVisible();
    await expect(page.locator('#single-quiz')).toHaveCount(0);
});


test('#39: la primera vegada, en obrir el creador per a un qüestionari nou, es tria com compartir-lo i s\'aplica al formulari', async ({ page }) => {
    await mockBackend(page, { user: { nickname: 'profe' }, sharing: null });
    const patches = [];
    await page.route('**/api/auth/preferences', route => {
        if (route.request().method() === 'PATCH') { patches.push(route.request().postDataJSON()); return route.fulfill({ json: { ok: true } }); }
        return route.fulfill({ json: { newQuizSharing: null } });
    });
    await openCreator(page);
    await expect(page.locator('#sharing-choice')).toBeVisible();
    // Obligatori la primera vegada: Esc no el tanca.
    await page.keyboard.press('Escape');
    await expect(page.locator('#sharing-choice')).toBeVisible();
    await expect(page.locator('#sharing-cancel')).toHaveCount(0);
    await page.locator('#sharing-vis-private').check();
    await page.locator('#sharing-ok').click();
    await expect(page.locator('#sharing-choice')).toHaveCount(0);
    expect(patches).toEqual([{ newQuizSharing: { visibility: 'private', allowClone: false } }]);
    await expect(page.locator('#visibility')).toHaveValue('private');
    await expect(page.locator('#allow-clone')).not.toBeChecked();
});

test('#39: amb la tria guardada, el qüestionari nou la pren sense preguntar', async ({ page }) => {
    await mockBackend(page, { user: { nickname: 'profe' }, sharing: { visibility: 'unlisted', allowClone: true } });
    await openCreator(page);
    await expect(page.locator('#visibility')).toHaveValue('unlisted');
    await expect(page.locator('#allow-clone')).toBeChecked();
    await expect(page.locator('#sharing-choice')).toHaveCount(0);
});
