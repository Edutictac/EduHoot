const { test, expect } = require('@playwright/test');

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    test.use({ launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } });
}

// Partida en directe: què veu, sent (lector de pantalla) i pot fer amb el teclat qui torna després d'un tall.
// Socket.IO fals, com en player-game.spec.js; la part del servidor és en test/integration/liveReconnect.test.js.
const FAKE_SOCKET_IO = `
(function(){
    window.__emits = [];
    window.__sockets = [];
    window.io = function(){
        var handlers = {};
        var socket = {
            id: 'p1',
            connected: false,
            on: function(name, fn){ (handlers[name] = handlers[name] || []).push(fn); return socket; },
            emit: function(name, data){ window.__emits.push({ name: name, data: JSON.parse(JSON.stringify(data === undefined ? null : data)) }); return socket; },
            connect: function(){ socket.connected = true; return socket; },
            disconnect: function(){ socket.connected = false; return socket; },
            __trigger: function(name, args){
                if(name === 'connect') socket.connected = true;
                if(name === 'disconnect') socket.connected = false;
                (handlers[name] || []).forEach(function(fn){ fn.apply(null, args || []); });
            }
        };
        window.__sockets.push(socket);
        return socket;
    };
    // Admite varios argumentos (p. ej. questionOver(playerData, payload)).
    window.__serverEmit = function(name, args){
        window.__sockets[0].__trigger(name, args);
    };
})();
`;


async function open(page, url) {
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/socket.io/socket.io.js', route => route.fulfill({ contentType: 'application/javascript', body: FAKE_SOCKET_IO }));
    await page.route('**/api/**', route => route.fulfill({ json: {} }));
    await page.goto(url);
    await page.waitForLoadState('load');
    await page.evaluate(() => window.__serverEmit('connect'));
}

const openPlayer = (page, lang = 'va') => open(page, '/player/game/?pin=12345&name=Ana&icon=gat&lang=' + lang);
const openHost = (page, lang = 'va') => open(page, '/host/game/?id=h1&pin=12345&lang=' + lang);
const serverEmit = (page, name, ...args) => page.evaluate(x => window.__serverEmit(x.name, x.args), { name, args });
const emitted = (page, name) => page.evaluate(n => window.__emits.filter(e => e.name === n).length, name);

const QUESTION = { question: 'Capital de França?', answers: ['París', 'Londres', 'Roma', 'Berlín'], type: 'quiz', time: 15 };
const HOST_QUESTION = { q1: 'Capital de França?', a1: 'París', a2: 'Londres', a3: 'Roma', a4: 'Berlín', correct: 1, type: 'quiz', time: 15, playersInGame: 2, questionNumber: 1, totalQuestions: 3 };
const PLAYERS = [{ playerId: 'p1', name: 'Ana', gameData: { score: 900, answer: 1 } }, { playerId: 'p2', name: 'Pau', gameData: { score: 0, answer: 2 } }];

test('alumnat: en recarregar després de respondre, torna a l\'espera i no als botons', async ({ page }) => {
    await openPlayer(page);
    await serverEmit(page, 'playerQuestion', { ...QUESTION, answered: true });
    await expect(page.locator('#answer1')).toBeHidden();
    await expect(page.locator('#message')).toContainText('Resposta enviada');
    await expect(page.locator('#playerAnswerStatus')).toHaveText('Resposta enviada');
});

test('alumnat: l\'avís «esperant el professorat» ix traduït i després torna el missatge d\'abans', async ({ page }) => {
    await openPlayer(page);
    await serverEmit(page, 'playerQuestion', QUESTION);
    await page.locator('#answer1').click();
    await serverEmit(page, 'answerResult', { outcome: 'correct', streak: 1 });
    await serverEmit(page, 'questionOver', PLAYERS, { type: 'quiz', correctAnswers: [1] });
    await expect(page.locator('#message')).toHaveText('Correcte!');
    await serverEmit(page, 'hostReconnecting');
    await expect(page.locator('#message')).toHaveText('Esperant que torne el professorat...');
    await serverEmit(page, 'hostReconnected');
    await expect(page.locator('#message')).toHaveText('Correcte!');
    await expect(page.locator('#message')).toHaveClass(/message--correct/);
});

