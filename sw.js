const CACHE_NAME = 'avatar-water-v1.1.0';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/theme-elements.css',
  './css/reader-bedtime.css',
  './css/main.css',
  './data/lexicon-160.json',
  './data/voice-lines-40.json',
  './js/app.js',
  './js/core/storage.js',
  './js/core/recorder-db.js',
  './js/core/sm2-engine.js',
  './js/core/audio-engine.js',
  './js/core/eye-care.js',
  './js/engines/renderer-canvas.js',
  './js/engines/hunt-engine.js',
  './js/engines/duel-engine.js',
  './js/engines/runner-engine.js',
  './js/engines/puzzle-engine.js',
  './js/engines/breath-engine.js',
  './js/engines/voice-studio.js',
  './js/ui/world-map.js',
  './js/ui/storybook-reader.js',
  './js/ui/teahouse-ui.js',
  './js/ui/honor-hall.js',
  './js/ui/parent-console.js',
  './assets/bg/bg-air.png',
  './assets/bg/bg-coast.png',
  './assets/bg/bg-earth.png',
  './assets/bg/bg-mountain.png',
  './assets/bg/bg-spirit.png',
  './assets/bg/bg-teahouse.png',
  './assets/emotes/anger.png',
  './assets/emotes/drops.png',
  './assets/emotes/exclamation.png',
  './assets/emotes/heart.png',
  './assets/emotes/question.png',
  './assets/emotes/star.png',
  './assets/props/air-feather.png',
  './assets/props/ancient-coin.png',
  './assets/props/earth-stone.png',
  './assets/props/fire-scale.png',
  './assets/props/ice-block.png',
  './assets/props/ice-crystal.png',
  './assets/props/ink-burst.png',
  './assets/props/ink-lotus.png',
  './assets/props/shell-gem.png',
  './assets/props/taichi-orb.png',
  './assets/props/tide-orb.png',
  './assets/props/water-lotus.png',
  './assets/sfx/air.ogg',
  './assets/sfx/click.ogg',
  './assets/sfx/earth.ogg',
  './assets/sfx/fire.ogg',
  './assets/sfx/gentle_hint.ogg',
  './assets/sfx/page_flip.ogg',
  './assets/sfx/success.ogg',
  './assets/sfx/water.ogg',
  './assets/sprites/enemy-dragon.webp',
  './assets/sprites/enemy-earth.webp',
  './assets/sprites/enemy-fire.webp',
  './assets/sprites/enemy-ronin.webp',
  './assets/sprites/enemy-shadow.webp',
  './assets/sprites/enemy-soldier.webp',
  './assets/sprites/enemy-wind.webp',
  './assets/sprites/hero-aang.webp',
  './assets/sprites/hero-katara.webp',
  './assets/sprites/hero-suki.webp'
];

for (let i = 1; i <= 20; i++) {
  CORE_ASSETS.push(`./data/episodes/ep${String(i).padStart(2, '0')}.json`);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((resp) => {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return resp;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});
