// IMPORTANTE: cuando cambiemos JS/CSS y queramos evitar servir una versión antigua,
// incrementa esta versión para invalidar el precache.
const CACHE_NAME = 'eduh-pwa-v1.1.130';

// App shell: recursos críticos para que la app cargue incluso sin red.
// El resto de recursos se cachean en runtime con stale-while-revalidate.
// Nota: evitamos precachear multimedia (música/efectos) para no inflar la instalación.
const ASSETS = [
  '/',
  '/index.html',
  '/inicio/',
  '/inicio/index.html',
  '/join.html',
  '/multiplayer/',
  '/multiplayer/index.html',
  '/solo/',
  '/solo/index.html',
  '/player/',
  '/player/index.html',
  '/player/game/',
  '/player/game/index.html',
  '/player/self-paced/',
  '/player/self-paced/index.html',
  '/host/',
  '/host/index.html',
  '/host/game/',
  '/host/game/index.html',
  '/host/self-paced/',
  '/host/self-paced/index.html',
  '/create/',
  '/create/index.html',
  '/create/quiz/',
  '/create/quiz/index.html',
  '/create/quiz-creator/',
  '/create/quiz-creator/index.html',
  '/admin-stats.html',
  '/admin-logs.html',

  '/css/index.css',
  '/css/dropdowns.css',
  '/css/iaGenerator.css',
  '/css/quizView.css',
  '/css/countdown.css',
  '/css/answers.css',
  '/css/matching.css',
  '/css/order.css',
  '/css/landing.css',
  '/css/solo.css',
  '/css/multiplayer.css',
  '/css/catalogPrefs.css',
  '/css/dialog.css',
  '/css/sharingChoice.css',
  '/css/music-player.css',
  '/css/host.css',
  '/css/endCelebration.css',
  '/css/hostJoinHeader.css',
  '/css/lobby.css',
  '/css/playerGameView.css',
  '/css/playerSelfPaced.css',
  '/css/hostSelfPaced.css',
  '/css/hostGameView.css',
  '/css/create.css',
  '/css/quizCreator.css',
  '/css/admin.css',
  '/css/edutictac-footer.css',
  '/css/edutictac-shared.css',

  '/js/languages.js',
  '/js/edutictac-chip.js',
  '/js/i18n-player.js',
  '/js/i18n-host.js',
  '/js/nameRules.js',
  '/js/searchText.js',
  '/js/admin-shortcut.js',
  '/js/join.js',
  '/js/solo.js',
  '/js/multiplayer.js',
  '/js/music-player.js',
  '/js/matchingBoard.js',
  '/js/orderBoard.js',
  '/js/playerCommon.js',
  '/js/playerGame.js',
  '/js/playerSelfPaced.js',
  '/js/homeworkTransport.js',
  '/js/homeworkManage.js',
  '/css/homeworkManage.css',
  '/css/listPages.css',
  '/css/answersExplorer.css',
  '/css/pager.css',
  '/css/brand-unify.css',
  '/homework/',
  '/homework/index.html',
  '/homework/redirect.js',
  '/js/hostSelfPaced.js',
  '/js/host.js',
  '/js/libs/qrcode.js',
  '/js/hostJoinHeader.js',
  '/js/chip-align.js',
  '/js/listPageCommon.js',
  '/js/answersExplorer.js',
  '/js/catalogPager.js',
  '/js/catalogPrefs.js',
  '/js/dialog.js',
  '/js/sharingChoice.js',
  '/js/tfLabels.js',
  '/js/endCelebration.js',
  '/js/promo.js',
  '/js/promo-share.js',
  '/js/home-pref.js',
  '/css/promo.css',
  '/css/lang-more.css',
  '/css/inicio.css',
  '/js/env-badge.js',
  '/js/solo-early.js',
  '/js/pwa-install.js',
  '/js/libs/jqueryLibrary.js',
  '/js/libs/deparam.js',
  '/js/libs/vue.global.prod.js',
  '/js/i18n-solo.js',
  '/js/solo-storage.js',
  '/js/solo-ghost.js',
  '/js/solo-questions.js',
  '/js/solo-library.js',
  '/js/solo-music.js',
  '/js/solo-game.js',
  '/js/tts.js',
  '/js/solo-flashcards.js',
  '/js/solo-flashcards-view.js',
  '/js/viewport-fit.js',
  '/js/solo-ranking.js',
  '/js/i18n-create.js',
  '/js/create-admin.js',
  '/js/create-export.js',
  '/js/create-paper.js',
  '/js/scorm-pack.js',
  '/js/create-ia.js',
  '/js/create-auth.js',
  '/js/create-quiz-actions.js',
  '/js/create-library.js',
  '/js/hostGame.js',
  '/js/party-effects.js',
  '/js/create.js',
  '/js/quizCreator.js',
  '/js/quizView.js',
  '/js/lobby.js',
  '/js/admin-stats.js',
  '/js/admin-logs.js',
  '/js/session-bridge.js',
  '/js/landing-session.js',

  '/manifest.webmanifest',
  '/icons/logo.svg',
  '/icons/pdf.jpeg',
  '/js/app-version.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.allSettled(
        ASSETS.map(async (url) => {
          try {
            const response = await fetch(url, { cache: 'reload' });
            if (response && response.ok) {
              await cache.put(url, response.clone());
            }
          } catch (_) {
            // Si un asset falla, no bloqueamos la instalación del SW.
          }
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.map((key) => {
      if (key !== CACHE_NAME) return caches.delete(key);
      return null;
    }))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/') || url.pathname.includes('/socket.io')) return;

  // No interferir con recursos cross-origin
  if (url.origin !== self.location.origin) return;

  const accept = request.headers.get('accept') || '';
  const isHtml = request.mode === 'navigate' || accept.includes('text/html');

  // JS/CSS: network-first para que los cambios se vean al recargar (sin tener que
  // esperar a la revalidación en segundo plano).
  if (url.pathname.startsWith('/js/') || url.pathname.startsWith('/css/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const response = await fetch(request, { cache: 'no-store' });
          if (response && response.ok) {
            await cache.put(request, response.clone());
          }
          return response;
        } catch (err) {
          const cached = await caches.match(request);
          return cached;
        }
      })()
    );
    return;
  }

  // HTML: network-first para que los cambios se vean al recargar.
  if (isHtml) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const response = await fetch(request, { cache: 'no-store' });
          if (response && response.ok) {
            await cache.put(request, response.clone());
          }
          return response;
        } catch (err) {
          const cached = await caches.match(request);
          return cached || caches.match('/');
        }
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await caches.match(request);

      const fetchPromise = fetch(request).then(async (response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          await cache.put(request, response.clone());
        }
        return response;
      });

      // stale-while-revalidate: devuelve caché si existe, pero actualiza en background.
      if (cached) {
        event.waitUntil(fetchPromise.catch(() => null));
        return cached;
      }

      try {
        return await fetchPromise;
      } catch (err) {
        return cached;
      }
    })()
  );
});
