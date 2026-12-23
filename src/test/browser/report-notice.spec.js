const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// Aviso al acabar la partida: cuántas horas se conserva el informe CSV y, con cuenta, que queda en «Partidas».
const FAKE_SOCKET_IO = `
(function(){
    window.__sockets = [];
    window.io = function(){
        var handlers = {};
        var socket = {
            on: function(name, fn){ (handlers[name] = handlers[name] || []).push(fn); return socket; },
            emit: function(){ return socket; },
            disconnect: function(){ return socket; },
            __trigger: function(name, data){ (handlers[name] || []).forEach(function(fn){ fn(data); }); }
        };
        window.__sockets.push(socket);
        return socket;
    };
    window.__serverEmit = function(name, data){ window.__sockets[0].__trigger(name, data); };
})();
`;

const OVER = { num1: 'Ana', num2: 'Pau', num3: '', num4: '', num5: '', showPodium: true };
const emit = (page, name, data) => page.evaluate(x => window.__serverEmit(x.name, x.data), { name, data });

test.beforeEach(async ({ page }) => {
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({ contentType: 'application/javascript', body: FAKE_SOCKET_IO }));
    await page.route('**/api/**', route => route.fulfill({ json: {} }));
});

test('directo, sin cuenta: avisa de que el informe se borra en 24 h', async ({ page }) => {
    await page.goto('/host/game/?id=test&pin=12345&lang=es');
    await expect(page.locator('#reportNotice')).toHaveCount(0);
    await emit(page, 'GameOver', { ...OVER, reportTtlHours: 24, reportSaved: false });
    await expect(page.locator('#reportNotice')).toHaveText('Descarga el informe ahora: se borra del servidor en 24 h.');
    await expect(page.locator('#downloadReportBtn')).toBeVisible();
});

test('directo, con cuenta: dice que queda en «Partidas» y usa las horas configuradas', async ({ page }) => {
    await page.goto('/host/game/?id=test&pin=12345&lang=es');
    await emit(page, 'GameOver', { ...OVER, reportTtlHours: 48, reportSaved: true, reportSavedDays: 90 });
    await expect(page.locator('#reportNotice')).toHaveText('El informe queda guardado 90 días en «Partidas». Aquí se borra en 48 h.');
});

test('directo: el aviso sale traducido y sin horas no se muestra', async ({ page }) => {
    await page.goto('/host/game/?id=test&pin=12345&lang=en');
    await emit(page, 'GameOver', { ...OVER, reportTtlHours: 24, reportSaved: false });
    await expect(page.locator('#reportNotice')).toHaveText('Download the report now: it is deleted from the server in 24 h.');
    await page.goto('/host/game/?id=test&pin=12345&lang=es');
    await emit(page, 'GameOver', OVER);
    await expect(page.locator('#reportNotice')).toHaveCount(0);
});

test('a su ritmo: el aviso sale al acabar, con y sin cuenta', async ({ page }) => {
    await page.goto('/host/self-paced/?id=h0&pin=12345&lang=es');
    await page.waitForLoadState('load');
    await emit(page, 'connect');
    await emit(page, 'gamePin', { pin: '12345', quizName: 'Capitales' });
    await expect(page.locator('#spReportNotice')).toHaveCount(0);
    await emit(page, 'GameOver', { ...OVER, hostPodium: true, reportTtlHours: 24, reportSaved: false });
    await expect(page.locator('#spReportNotice')).toHaveText('Descarga el informe ahora: se borra del servidor en 24 h.');
    await emit(page, 'GameOver', { ...OVER, hostPodium: true, reportTtlHours: 24, reportSaved: true, reportSavedDays: 90 });
    await expect(page.locator('#spReportNotice')).toHaveText('El informe queda guardado 90 días en «Partidas». Aquí se borra en 24 h.');
});

test('lobby: solo la partida sin cuenta avisa de la caducidad del informe', async ({ page }) => {
    await page.goto('/host/?lang=es');
    await page.waitForLoadState('load');
    await emit(page, 'connect');
    await expect(page.locator('#lobby-report-notice')).toHaveCount(0);
    await emit(page, 'showGamePin', { pin: '12345', quizName: 'Capitales', reportTtlHours: 24, reportSaved: false, reportSavedDays: 90 });
    await expect(page.locator('#lobby-report-notice')).toContainText('se borra del servidor 24 h después de terminar');
    await expect(page.locator('#lobby-report-notice')).toContainText('guardarlo 90 días en «Partidas»');
    await emit(page, 'showGamePin', { pin: '12345', quizName: 'Capitales', reportTtlHours: 24, reportSaved: true, reportSavedDays: 90 });
    await expect(page.locator('#lobby-report-notice')).toHaveCount(0);
});

test('lobby: en «Solo proyección» no sale el aviso de caducidad del informe', async ({ page }) => {
    await page.goto('/host/?lang=es');
    await page.waitForLoadState('load');
    await emit(page, 'connect');
    await emit(page, 'showGamePin', { pin: '12345', quizName: 'Capitales', reportTtlHours: 24, reportSaved: false, reportSavedDays: 90 });
    await expect(page.locator('#lobby-report-notice')).toBeVisible();
    await page.locator('#opt-mode').selectOption('projection');
    await expect(page.locator('#lobby-report-notice')).toHaveCount(0);
    await page.locator('#opt-mode').selectOption('live');
    await expect(page.locator('#lobby-report-notice')).toBeVisible();
});
