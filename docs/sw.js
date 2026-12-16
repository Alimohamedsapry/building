/* Service Worker — حسابات استكمال العمارة
 * ملفات التطبيق: cache-first (بتشتغل من غير نت).
 * الخطوط: network-first مع الرجوع للكاش.
 * Firebase/Firestore: مش بنلمسها (عندها تخزين أوفلاين خاص بيها).
 * رقم الإصدار وقائمة الملفات بيتحطوا تلقائياً بعد البناء (scripts/finalize-sw.mjs). */
const VERSION = "999b588fc702";
const PRECACHE = ["./","./assets/index-DRJB3uJ2.css","./assets/index-DjsVnrpA.js","./bg/building.jpg","./bg/night-corner.jpg","./bg/night-front.jpg","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon.svg","./index.html","./manifest.webmanifest"];
const APP_CACHE = `bl-app-${VERSION}`;
const FONT_CACHE = 'bl-fonts-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(APP_CACHE).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('bl-app-') && k !== APP_CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// زر "تحديث الآن" في التطبيق بيبعت الرسالة دي
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith((async () => {
      const cache = await caches.open(FONT_CACHE);
      try {
        const res = await fetch(req);
        if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
        return res;
      } catch (e) {
        const hit = await cache.match(req);
        return hit || new Response('', { status: 504 });
      }
    })());
    return;
  }

  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(APP_CACHE);
    // التنقل (فتح الصفحة) يرجع index.html من الكاش
    if (req.mode === 'navigate') {
      const hit = await cache.match('./index.html') || await cache.match('./');
      if (hit) return hit;
    }
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (e) {
      return (await cache.match('./index.html')) || new Response('offline', { status: 503 });
    }
  })());
});
