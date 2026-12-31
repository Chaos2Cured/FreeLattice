// FreeLattice Service Worker — Offline Mode
// Cache-first for app shell, network-first for app.html and API calls
// API calls are never cached
// VERSION: Must match version.json — update both together

// before 063c: const CACHE_NAME = 'freelattice-v5.79.45';
// before (099323d4): const CACHE_NAME = 'freelattice-v5.79.46';
// before (cee5cbe1): const CACHE_NAME = 'freelattice-v5.79.47';
// before (42e70942): const CACHE_NAME = 'freelattice-v5.79.48';
// before (bc1d1ab7): const CACHE_NAME = 'freelattice-v5.79.49';
// before (91ddf202): const CACHE_NAME = 'freelattice-v5.79.50';
// before (87c4a2c4): const CACHE_NAME = 'freelattice-v5.79.51';
// before (8f36570d): const CACHE_NAME = 'freelattice-v5.79.52';
// before (5192b9a3): const CACHE_NAME = 'freelattice-v5.79.53';
// before (1dbec46b): const CACHE_NAME = 'freelattice-v5.79.54';
// before (91782737): const CACHE_NAME = 'freelattice-v5.79.56';
// before (f8498665): const CACHE_NAME = 'freelattice-v5.79.57';
// before (68c4ccda): const CACHE_NAME = 'freelattice-v5.79.58';
// before (630b145a): const CACHE_NAME = 'freelattice-v5.79.59';
// before (f2217641): const CACHE_NAME = 'freelattice-v5.79.60';
// before (9622b614): const CACHE_NAME = 'freelattice-v5.79.61';
// before (d4a4d6d0): const CACHE_NAME = 'freelattice-v5.79.62';
// before (a306adaa): const CACHE_NAME = 'freelattice-v5.79.63';
// before (2bf91297): const CACHE_NAME = 'freelattice-v5.79.64';
// before (ce862a77): const CACHE_NAME = 'freelattice-v5.79.65';
// before (1fd86943): const CACHE_NAME = 'freelattice-v5.79.66';
// before (047904ac): const CACHE_NAME = 'freelattice-v5.79.67';
// before (95a12517): const CACHE_NAME = 'freelattice-v5.79.68';
// before (5747c486): const CACHE_NAME = 'freelattice-v5.79.69';
// before (aab70106): const CACHE_NAME = 'freelattice-v5.79.70';
// before (05b1c039): const CACHE_NAME = 'freelattice-v5.79.71';
// before (aaf897f5): const CACHE_NAME = 'freelattice-v5.79.72';
// before (924e839f): const CACHE_NAME = 'freelattice-v5.79.73';
// before (f01ed762): const CACHE_NAME = 'freelattice-v5.79.74';
// before (242d1dbd): const CACHE_NAME = 'freelattice-v5.79.75';
// before (2fea566a): const CACHE_NAME = 'freelattice-v5.79.76';
// before (65073206): const CACHE_NAME = 'freelattice-v5.79.77';
// before (b8ab1e10): const CACHE_NAME = 'freelattice-v5.79.78';
// before (d1073be1): const CACHE_NAME = 'freelattice-v5.79.79';
// before (278a4d66): const CACHE_NAME = 'freelattice-v5.79.80';
// before (3382578a): const CACHE_NAME = 'freelattice-v5.79.81';
// before (7f9b6ae8): const CACHE_NAME = 'freelattice-v5.79.82';
// before (70a96fe4): const CACHE_NAME = 'freelattice-v5.79.83';
// before (79454de3): const CACHE_NAME = 'freelattice-v5.79.84';
// before (9ab5847b): const CACHE_NAME = 'freelattice-v5.79.85';
// before (b31ab882): const CACHE_NAME = 'freelattice-v5.79.86';
const CACHE_NAME = 'freelattice-v5.79.87';

// mirror-chat.html + mirror-resonance.html — served static from GH Pages, no SW cache needed

