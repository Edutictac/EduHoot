const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// Socket.IO falso: el servidor de los specs solo sirve estáticos, así que se
// sustituye /socket.io/socket.io.js por un `io()` que guarda lo que emite la
// página (window.__emits) y deja que el test lance eventos del servidor
// (window.__serverEmit). No conecta solo: el test lanza 'connect' cuando la
// página ya ha cargado, como pasa con una conexión real.
const FAKE_SOCKET_IO = `
(function(){
    window.__emits = [];
    window.__sockets = [];
    window.io = function(){
        var handlers = {};
        var socket = {
            connected: false,
            on: function(name, fn){ (handlers[name] = handlers[name] || []).push(fn); return socket; },
            emit: function(name, data){ window.__emits.push({ name: name, data: JSON.parse(JSON.stringify(data === undefined ? null : data)) }); return socket; },
            disconnect: function(){ socket.connected = false; window.__disconnected = true; return socket; },
            __trigger: function(name, data){
                if(name === 'connect') socket.connected = true;
                (handlers[name] || []).forEach(function(fn){ fn(data); });
            }
        };
        window.__sockets.push(socket);
        return socket;
    };
    window.__serverEmit = function(name, data){
        window.__sockets[0].__trigger(name, data);
    };
})();
`;

async function mockBackend(page) {
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({
        contentType: 'application/javascript',
        body: FAKE_SOCKET_IO
    }));
    await page.route('**/api/**', route => route.fulfill({ json: {} }));
}

async function openLobby(page, query) {
    await mockBackend(page);
    await page.goto('/host/' + query);
    await page.waitForLoadState('load');
    await page.evaluate(() => window.__serverEmit('connect'));
}

function emitsNamed(page, name) {
    return page.evaluate(n => window.__emits.filter(e => e.name === n).map(e => e.data), name);
}

// Red de seguridad para el piloto de Vue (Subfase B): fija el comportamiento
// actual del lobby de /host/ para comprobar que sigue igual cuando host.js
// pase a ser una app de Vue. El spec no debe cambiar en esa conversión.
// Las opciones del lobby se muestran siempre en tarjetas por tema, sin selector de vista.
test('las opciones se muestran siempre en cuatro tarjetas, sin selector de vista', async ({ page }) => {
    await openLobby(page, '?id=q1&lang=es');
    await expect(page.locator('#opt-view')).toHaveCount(0);
    await expect(page.locator('.opt-cards > .opt-card')).toHaveCount(4);
    await expect(page.locator('.opt-cards .opt-card h3').nth(0)).toContainText('👀');
    await expect(page.locator('.opt-cards .opt-card h3').nth(0)).toContainText('Mostrar al alumnado');
    await expect(page.locator('.opt-cards .opt-card h3').nth(3)).toContainText('Ritmo');
    // «Modo de partida» está en la tarjeta «Ritmo».
    await expect(page.locator('.opt-card').nth(3).locator('#opt-mode')).toHaveCount(1);
    await expect(page.locator('#opt-rand-q')).toHaveCount(1);
    await expect(page.locator('#opt-ghost-live')).toHaveCount(1);
});

// «Inici del vídeo» només surt si el quiz té alguna pregunta amb vídeo.
test('lobby: «Inicio del vídeo» solo aparece si el quiz tiene alguna pregunta con vídeo', async ({ page }) => {
    await openLobby(page, '?id=q1&lang=es');
    await page.evaluate(() => window.__serverEmit('showGamePin', { pin: '12345', quizName: 'Sin vídeo', hasVideo: false }));
    await expect(page.locator('#opt-video-start')).toHaveCount(0);
    await page.evaluate(() => window.__serverEmit('showGamePin', { pin: '12345', quizName: 'Con vídeo', hasVideo: true }));
    await expect(page.locator('#opt-video-start')).toBeVisible();
});

test('modo fantasma: el icono 👻 sale junto al título de la sala solo cuando la opción está activada', async ({ page }) => {
    await openLobby(page, '?id=q1&lang=es');
    await expect(page.locator('#ghost-badge')).toHaveCount(0);
    await page.locator('#opt-ghost-live').check();
    await expect(page.locator('#ghost-badge')).toBeVisible();
    await expect(page.locator('#ghost-badge')).toHaveText('👻');
    await expect(page.locator('#ghost-badge')).toHaveAttribute('title', 'Modo fantasma');
    await page.locator('#opt-ghost-live').uncheck();
    await expect(page.locator('#ghost-badge')).toHaveCount(0);
});

