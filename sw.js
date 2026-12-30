/* Service worker: guarda la aplicación en caché para que abra y funcione sin
   internet (PWA). Las peticiones a Supabase no pasan por aquí: la app las hace
   directamente y su sincronización offline vive en js/sync.js. */
const VERSION = '2.0.1';
const CACHE = 'serafin-cedeno-v' + VERSION;
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/styles.css?v=' + VERSION,
  'js/config.js?v=' + VERSION,
  'js/cloud.js?v=' + VERSION,
  'js/sync.js?v=' + VERSION,
  'js/xlsx.js?v=' + VERSION,
  'js/store.js?v=' + VERSION,
  'js/core.js?v=' + VERSION,
  'js/cbit.js?v=' + VERSION,
  'js/cbit-demo.js?v=' + VERSION,
  'js/exports.js?v=' + VERSION,
  'js/ui.js?v=' + VERSION,
  'js/forms.js?v=' + VERSION,
  'js/cloud-ui.js?v=' + VERSION,
  'js/views.js?v=' + VERSION,
  'js/report-view.js?v=' + VERSION,
  'js/app.js?v=' + VERSION,
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf('serafin-cedeno-v') === 0 && k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  /* Navegación: primero red (para recibir versiones nuevas) y si no hay
     conexión, la copia en caché. */
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        const copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put('index.html', copy); });
        return res;
      }).catch(function () {
        return caches.match('index.html').then(function (cached) {
          return cached || caches.match('./');
        });
      })
    );
    return;
  }

  /* Recursos estáticos: caché primero, luego red (y se guarda para la próxima). */
  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (res) {
        if (res && res.ok && (res.type === 'basic' || res.type === 'default')) {
          const copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      });
    })
  );
});
