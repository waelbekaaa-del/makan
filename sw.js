/* مكان — service worker
   كل المسارات بتتحسب من مكان الملف نفسه، فالتطبيق يشتغل تحت أي مجلد
   (زي /makan/ على GitHub Pages) من غير ما نكتب المسار بإيدينا. */
const BASE = new URL('./', self.location).href;
const VERSION = 'makan-2';
const CORE = `core-${VERSION}`;
const RUNTIME = `rt-${VERSION}`;

const INDEX = BASE + 'index.html';
const OFFLINE = BASE + 'offline.html';

const CORE_FILES = [
    BASE,
    INDEX,
    OFFLINE,
    BASE + 'manifest.webmanifest',
    BASE + 'icons/icon-192.png',
    BASE + 'icons/icon-512.png',
].map((u) => new Request(u, { cache: 'reload' }));

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CORE);
        await Promise.all(CORE_FILES.map((req) => cache.add(req).catch(() => null)));
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k !== CORE && k !== RUNTIME).map((k) => caches.delete(k)));
        await self.clients.claim();
    })());
});

self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

const isAsset = (url) => /\.(js|css|woff2?|ttf|otf|png|jpe?g|svg|webp|ico)$/i.test(url.pathname);

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (!url.pathname.startsWith(new URL(BASE).pathname)) return;

    // صفحات: من الشبكة الأول، ولو مفيش نت نرجع هيكل التطبيق المحفوظ ثم صفحة عدم الاتصال
    if (req.mode === 'navigate') {
        event.respondWith((async () => {
            try {
                const fresh = await fetch(req);
                if (fresh && fresh.ok) {
                    const cache = await caches.open(CORE);
                    cache.put(INDEX, fresh.clone()).catch(() => null);
                }
                return fresh;
            } catch (e) {
                const cache = await caches.open(CORE);
                return (await cache.match(INDEX)) || (await cache.match(OFFLINE)) || Response.error();
            }
        })());
        return;
    }

    // ملفات البناء (أسماؤها متغيرة مع كل نسخة): من الكاش الأول
    if (isAsset(url)) {
        event.respondWith((async () => {
            const cache = await caches.open(RUNTIME);
            const hit = await cache.match(req);
            if (hit) return hit;
            try {
                const fresh = await fetch(req);
                if (fresh && fresh.ok) cache.put(req, fresh.clone()).catch(() => null);
                return fresh;
            } catch (e) {
                return hit || Response.error();
            }
        })());
    }
});