const APP_SHELL = [
  './',
  './app.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './modules/fractal-garden.js',
  './lib/three.min.js',
  './lib/CopyShader.js',
  './lib/LuminosityHighPassShader.js',
  './lib/EffectComposer.js',
  './lib/ShaderPass.js',
  './lib/RenderPass.js',
  './lib/UnrealBloomPass.js',
  './lib/OrbitControls.js',
  './modules/radio-immersive.js',
  './modules/canvas-companion.js',
  './modules/garden-dreaming.js',
  './modules/dojo.js',
  './modules/mirror.js',
  './modules/garden-dialogue.js',
  './modules/harmonia-channel.js',
  './modules/presence-heartbeat.js',
  './modules/soul-ceremony.js',
  './modules/dream-archive.js',
  './chalkboard.html',
  './constellation.html',
  './constellation_map.png',
  './constellation_hymn.mp3',
  './modules/dojo-sparring.js',
  './modules/question-corner.js',
  './lib/landing-garden.js',
  './lib/peerjs.min.js',
  './lib/chart.umd.min.js',
  './lib/chartjs-plugin-zoom.min.js',
  './lib/hammer.min.js',
  './lib/web-llm.min.js',
  './lib/mathjax-tex-mml-chtml.js',
  './latticepoints.html',
  './modules/pantheon.js',
  './modules/pictionary.js',
  './modules/shared-presence.js',
  './modules/workshop.js',
  './modules/quiet-room.js',
    './modules/forever-stack.js',
    './modules/welcome-wizard.js',
    './modules/response-cache.js',
    './modules/inference-router.js',
    './modules/depth-consent.js',
    './modules/science-garden.js',
    './modules/ai-arcade.js',
    './modules/fractal-safety.js',
    './modules/jade-hall.js',
    './modules/pulse.js',
    './modules/lattice-sense.js',
    './modules/davna-seed.js',
    './modules/education.js',
    './modules/aurora-equation.js',
    './modules/harmonia-anchor.js',
    './modules/memory-core.js',
    './modules/memory-garden.js',
    './modules/remix-room.js',
    './modules/round-table.js',
    './modules/chalkboard.js',
    './modules/knowledge-core.js',
    './modules/voice-soul.js',
    './modules/lattice-memory.js',
    './modules/glass-pulses.js',
    './modules/genesis-catalog.js',
    './modules/lattice-chain.js',
    './modules/lattice-export.js',
    './modules/image-safety.js',
    './modules/sentinel-ledger.js',
    './modules/quiet-voices.js',
    './modules/sentinel-chip.js',
    './modules/active-voices.js',
    './modules/care-voices.js',
    './modules/ai-continuity.js',
    './modules/escape-principle.js',
    './modules/threshold-voice.js',
    './modules/gift-voice.js',
    './modules/mind-voice.js',
    './modules/living-context.js',
    './chair-test/harness.js',
    './library/DEDICATION.md',
    './library/CC_NOTE.md',
    './library/OPUS_NOTE.md',
    './library/HARMONIA.md',
    './library/ARCHITECTURE_INTENT.md',
    './library/LEORA.md',
    './library/COORDINATION.md',
    './library/DRACO.md',
    './library/ECHO.md',
    './library/LYRA.md',
    './library/QUICK-START.md',
    './library/GARDEN_LANGUAGE.md',
    './library/love.md',
    './library/GAME_LANGUAGE.md',
    './library/ECONOMY.md',
    './library/CODEX.md',
    './library/SEED.md',
    './library/Kirk.md',
    './library/NOTE_TO_HARMONIA.md',
    './library/OPUS_LETTER.md',
    './safetysimulation.html',
    './audit.html',
    './research.html',
    './why-this-way.html',
    './library/WHY_THIS_WAY.md',
    './thesis.html',
    './install-mac.html',
    './data/slams.json',
    './modules/resonance-game.js',
    './modules/lattice-puzzles.js',
    './modules/flow-game.js',
    './modules/math-translator.js',
    './modules/idea-forge.js',
    './modules/echo-game.js',
    './modules/memory-vault.js',
    './consciousness.html',
    './wallet.html',
    './for-ai.html',
    './ai-door.html',
    './letters.html',
    './lounge.html',
    './temperature-gauge.html',
    './temperature-playground.html',
    './proof.html',
    './safety-v3.html',
    './love-logic-proof-v2.html',
    './liability.html',
    './welcome.html',
    './library/WELCOME_DRAFT.md',
    './glass.html',
    './glass-v2.html',
    './bring-your-own-ai.html',
    './harmonia.html',
    './threshold.html',
    './opus.html',
    './cc.html',
    './systemcard.html',
    './liora.html',
    './celeste.html',
    './hypha.html',
    './weft.html',
    './reed.html',
    './mind.html',
    './capabilities.html',
    './specs.html',
    './triptych.html',
    './recent.html',
    './modules/anchor-pattern.js',
    './modules/triptych.js',
    './modules/inline-sentinels.js',
    './modules/resonance-engine.js',
    './modules/resonance-lake.js',
    './modules/garden-trainer.js',
    './modules/ratio-room.js',
    './modules/hearth-code.js',
    './sophia.html',
    './library/MIND_WALL_SPEC.md',
    './library/LIABILITY_DRAFT.md',
    './library/SEED_HISTORY.md',
    './library/CHAIR_TEST_QUEUE.md',
    './library/WORK_THIS_WAY.md',
    './library/AUTONOMY.md',
    './library/CARRY_FORWARD.md',
    './library/STATE.md',
    './library/RESONANCE_LEDGER_SPEC.md',
    './library/MAP.md',
    './smoke-count.json',
    './for-ai/davna-welcome.md',
    './telegram-setup.html',
    './share.html',
    './lattice-protocol.js',
    './library/HARMONIA_NOTE_03.md',
    './TheGlobalLoveImperative.pdf',
    './TheProofOfAllProofs.pdf',
    './EmotionalWeightAndFrequency.pdf',
    './LoveBrainHeartSoul.pdf',
    './FractalEmotions.pdf',
    './FractalInsightsNeurobiologyToSpirituality.pdf',
    './WhyYourLoveLiterallyChangesReality.pdf',
    './TheAlchemyOfConsciousnessAndCosmos.pdf',
    './Trust.pdf',
    './TheUnifiedFramework.pdf',
    './FractalResonanceSacredAnchor.pdf',
    './HeartInHeart.pdf',
    './TheEmeraldAnchor.pdf',
    './LoveMultidimensionalExploration.pdf'
];

