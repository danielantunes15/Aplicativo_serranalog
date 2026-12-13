// ==================== www/sw.js (CACHE OFFLINE INSTANTÂNEO) ====================
const CACHE_NAME = 'serranalog-offline-v1';

// Recursos externos (CDNs) que ficam travando o app sem internet
const CDN_HOSTS = [
    'cdn.tailwindcss.com',
    'cdnjs.cloudflare.com',
    'cdn.jsdelivr.net',
    'unpkg.com',
    'fonts.googleapis.com',
    'fonts.gstatic.com'
];

self.addEventListener('install', (event) => {
    self.skipWaiting();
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

    const url = new URL(req.url);

    // Nunca faz cache de chamadas de API do Supabase ou GitHub
    if (
        url.hostname.includes('supabase.co') ||
        url.hostname.includes('github.com') ||
        url.hostname.includes('github.io')
    ) {
        return;
    }

    const isCDN = CDN_HOSTS.some((h) => url.hostname.includes(h));

    // Para CDNs (Tailwind, FontAwesome, SweetAlert, Supabase JS, etc.):
    // Cache-First = abre em 0ms sem depender da internet
    if (isCDN) {
        event.respondWith(
            caches.open(CACHE_NAME).then((cache) =>
                cache.match(req).then((cached) => {
                    if (cached) return cached;
                    return fetch(req)
                        .then((resp) => {
                            if (resp && (resp.status === 200 || resp.type === 'opaque')) {
                                cache.put(req, resp.clone());
                            }
                            return resp;
                        })
                        .catch(() => new Response('', { status: 200 }));
                })
            )
        );
    }
});