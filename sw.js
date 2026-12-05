/* مكان — service worker
   نسخة واحدة بتحل محل القديمة، وكاش قديم بيتشال عند التحديث. */
const VERSION = 'makan-1';
const CORE = `core-${VERSION}`;
const RUNTIME = `rt-${VERSION}`;

const CORE_FILES = [
    '/',
    '/index.html',
    '/offline.html',
    '/manifest.webmanifest',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CORE);
        await Promise.all(CORE_FILES.map((u) => cache.add(new Request(u, { cache: 'reload' })).catch(() => null)));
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

    // صفحات: من الشبكة الأول، ولو مفيش نت نرجع نسخة محفوظة ثم صفحة عدم الاتصال
    if (req.mode === 'navigate') {
        event.respondWith((async () => {
            try {
                const fresh = await fetch(req);
                const cache = await caches.open(CORE);
                cache.put('/index.html', fresh.clone()).catch(() => null);
                return fresh;
            } catch (e) {
                const cache = await caches.open(CORE);
                return (await cache.match('/index.html')) || (await cache.match('/offline.html')) || Response.error();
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