test('Time Attack: el icono ⏱️ sale junto al título de la sala solo cuando la opción está activada', async ({ page }) => {
    await openLobby(page, '?id=q1&lang=es');
    await page.evaluate(() => window.__serverEmit('showGamePin', { pin: '12345' }));
    await expect(page.locator('#ta-badge')).toHaveCount(0);
    await page.locator('#opt-mode').selectOption('selfPaced');
    await page.locator('#opt-time-attack').check();
    await expect(page.locator('#ta-badge')).toBeVisible();
    await expect(page.locator('#ta-badge')).toHaveText('⏱️');
    await expect(page.locator('#ta-badge')).toHaveAttribute('title', 'Time Attack');
    await page.locator('#opt-time-attack').uncheck();
    await expect(page.locator('#ta-badge')).toHaveCount(0);
});

test('partida en directo: avisa de no cerrar la ventana; en «A su ritmo» no', async ({ page }) => {
    await openLobby(page, '?id=q1&lang=es');
    await page.evaluate(() => window.__serverEmit('showGamePin', { pin: '12345' }));
    await expect(page.locator('#live-keep-open')).toContainText('No cierres esta ventana');
    await page.locator('#opt-mode').selectOption('selfPaced');
    await expect(page.locator('#live-keep-open')).toHaveCount(0);
    await expect(page.locator('#selfpaced-can-close')).toContainText('Durante la partida verás en pantalla el progreso del alumnado. Puedes cerrar esta ventana y recuperar la partida');
    await page.locator('#opt-mode').selectOption('live');
    await expect(page.locator('#selfpaced-can-close')).toHaveCount(0);
});

test('«Reconexión del anfitrión» solo se ofrece en directo', async ({ page }) => {
    await openLobby(page, '?id=q1&lang=es');
    await page.evaluate(() => window.__serverEmit('showGamePin', { pin: '12345' }));
    await page.locator('#opt-advanced summary').click();
    await expect(page.locator('#opt-t-host')).toBeVisible();
    await page.locator('#opt-mode').selectOption('selfPaced');
    await expect(page.locator('#opt-t-host')).toHaveCount(0);
    await expect(page.locator('#opt-t-player')).toBeVisible();
});

test('las reglas de nombres se envían al servidor en cuanto el anfitrión las cambia en el lobby', async ({ page }) => {
    await openLobby(page, '?id=q1&lang=es');
    await page.evaluate(() => window.__serverEmit('showGamePin', { pin: '12345' }));
    await page.locator('#opt-advanced summary').click();
    await page.locator('#opt-restrict-symbols').check();
    await page.locator('#opt-restrict-numbers').check();
    await page.locator('#opt-restrict-symbols').uncheck();
    const sent = await page.evaluate(() => window.__emits.filter(e => e.name === 'setNameRules').map(e => e.data));
    expect(sent).toEqual([
        { restrictSymbols: true, restrictNumbers: false },
        { restrictSymbols: true, restrictNumbers: true },
        { restrictSymbols: false, restrictNumbers: true }
    ]);
});

// NT20: el grupo «Noms» (restricciones) solo es visible y activo si el alumnado escribe su nombre.
test('las restricciones de nombre solo se ven con nombres escritos y sin solo proyección', async ({ page }) => {
    await openLobby(page, '?id=q1&lang=es');
    await page.evaluate(() => window.__serverEmit('showGamePin', { pin: '12345' }));
    await page.locator('#opt-advanced summary').click();
    // Directo, nombres escritos: visible.
    await expect(page.locator('#adv-names-title')).toBeVisible();
    await page.locator('#opt-restrict-numbers').check();
    // Nombres aleatorios: oculto e inactivo (se envía «sin restricciones»).
    await page.locator('input[name="name-mode"][value="random"]').check();
    await expect(page.locator('#adv-names-title')).toHaveCount(0);
    const afterRandom = await page.evaluate(() => window.__emits.filter(e => e.name === 'setNameRules').map(e => e.data).pop());
    expect(afterRandom).toEqual({ restrictSymbols: false, restrictNumbers: false });
    // Vuelven los nombres escritos: reaparece y recupera lo marcado.
    await page.locator('input[name="name-mode"][value="typed"]').check();
    await expect(page.locator('#opt-restrict-numbers')).toBeChecked();
    const afterTyped = await page.evaluate(() => window.__emits.filter(e => e.name === 'setNameRules').map(e => e.data).pop());
    expect(afterTyped).toEqual({ restrictSymbols: false, restrictNumbers: true });
    // «Al seu ritme» con nombres escritos: visible.
    await page.locator('#opt-mode').selectOption('selfPaced');
    await expect(page.locator('#adv-names-title')).toBeVisible();
});