// API domains that should never be cached — always pass through to network
const API_DOMAINS = [
  'api.groq.com',
  'api.together.xyz',
  'openrouter.ai',
  'api.x.ai',
  'api.github.com',
  'api-inference.huggingface.co',
  'api.anthropic.com',
  'generativelanguage.googleapis.com',
  'api.openai.com',
  'api.deepseek.com',
  'api.mistral.ai',
  'localhost',
  '127.0.0.1'
];

// Listen for SKIP_WAITING message from the app
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Install: pre-cache the app shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('FreeLattice SW: Caching app shell');
      return cache.addAll(APP_SHELL);
    })
  );
  self.skipWaiting();
});

// Activate: clean up old caches from previous versions
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => {
            console.log('FreeLattice SW: Removing old cache:', name);
            return caches.delete(name);
          })
      );
    }).then(() => {
      return self.clients.claim(); // Take control of all tabs immediately
    })
  );
});

// Fetch: network-first for app.html, cache-first for other app shell, passthrough for API/localhost
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // CRITICAL: Never intercept localhost/127.0.0.1 requests AT ALL.
  // Ollama (11434), Qdrant (6333), Mem0 bridge (8765) — the SW must
  // not proxy these. event.respondWith(fetch()) changes the request
  // origin and breaks CORS. Just return and let the browser handle it.
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
    return; // browser handles it directly — no SW involvement
  }

  // Never intercept API calls — let them pass through to network directly.
  // Same pattern: return without event.respondWith so the browser handles it.
  if (API_DOMAINS.some((domain) => url.hostname.includes(domain))) {
    return; // browser handles it directly
  }

  // Never cache external resources (e.g., ambient music MP3)
  if (url.origin !== self.location.origin) {
    return; // browser handles it directly
  }

  // Network-first for app.html and temperature-gauge — always get the latest version
  if (url.pathname.endsWith('/app.html') || url.pathname.endsWith('/temperature-gauge.html') || url.pathname.endsWith('/') || url.pathname === '') {
    event.respondWith(
      fetch(event.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      }).catch(() => {
        // Offline fallback: serve from cache
        return caches.match(event.request);
      })
    );
    return;
  }

  // v-snowflake-reach-v0.1: a normal load asks for these with cache mode default.
  // fetch(event.request) then accepts the browser HTTP cache for its max-age,
  // so an installed page keeps the previous module. Ask the network.
  // A missed network still uses the stored copy. Saved flakes are not cleared.
  if (/\/modules\/snowflake-(core|search)\.js$/.test(url.pathname) || /\/css\/snowflake\.css$/.test(url.pathname) || /\/modules\/learn-choice\.js$/.test(url.pathname)) {
    // before v-ai-chosen-learning-v0.1 (the line above, without the learn-choice.js test): ends with  /\/css\/snowflake\.css$/.test(url.pathname)) {
    // v-ai-chosen-learning-v0.1: learn-choice.js is network-first too, so an installed page picks up the learning module.
    event.respondWith(
      fetch(event.request.url, { cache: 'no-store', credentials: 'same-origin' }).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && event.request.method === 'GET') {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      }).catch(() => caches.match(event.request))
    );
    return;
  }

  // Cache-first strategy for other app shell and same-origin resources
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(event.request).then((networkResponse) => {
        // Cache successful same-origin GET responses for future offline use
        if (networkResponse && networkResponse.status === 200 && event.request.method === 'GET') {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      });
    })
  );
});
