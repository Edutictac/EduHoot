const { defineConfig, devices } = require('@playwright/test');

const DESKTOP_ONLY = [
    'auto-advance', 'create-export-matching', 'create-export-order', 'dev-fantasma', 'dev-index',
    'dev-poc-i18n', 'flashcards-exit', 'flashcards-order', 'flashcards-video', 'host-game-timer',
    'host-lobby', 'host-matching', 'host-options-view', 'kick-player', 'kick-unblock', 'language',
    'library-create', 'live-ghost-e2e', 'live-resume', 'live-status', 'multiplayer-order', 'music-blocks',
    'music-labels', 'music-none', 'order-e2e', 'order-host', 'order-poc', 'player-game-order-blind',
    'player-lobby', 'player-self-paced', 'player-self-paced-order', 'random-names', 'show-answers',
    'solo-ghost', 'solo-help', 'solo-library', 'solo-order', 'solo-poll', 'streak', 'video-learn-player'
].map(name => `**/${name}.spec.js`);

module.exports = defineConfig({
    testDir: './test/browser',
    fullyParallel: true,
    // En local, el 75 % dels nuclis (2 treballadors eren massa pocs: la suite completa tardava >20 min).
    workers: process.env.CI ? 4 : '75%',
    use: { baseURL: 'http://127.0.0.1:18090', serviceWorkers: 'block' },
    projects: [
        { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
        // `mobile` només repeteix els specs que depenen de la maquetació o del tamany de pantalla
        // (marges, desbordaments, botons que canvien en finestres xicotetes, tàctil, pàgines que
        // han de cabre). La resta prova lògica (idiomes, estat de la partida, importació,
        // exportació, partides reals d'extrem a extrem) i en `mobile` donaria el mateix
        // resultat que en `desktop`. Si un spec guanya proves de maquetació, lleve'l d'ací.
        { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: DESKTOP_ONLY }
    ],
    webServer: {
        command: 'python3 -m http.server 18090 --bind 127.0.0.1 --directory public',
        url: 'http://127.0.0.1:18090',
        reuseExistingServer: false,
        stderr: 'ignore'
    }
});
