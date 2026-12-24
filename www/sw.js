// ==================== www/sw.js (CACHE 100% OFFLINE — SERRANALOG APP v2.2.1) ====================

const CACHE_NAME = 'serranalog-app-cache-v2.2.1';
const DOCS_CACHE_NAME = 'serranalog-docs-frota-v1';

const ASSETS_LOCAIS = [
    './',
    './index.html',
    './login.html',
    './login.css',
    './login.js',
    './assets/logo.png',
    './assets/logoverde.png',

    // Core CSS
    './core/css/tailwind_app.css',
    './core/css/global.css',
    './core/css/auth.css',
    './core/css/responsividade.css',
    './core/css/mobile_app.css',
    './core/css/mobile_assinaturas.css',
    './core/css/mobile_sol_forte.css',

    // Vendor Local Offline
    './vendor/sweetalert2/sweetalert2.all.min.js',
    './vendor/supabase/supabase.min.js',
    './vendor/leaflet/leaflet.js',
    './vendor/leaflet/leaflet.css',
    './vendor/xlsx/xlsx.full.min.js',
    './vendor/html5-qrcode/html5-qrcode.min.js',
    './vendor/fontawesome/css/all.min.css',
    './vendor/fontawesome/webfonts/fa-solid-900.woff2',
    './vendor/fontawesome/webfonts/fa-regular-400.woff2',
    './vendor/fontawesome/webfonts/fa-brands-400.woff2',

    // Core JS
    './core/js/config_manutencao.js',
    './core/js/database.js',
    './core/js/audit_app.js',
    './core/js/midia_offline_app.js',
    './core/js/auth.js',
    './core/js/estado.js',
    './core/js/assinaturas_app.js',
    './core/js/perfil_assinatura_app.js',
    './core/js/pasta_frota_app.js',
    './core/js/scanner_360_app.js',
    './core/js/advertencia_app.js',
    './core/js/home_hub.js',
    './core/js/menu.js',
    './core/js/pull_to_refresh.js',
    './core/js/exportacao.js',
    './core/js/app.js',
    './core/js/mobile_native.js',
    './core/js/apk_updater.js',

    // Módulos Operacionais
    './modules/manutencao/servicos/servicos.html',
    './modules/manutencao/servicos/servicos.css',
    './modules/manutencao/servicos/servicos.js',
    './modules/almoxarifado/entregas_requisicoes/almoxarifado_entregas.html',
    './modules/almoxarifado/entregas_requisicoes/almoxarifado_entregas.js',
    './modules/logistica/comboio_abastecimento/comboio_abastecimento.html',
    './modules/logistica/comboio_abastecimento/comboio_abastecimento.js',
    './modules/logistica/comboio_abastecimento/comboio_formulario.js',
    './modules/campo/controle_baterias/controle_baterias.html',
    './modules/campo/controle_baterias/controle_baterias.js',
    './modules/gestao_frotas/frotas_leves/frotas_leves_app.html',
    './modules/gestao_frotas/frotas_leves/frotas_leves_app.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return Promise.allSettled(
                ASSETS_LOCAIS.map((url) => cache.add(url).catch(() => null))
            );
        })
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys
                    .filter((key) => key !== CACHE_NAME && key !== DOCS_CACHE_NAME)
                    .map((key) => caches.delete(key))
            );
        })
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);

    // Nunca faz cache das chamadas de API/RPC do Supabase nem do version.json
    if (url.hostname.includes('supabase.co') || url.pathname.endsWith('version.json')) return;

    if (url.origin === self.location.origin) {
        event.respondWith(
            caches.match(req, { ignoreSearch: true }).then((cachedResponse) => {
                const fetchPromise = fetch(req).then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200) {
                        const clone = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
                    }
                    return networkResponse;
                }).catch(() => cachedResponse);
                return cachedResponse || fetchPromise;
            })
        );
    }
});
