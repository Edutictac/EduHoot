const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// Paquet SCORM (W4): Solo dins d'un iframe amb ?scorm=1 avisa la pàgina que l'incrusta
// amb el resultat (postMessage), i amaga les eixides cap a la resta d'EduHoot.

const quiz = {
    id: 'q1', name: 'Geografia', tags: [],
    questions: [
        { question: 'Capital de França?', type: 'quiz', answers: ['París', 'Roma', 'Madrid', 'Lisboa'], correctAnswers: [1], time: 20 },
        { question: 'Capital d\'Itàlia?', type: 'quiz', answers: ['París', 'Roma', 'Madrid', 'Lisboa'], correctAnswers: [2], time: 20 }
    ]
};

const HOST = `<!doctype html><title>LMS</title><iframe id="f" style="width:900px;height:700px;border:0"></iframe>
<script>window.__msgs = [];
window.addEventListener('message', function(e){ window.__msgs.push({ origin: e.origin, data: e.data }); });
document.getElementById('f').src = '/solo/?id=q1&scorm=1&lang=ca';</script>`;

async function stub(page) {
    // Ordre fix de preguntes i respostes (Solo les barreja amb Math.random).
    await page.addInitScript(() => { Math.random = () => 0.999; });
    await page.route(/^https:\/\//, r => r.abort());
    await page.route('**/scorm-host.html', r => r.fulfill({ contentType: 'text/html', body: HOST }));
    await page.route('**/api/**', r => {
        const p = new URL(r.request().url()).pathname;
        if (p === '/api/public-quizzes') return r.fulfill({ json: [] });
        if (p.endsWith('/solo-ranking')) return r.fulfill({ json: { top: [] } });
        if (p === '/api/quizzes/q1') return r.fulfill({ json: quiz });
        return r.fulfill({ json: {} });
    });
}

test('Solo en un iframe amb scorm=1 envia el resultat a la pàgina de l\'LMS', async ({ page }) => {
    await stub(page);
    await page.goto('/scorm-host.html');
    const solo = page.frameLocator('#f');
    await expect(solo.locator('#start-form')).toBeVisible();
    await solo.locator('#start-btn').click();
    for (const [text, right] of [['Capital de França?', 'París'], ['Capital d\'Itàlia?', 'Roma']]) {
        // Espera l'enunciat nou: entre preguntes encara es veuen les respostes anteriors, bloquejades.
        await expect(solo.getByText(text)).toBeVisible({ timeout: 20000 });
        // I que ja no queden marques de la pregunta anterior (correct/wrong).
        await expect(solo.locator('#answers .answer.correct, #answers .answer.wrong')).toHaveCount(0, { timeout: 20000 });
        await expect(solo.locator('#answers .answer', { hasText: right })).toBeEnabled({ timeout: 20000 });
        await solo.locator('#answers .answer', { hasText: right }).click();
    }
    await expect.poll(() => page.evaluate(() => window.__msgs.length), { timeout: 40000 }).toBeGreaterThan(0);
    const msg = await page.evaluate(() => window.__msgs[window.__msgs.length - 1]);
    expect(msg.data.type).toBe('eduhoot:result');
    expect(msg.data.quizId).toBe('q1');
    expect(msg.data.total).toBe(2);
    expect(msg.data.correct).toBe(2);
    expect(msg.origin).toBe(new URL(page.url()).origin);
});

test('dins del paquet SCORM s\'amaguen les eixides cap a la resta d\'EduHoot', async ({ page }) => {
    await stub(page);
    await page.goto('/scorm-host.html');
    const solo = page.frameLocator('#f');
    await expect(solo.locator('#start-form')).toBeVisible();
    await expect(solo.locator('.back-links')).toBeHidden();
    await expect(solo.locator('.ett-footer')).toBeHidden();
});

test('sense scorm=1 no s\'amaga res i no s\'envia cap missatge', async ({ page }) => {
    await stub(page);
    await page.goto('/solo/?id=q1&lang=ca');
    await expect(page.locator('#start-form')).toBeVisible();
    await expect(page.locator('.back-links')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.classList.contains('is-embedded'))).toBe(false);
});
