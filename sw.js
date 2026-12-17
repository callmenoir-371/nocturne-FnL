const CACHE_NAME = 'nocturne-fnl-v5';
const RUNTIME_CACHE = 'nocturne-fnl-runtime-v5';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

// 1. INSTALL: Simpan aset inti aplikasi & aktifkan langsung
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_ASSETS))
      .catch(err => console.warn('[SW] Pre-cache skipped:', err))
  );
  self.skipWaiting();
});

// 2. ACTIVATE: Bersihkan cache versi lama (v1 - v4) agar update langsung terasa
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME && key !== RUNTIME_CACHE)
          .map(key => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// 3. FETCH: Network-first untuk HTML/JS agar pembaharuan v2.0 selalu fresh,
//    Bypass untuk Firebase API & audio streaming (.mp3)
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Abaikan request lintas-origin (Firebase Realtime DB/Firestore, Google Fonts, CDN)
  if (url.origin !== location.origin) return;

  // Streaming musik (.mp3) langsung lewat jaringan tanpa memenuhi cache
  if (url.pathname.endsWith('.mp3')) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Network-first dengan fallback cache untuk navigasi & aset aplikasi
  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (response && response.status === 200 && response.type === 'basic') {
          const responseClone = response.clone();
          caches.open(RUNTIME_CACHE).then(cache => {
            cache.put(event.request, responseClone);
          });
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then(res =>
          res || (event.request.mode === 'navigate' ? caches.match('./index.html') : undefined)
        )
      )
  );
});

// 4. PUSH NOTIFICATION: Tangani notifikasi sistem (sinyal rindu, ajakan main, love jar)
self.addEventListener('push', event => {
  let data = {
    title: 'Nocturne — Farhan ♡ Layla',
    body: 'Ada pesan atau sinyal baru menunggumu di ruang kita.',
    url: './',
    tag: 'nocturne-update'
  };

  if (event.data) {
    try {
      data = { ...data, ...event.data.json() };
    } catch {
      data.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: './icon-192.png',
      badge: './icon-192.png',
      tag: data.tag,
      renotify: true,
      vibrate: [150, 80, 150],
      data: { url: data.url }
    })
  );
});

// 5. NOTIFICATION CLICK: Buka atau fokuskan tab aplikasi saat notifikasi diketuk
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({ type: 'NOTIFICATION_OPENED', url: targetUrl });
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

// 6. MESSAGE HANDLER: Terima perintah dari index.html (misal trigger notifikasi lokal / skipWaiting)
self.addEventListener('message', event => {
  if (!event.data) return;

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data.type === 'SHOW_LOCAL_NOTIFICATION') {
    const { title, body, tag, url } = event.data.payload || {};
    self.registration.showNotification(title || 'Nocturne FnL', {
      body: body || '',
      icon: './icon-192.png',
      badge: './icon-192.png',
      tag: tag || 'nocturne-local',
      renotify: true,
      vibrate: [120, 60, 120],
      data: { url: url || './' }
    });
  }
});