test('alumnat: una resposta en pausa ho diu, i una de repetida no torna a obrir els botons', async ({ page }) => {
    await openPlayer(page);
    await serverEmit(page, 'playerQuestion', QUESTION);
    await page.locator('#answer1').click();
    await serverEmit(page, 'answerRejected', { reason: 'paused' });
    await expect(page.locator('#message')).toHaveText('La partida està en pausa. Respon quan es reprenga.');
    await expect(page.locator('#answer1')).toBeVisible();
    await page.locator('#answer1').click();
    await serverEmit(page, 'answerRejected', { reason: 'already-answered' });
    await expect(page.locator('#answer1')).toBeHidden();
});

test('alumnat: el temps de qui torna és el que queda, també per damunt de 120 s i per davall de 5', async ({ page }) => {
    await openPlayer(page);
    await serverEmit(page, 'playerQuestion', { ...QUESTION, time: 180 });
    await expect(page.locator('#playerTimerText')).toHaveText(/^1(80|79)s$/);
    await serverEmit(page, 'playerQuestion', { ...QUESTION, time: 2 });
    await expect(page.locator('#playerTimerText')).toHaveText(/^[12]s$/);
});

test('alumnat: el lector de pantalla rep la pregunta, l\'enviament i el resultat', async ({ page }) => {
    await openPlayer(page);
    const status = page.locator('#liveStatus');
    await expect(status).toHaveAttribute('role', 'status');
    await serverEmit(page, 'playerQuestion', { ...QUESTION, question: '<b>Capital</b> de França?' });
    await expect(status).toHaveText('Capital de França?');
    await page.locator('#answer2').click();
    await expect(status).toContainText('Resposta enviada');
    await serverEmit(page, 'answerResult', { outcome: 'incorrect' });
    await serverEmit(page, 'questionOver', PLAYERS, { type: 'quiz', correctAnswers: [1] });
    await expect(status).toContainText('París');
});

test('alumnat: en resposta múltiple, l\'opció marcada s\'anuncia com a premuda', async ({ page }) => {
    await openPlayer(page);
    await serverEmit(page, 'playerQuestion', { ...QUESTION, type: 'multiple' });
    await expect(page.locator('#answer1')).toHaveAttribute('aria-pressed', 'false');
    await page.locator('#answer1').focus();
    await page.keyboard.press('Space');
    await expect(page.locator('#answer1')).toHaveAttribute('aria-pressed', 'true');
    await serverEmit(page, 'playerQuestion', QUESTION);
    await expect(page.locator('#answer1')).not.toHaveAttribute('aria-pressed', /.*/);
});

test('alumnat: el Top 10 és un diàleg que rep el focus i es tanca amb Escape', async ({ page }) => {
    await openPlayer(page);
    await serverEmit(page, 'playerQuestion', QUESTION);
    await serverEmit(page, 'questionOver', PLAYERS, { type: 'quiz', correctAnswers: [1] });
    await expect(page.getByRole('dialog', { name: 'Top 10' })).toBeVisible({ timeout: 5000 });
    await expect(page.locator('#playerRankingClose')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('#playerRankingModal')).toBeHidden();
});

test('amfitrió: l\'avís de reconnexió està traduït', async ({ page }) => {
    await openHost(page);
    await serverEmit(page, 'disconnect');
    await expect(page.locator('#playersAnswered')).toHaveText('Reconnectant amb la partida...');
});

test('amfitrió: els resultats reben el focus i Enter sobre «pausar» no passa de pregunta', async ({ page }) => {
    await openHost(page);
    await serverEmit(page, 'gameQuestions', HOST_QUESTION);
    await serverEmit(page, 'questionOver', PLAYERS, { type: 'quiz', correctAnswers: [1] });
    await serverEmit(page, 'autoAdvanceState', { seconds: 10, active: true, remainingMs: 10000 });
    await expect(page.getByRole('dialog', { name: 'Resultats' })).toBeVisible();
    await expect(page.locator('#rankingNextBtn')).toBeFocused();
    await page.locator('#autoPauseBtn').focus();
    await page.keyboard.press('Enter');
    expect(await emitted(page, 'autoAdvancePause')).toBe(1);
    await expect(page.locator('#resultsStepChart')).toBeVisible();
    await page.locator('#rankingNextBtn').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#resultsStepRanking')).toBeVisible();
    await page.keyboard.press('Enter');
    expect(await emitted(page, 'nextQuestion')).toBe(1);
});

test('amfitrió: el Top 10 obert a mà es tanca amb el teclat', async ({ page }) => {
    await openHost(page);
    await serverEmit(page, 'gameQuestions', HOST_QUESTION);
    await page.locator('#showRanking').click();
    const close = page.getByRole('button', { name: 'Tancar' });
    await expect(close).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#rankingModal')).toBeHidden();
});
