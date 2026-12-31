/* ==========================================================================
   VozCalma — Service Worker (Cache-First + Atualização Segura)
   URL: https://doitsolucoes.github.io/vozcalma/
   Autor: Do I.T - Soluções em Software
   ========================================================================== */

const CACHE_VERSION = 'v1.0.2';
const CACHE_NAME = `vozcalma-cache-${CACHE_VERSION}`;

// Escopo do GitHub Pages (/vozcalma/)
const BASE_PATH = '/vozcalma/';

// Arquivos essenciais do App Shell para funcionamento 100% offline
const PRECACHE_ASSETS = [
  `${BASE_PATH}`,
  `${BASE_PATH}index.html`,
  `${BASE_PATH}style.css`,
  `${BASE_PATH}script.js`,
  `${BASE_PATH}manifest.json`,
  `${BASE_PATH}icons/icon.svg`
  
];

/* ==========================================================================
   1. INSTALL — Pré-cache resiliente (não quebra se um ícone faltar ainda)
   ========================================================================== */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Usa Promise.allSettled para garantir que o SW instale mesmo se
      // algum ativo opcional (como ícones) ainda não tiver sido subido.
      await Promise.allSettled(
        PRECACHE_ASSETS.map(async (url) => {
          try {
            const response = await fetch(url, { cache: 'reload' });
            if (response.ok) {
              await cache.put(url, response);
            }
          } catch {
            // Ignora falha individual para não impedir a instalação offline
          }
        })
      );
    }).then(() => self.skipWaiting())
  );
});

/* ==========================================================================
   2. ACTIVATE — Limpeza segura de caches antigos
   ========================================================================== */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('vozcalma-cache-') && key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

/* ==========================================================================
   3. FETCH — Estratégia Cache-First com atualização em segundo plano
   ========================================================================== */
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Ignora requisições que não sejam GET ou de outros domínios/protocolos
  if (request.method !== 'GET') return;
  if (!request.url.startsWith(self.location.origin)) return;

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      // Busca em rede em segundo plano para manter o cache atualizado
      const networkFetch = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => {
          // Se estiver offline e for uma navegação de página, devolve index.html
          if (request.mode === 'navigate') {
            return caches.match(`${BASE_PATH}index.html`);
          }
          return undefined;
        });

      // Cache-First: responde imediatamente do cache se existir; senão aguarda rede
      return cachedResponse || networkFetch;
    })
  );
});

/* ==========================================================================
   4. MESSAGE — Permite ativar nova versão manualmente se desejado
   ========================================================================== */
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
