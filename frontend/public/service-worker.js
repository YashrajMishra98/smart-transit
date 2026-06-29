/* eslint-disable no-restricted-globals */
const CACHE_NAME = 'smart-transit-v1';
const STATIC_ASSETS = ['/', '/index.html', '/static/js/main.chunk.js', '/manifest.json'];

// Install: cache static assets
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

// Activate: clean old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fetch: network-first for API, cache-first for static
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and WebSocket requests
  if (request.method !== 'GET' || url.protocol === 'ws:' || url.protocol === 'wss:') return;

  // API calls: network-first, no caching
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) {
    event.respondWith(fetch(request).catch(() => new Response('{"error":"offline"}', {
      headers: { 'Content-Type': 'application/json' }
    })));
    return;
  }

  // Static: cache-first
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(response => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
        }
        return response;
      });
    })
  );
});

// Background Sync for GPS updates while offline
self.addEventListener('sync', event => {
  if (event.tag === 'gps-location-sync') {
    event.waitUntil(syncPendingLocations());
  }
});

async function syncPendingLocations() {
  try {
    const db = await openDB();
    const pending = await getAllPending(db);

    for (const update of pending) {
      try {
        await fetch('/api/gps/update', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${update.token}`,
          },
          body: JSON.stringify(update.location),
        });
        await deletePending(db, update.id);
      } catch {
        // Will retry on next sync
      }
    }
  } catch (err) {
    console.error('Background sync failed:', err);
  }
}

// Push notification handler
self.addEventListener('push', event => {
  if (!event.data) return;

  let data;
  try { data = event.data.json(); } catch { return; }

  const { title, body, icon, badge, data: notifData, actions } = data;

  event.waitUntil(
    self.registration.showNotification(title || 'SmartTransit', {
      body,
      icon: icon || '/icons/bus-icon-192.png',
      badge: badge || '/icons/badge-72.png',
      vibrate: [200, 100, 200],
      data: notifData || {},
      actions: actions || [
        { action: 'view', title: 'Track Bus' },
        { action: 'dismiss', title: 'Dismiss' },
      ],
      timestamp: Date.now(),
    })
  );
});

// Notification click handler
self.addEventListener('notificationclick', event => {
  event.notification.close();

  if (event.action === 'dismiss') return;

  const url = event.notification.data?.url || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windowClients => {
      const existingWindow = windowClients.find(c => c.url.includes(self.location.origin));
      if (existingWindow) {
        existingWindow.focus();
        existingWindow.navigate(url);
      } else {
        clients.openWindow(url);
      }
    })
  );
});

// Minimal IndexedDB helpers for offline GPS buffering
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('smart-transit-offline', 1);
    req.onupgradeneeded = e => {
      e.target.result.createObjectStore('pending', { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = e => resolve(e.target.result);
    req.onerror = reject;
  });
}

function getAllPending(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pending', 'readonly');
    const req = tx.objectStore('pending').getAll();
    req.onsuccess = e => resolve(e.target.result);
    req.onerror = reject;
  });
}

function deletePending(db, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pending', 'readwrite');
    tx.objectStore('pending').delete(id).onsuccess = resolve;
  });
}
