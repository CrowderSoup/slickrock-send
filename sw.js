const CACHE = 'slickrock-send-v29';
const LOCAL_ASSETS = [
  './',
  './index.html',
  './game.js',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './vendor/three/three.module.js',
  './vendor/three/addons/loaders/GLTFLoader.js',
  './vendor/three/addons/utils/BufferGeometryUtils.js',
  './vendor/three/addons/libs/meshopt_decoder.module.js',
  './assets/rider-bike.glb',
  './assets/patrol-drone.glb',
  './assets/rocks-pack.glb',
  './assets/tripo-juniper.glb',
  './assets/tripo-boulder.glb',
  './assets/tripo-yucca.glb',
  './assets/tripo-cactus.glb',
  './assets/textures/sky-env.webp',
  './assets/textures/slickrock-albedo.webp',
  './assets/textures/slickrock-normal.webp',
  './assets/textures/slickrock-roughness.webp',
  './assets/textures/cliff-albedo.webp',
  './assets/textures/cliff-normal.webp',
  './assets/textures/cliff-roughness.webp',
  './assets/textures/dust-puff.webp',
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(LOCAL_ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request, { ignoreSearch: true })
      || (e.request.mode === 'navigate' ? await cache.match('./index.html') : null);
    const net = fetch(e.request).then(r => {
      if (r && r.ok) cache.put(e.request, r.clone());
      return r;
    }).catch(() => hit);
    return hit || net;
  })());
});
